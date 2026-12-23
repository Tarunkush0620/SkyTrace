"""
Dedicated Military Aircraft Aggregation & Deduplication Engine.
Keeps independent caches for ADSB.lol (/v2/mil) and optional ADSB.fi (/v2/mil),
deduplicates by ICAO24, preserves provenance, handles 429 Retry-After, and retains
the last successful snapshot during transient upstream failures.
"""

import asyncio
import os
import time
from typing import Optional

import httpx

from aircraft_metadata import metadata_db
from providers.military_provider import fetch_military


class MilitaryAggregator:
    def __init__(self):
        self.cache: dict[str, list[dict]] = {}
        self.status: dict[str, dict] = {}
        self.tasks: list[asyncio.Task] = []
        self.lock = asyncio.Lock()
        self.client: Optional[httpx.AsyncClient] = None
        self.max_age = int(os.getenv("ADSBLOL_MAX_AGE", "300"))

    async def start(self) -> None:
        self.max_age = int(os.getenv("ADSBLOL_MAX_AGE", "300"))
        self.client = httpx.AsyncClient(timeout=25, follow_redirects=True)
        self.tasks = [
            asyncio.create_task(
                self.poll("adsblol", max(60, int(os.getenv("ADSBLOL_INTERVAL", "180"))))
            )
        ]
        if os.getenv("ADSBFI_MIL_ENABLED", os.getenv("ADSBFI_ENABLED", "false")).strip().lower() == "true":
            self.tasks.append(
                asyncio.create_task(
                    self.poll("adsbfi", max(30, int(os.getenv("ADSBFI_MIL_INTERVAL", "180"))))
                )
            )

    async def poll(self, provider: str, interval: int) -> None:
        while True:
            started = time.monotonic()
            retry_delay = interval
            try:
                assert self.client is not None
                records = await fetch_military(self.client, provider)
                async with self.lock:
                    self.cache[provider] = records
                    self.status[provider] = {
                        "status": "online",
                        "records": len(records),
                        "interval_seconds": interval,
                        "last_success": int(time.time()),
                        "last_error": None,
                    }
                print(f"[MILITARY:{provider}] {len(records)} records received")
            except asyncio.CancelledError:
                raise
            except httpx.HTTPStatusError as error:
                if error.response.status_code == 429:
                    try:
                        retry_delay = int(error.response.headers.get("Retry-After", "300"))
                    except ValueError:
                        retry_delay = 300
                async with self.lock:
                    self.status[provider] = {
                        **self.status.get(provider, {}),
                        "status": "error",
                        "interval_seconds": interval,
                        "last_error": str(error),
                    }
                print(f"[MILITARY:{provider}] HTTP error: {error}")
            except Exception as error:
                async with self.lock:
                    self.status[provider] = {
                        **self.status.get(provider, {}),
                        "status": "error",
                        "interval_seconds": interval,
                        "last_error": str(error),
                    }
                print(f"[MILITARY:{provider}] error: {error}")

            elapsed = time.monotonic() - started
            await asyncio.sleep(max(1, retry_delay - elapsed))

    async def snapshot(self) -> list[dict]:
        async with self.lock:
            records = [
                record
                for provider_records in self.cache.values()
                for record in provider_records
            ]

        merged: dict[str, dict] = {}
        for record in records:
            hex_id = record["icao24"]
            current = merged.get(hex_id)
            if current is None:
                merged[hex_id] = record.copy()
                continue

            sources = sorted(set(current["sources"]) | set(record["sources"]))
            if record["last_contact"] > current["last_contact"]:
                updated = record.copy()
                base = current
            else:
                updated = current.copy()
                base = record

            for key in ("callsign", "registration", "typecode", "aircraft_model", "altitude", "velocity", "heading", "squawk"):
                if not updated.get(key) and base.get(key):
                    updated[key] = base[key]
            # Prefer full human-readable description over short 3-4 char typecode
            if (
                base.get("aircraft_model")
                and len(str(base["aircraft_model"])) > len(str(updated.get("aircraft_model") or ""))
            ):
                updated["aircraft_model"] = base["aircraft_model"]
            updated["sources"] = sources
            merged[hex_id] = updated

        # Enrich with local 737k SQLite metadata DB where available (for operator/country/model)
        db_map: dict[str, dict] = {}
        if merged and metadata_db.stats.get("loaded"):
            db_map = metadata_db.lookup_batch(list(merged.keys()))

        now = time.time()
        result: list[dict] = []
        for ac in merged.values():
            age = now - ac["last_contact"]
            if age < -30 or age > self.max_age:
                continue
            ac["position_age_seconds"] = round(max(0.0, age), 1)
            ac["baro_altitude"] = ac["altitude"]
            ac["true_track"] = ac["heading"]

            db_rec = db_map.get(ac["icao24"])
            if db_rec:
                if not ac.get("registration") and db_rec.get("registration"):
                    ac["registration"] = db_rec["registration"]
                if not ac.get("aircraft_model") and db_rec.get("aircraft_model"):
                    ac["aircraft_model"] = db_rec["aircraft_model"]
                ac["manufacturer"] = db_rec.get("manufacturer")
                ac["operator"] = db_rec.get("operator") or db_rec.get("owner")
                ac["built_year"] = db_rec.get("built_year")
                ac["registry_source"] = db_rec.get("source")
            result.append(ac)

        result.sort(key=lambda x: x["position_age_seconds"])
        return result

    async def health(self) -> dict:
        snap = await self.snapshot()
        async with self.lock:
            counts = {name: len(recs) for name, recs in self.cache.items()}
            multi = sum(1 for a in snap if len(a.get("sources") or []) > 1)
            return {
                "providers": self.status.copy(),
                "counts": counts,
                "unique_total": len(snap),
                "multi_source_confirmed": multi,
                "max_age_seconds": self.max_age,
            }

    async def stop(self) -> None:
        for task in self.tasks:
            task.cancel()
        if self.tasks:
            await asyncio.gather(*self.tasks, return_exceptions=True)
        self.tasks = []
        if self.client:
            await self.client.aclose()
            self.client = None


military_aggregator = MilitaryAggregator()
