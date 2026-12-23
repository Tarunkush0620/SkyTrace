"""
SKYTRACE 2.0 Multi-Provider Async Aggregation & Deduplication Engine.

Combines:
  - OpenSky Network (global snapshot, ~100s interval for 4,000 credit/day tier)
  - ADSB.lol /v2/mil (global military feed, 360s interval)
  - ADSB.lol /v2/point (regional feed up to 250 NM, 360s interval)
  - ADSB.fi (optional personal/non-commercial regional feed, 60s interval)

Deduplicates by lowercase `icao24`, retains full source provenance in `sources`,
lets the freshest `last_contact` timestamp win for position, backfills missing
metadata fields from secondary providers, and enriches every unique aircraft via
our local 737k-record SQLite intelligence database.
"""

import asyncio
import os
import time
from typing import Optional

from metadata_store import enrich_batch, simulator
from providers.adsbfi_provider import fetch_region as fetch_adsbfi_region
from providers.adsblol_provider import (
    fetch_military as fetch_adsblol_military,
    fetch_region as fetch_adsblol_region,
)
from providers.opensky_provider import fetch_aircraft as fetch_opensky


class AircraftAggregator:
    def __init__(self):
        self.provider_data: dict[str, list[dict]] = {}
        self.provider_status: dict[str, dict] = {}
        self.tasks: list[asyncio.Task] = []
        self.lock = asyncio.Lock()

        self._cached_snapshot: list[dict] = []
        self._cached_by_icao: dict[str, dict] = {}
        self._cached_at: float = 0.0
        self._cache_dirty: bool = True
        self._data_source: str = "initializing"
        self._last_update: Optional[int] = None
        self._last_error: Optional[str] = None
        self._mode: str = (os.getenv("DATA_MODE") or "auto").strip().lower()
        self._on_update_callback = None

        self.lat = float(os.getenv("REGION_LAT", "28.6139"))
        self.lon = float(os.getenv("REGION_LON", "77.2090"))
        self.radius = min(250, max(1, int(os.getenv("REGION_RADIUS_NM", "250"))))

    def set_on_update(self, callback) -> None:
        self._on_update_callback = callback

    @property
    def mode(self) -> str:
        return self._mode

    @property
    def data_source(self) -> str:
        return self._data_source

    @property
    def last_update(self) -> Optional[int]:
        return self._last_update

    @property
    def last_error(self) -> Optional[str]:
        return self._last_error

    async def poll_provider(self, name: str, fetcher, interval: int) -> None:
        while True:
            started = time.time()
            try:
                records = await asyncio.wait_for(fetcher(), timeout=45)
                async with self.lock:
                    self.provider_data[name] = records
                    self._cache_dirty = True
                    self.provider_status[name] = {
                        "status": "online",
                        "aircraft": len(records),
                        "interval_seconds": interval,
                        "last_success": int(time.time()),
                        "last_error": None,
                    }
                    self._last_update = int(time.time())
                    self._last_error = None
                print(f"[SKYTRACE:{name}] Received {len(records):,} aircraft")
                if self._on_update_callback:
                    await self._on_update_callback()
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                async with self.lock:
                    prev = self.provider_status.get(name, {})
                    self.provider_status[name] = {
                        **prev,
                        "status": "error",
                        "interval_seconds": interval,
                        "last_error": str(exc),
                    }
                    if name == "opensky":
                        self._last_error = str(exc)
                print(f"[SKYTRACE:{name}] ERROR: {exc}")

            elapsed = time.time() - started
            await asyncio.sleep(max(5, interval - elapsed))

    async def _sim_loop(self) -> None:
        interval = max(2, int(os.getenv("SIMULATION_TICK_SECONDS", "3")))
        while True:
            try:
                if self._mode == "simulation":
                    states, ts = simulator.step()
                    async with self.lock:
                        self.provider_data = {
                            "simulation": [
                                {
                                    **s,
                                    "altitude": s.get("baro_altitude"),
                                    "heading": s.get("true_track"),
                                    "source": "simulated",
                                    "sources": ["simulated"],
                                    "provider_military": False,
                                }
                                for s in states
                            ]
                        }
                        self._data_source = "simulated"
                        self._last_update = ts
                        self._cache_dirty = True
                    if self._on_update_callback:
                        await self._on_update_callback()
                await asyncio.sleep(interval)
            except asyncio.CancelledError:
                raise

    async def start(self) -> None:
        await self.stop()
        self.lat = float(os.getenv("REGION_LAT", "28.6139"))
        self.lon = float(os.getenv("REGION_LON", "77.2090"))
        self.radius = min(250, max(1, int(os.getenv("REGION_RADIUS_NM", "250"))))

        if self._mode == "simulation":
            self.tasks = [asyncio.create_task(self._sim_loop())]
            return

        opensky_interval = max(20, int(os.getenv("OPENSKY_INTERVAL", "100")))
        self.tasks = [
            asyncio.create_task(
                self.poll_provider("opensky", fetch_opensky, opensky_interval)
            )
        ]

        if os.getenv("ADSBLOL_ENABLED", "true").strip().lower() == "true":
            reg_interval = max(60, int(os.getenv("ADSBLOL_REGION_INTERVAL", "360")))
            # Note: global /v2/mil is polled once by dedicated MilitaryAggregator to conserve ADSB.lol quota
            self.tasks.append(
                asyncio.create_task(
                    self.poll_provider(
                        "adsblol_region",
                        lambda: fetch_adsblol_region(self.lat, self.lon, self.radius),
                        reg_interval,
                    )
                )
            )

        if os.getenv("ADSBFI_ENABLED", "false").strip().lower() == "true":
            fi_interval = max(30, int(os.getenv("ADSBFI_INTERVAL", "90")))
            hubs_env = (os.getenv("ADSBFI_HUBS") or "").strip()
            hubs: list[tuple[float, float, str]] = []
            if hubs_env:
                for entry in hubs_env.split(";"):
                    parts = [p.strip() for p in entry.split(",")]
                    if len(parts) >= 3:
                        try:
                            hubs.append((float(parts[0]), float(parts[1]), parts[2]))
                        except ValueError:
                            continue
            if not hubs:
                hubs = [(self.lat, self.lon, "Primary")]

            async def _fetch_all_fi_hubs() -> list[dict]:
                combined: list[dict] = []
                for idx, (hlat, hlon, _label) in enumerate(hubs):
                    if idx > 0:
                        # Respect ADSB.fi 1 req/sec public limit politely
                        await asyncio.sleep(1.5)
                    try:
                        combined.extend(await fetch_adsbfi_region(hlat, hlon, self.radius))
                    except Exception as err:
                        print(f"[SKYTRACE:adsbfi:{_label}] warn: {err}")
                return combined

            self.tasks.append(
                asyncio.create_task(
                    self.poll_provider("adsbfi_region", _fetch_all_fi_hubs, fi_interval)
                )
            )

    async def stop(self) -> None:
        for t in self.tasks:
            t.cancel()
        if self.tasks:
            await asyncio.gather(*self.tasks, return_exceptions=True)
        self.tasks = []

    async def set_mode(self, mode: str) -> None:
        self._mode = mode
        async with self.lock:
            self.provider_data.clear()
            self._cached_snapshot = []
            self._cached_by_icao = {}
            self._cache_dirty = True
        await self.start()

    def _merge_and_enrich(self) -> tuple[list[dict], dict[str, dict], str]:
        now = time.time()
        all_records = [
            rec
            for provider_records in self.provider_data.values()
            for rec in provider_records
        ]

        if not all_records:
            return [], {}, "initializing"

        if self._mode == "simulation":
            enriched = enrich_batch(all_records, data_source="simulated")
            return enriched, {a["icao24"]: a for a in enriched}, "simulated"

        merged: dict[str, dict] = {}
        opensky_auth = None

        for rec in all_records:
            hex_id = rec.get("icao24")
            if not hex_id:
                continue
            if rec.get("provider_auth") and not opensky_auth:
                opensky_auth = rec.get("provider_auth")

            cur = merged.get(hex_id)
            if cur is None:
                merged[hex_id] = rec.copy()
                merged[hex_id]["sources"] = list(set(rec.get("sources") or [rec.get("source") or "unknown"]))
                continue

            old_time = cur.get("last_contact") or 0
            new_time = rec.get("last_contact") or 0
            combined_sources = sorted(set(cur.get("sources") or []) | set(rec.get("sources") or []))
            mil_flag = bool(cur.get("provider_military") or rec.get("provider_military"))

            # Freshest position wins; backfill missing fields from secondary source
            if new_time > old_time:
                updated = rec.copy()
                base = cur
            else:
                updated = cur.copy()
                base = rec

            for field in (
                "callsign",
                "registration",
                "aircraft_model",
                "typecode",
                "origin_country",
                "altitude",
                "velocity",
                "heading",
                "vertical_rate",
                "squawk",
                "category",
            ):
                val = updated.get(field)
                if val is None or val == "":
                    updated[field] = base.get(field)

            updated["sources"] = combined_sources
            updated["provider_military"] = mil_flag
            merged[hex_id] = updated

        # Filter stale or invalid positions & normalize compatibility fields
        live_items: list[dict] = []
        for rec in merged.values():
            lat = rec.get("latitude")
            lon = rec.get("longitude")
            ts = rec.get("last_contact")
            if lat is None or lon is None or ts is None:
                continue
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                continue
            age = now - ts
            # Allow up to 180s so OpenSky 100s polling stays rock-solid without flicker
            if age < -30 or age > 180:
                continue

            rec["baro_altitude"] = rec.get("altitude")
            rec["true_track"] = rec.get("heading")
            rec["origin_country"] = rec.get("origin_country") or "Unknown"
            rec["position_age_seconds"] = round(max(0.0, age), 1)
            live_items.append(rec)

        source_label = opensky_auth or "opensky_public"
        enriched = enrich_batch(live_items, data_source=source_label)

        # Promote ADSB.lol military-feed matches to verified military if not already set
        for ac in enriched:
            if ac.get("provider_military") and ac.get("aircraft_type") != "military":
                ac["aircraft_type"] = "military"
                ac["classification"] = "military"
                ac["classification_source"] = "verified_metadata"
                ac["classification_confidence"] = "verified"
                ac["confidence"] = "verified"
            # Expose top-level registration/aircraft_model for SKYTRACE 2.0 compatibility
            meta = ac.get("metadata") or {}
            if not ac.get("registration") and meta.get("registration"):
                ac["registration"] = meta["registration"]
            if not ac.get("aircraft_model") and meta.get("aircraft_model"):
                ac["aircraft_model"] = meta["aircraft_model"]
            # Backfill registration/model from ADSB.lol/fi if DB lacked it
            if ac.get("registration") and not meta.get("registration"):
                meta["registration"] = ac["registration"]
            if ac.get("aircraft_model") and not meta.get("aircraft_model"):
                meta["aircraft_model"] = ac["aircraft_model"]

        return enriched, {a["icao24"]: a for a in enriched}, source_label

    async def snapshot(self) -> list[dict]:
        async with self.lock:
            now = time.time()
            if self._cache_dirty or (now - self._cached_at) >= 3.0:
                enriched, by_icao, src_label = self._merge_and_enrich()
                self._cached_snapshot = enriched
                self._cached_by_icao = by_icao
                self._data_source = src_label
                self._cached_at = now
                self._cache_dirty = False
            return self._cached_snapshot

    async def get_by_icao(self, icao24: str) -> Optional[dict]:
        await self.snapshot()
        return self._cached_by_icao.get(icao24.strip().lower())

    async def health(self) -> dict:
        snapshot = await self.snapshot()
        async with self.lock:
            provider_counts = {
                name: len(records) for name, records in self.provider_data.items()
            }
            raw_total = sum(provider_counts.values())
            multi_source = sum(
                1 for a in snapshot if len(a.get("sources") or []) > 1
            )
            return {
                "providers": self.provider_status.copy(),
                "provider_counts": provider_counts,
                "raw_total": raw_total,
                "unique_merged": len(snapshot),
                "duplicates_removed": max(0, raw_total - len(snapshot)),
                "multi_source_confirmed": multi_source,
                "region": {
                    "lat": self.lat,
                    "lon": self.lon,
                    "radius_nm": self.radius,
                },
            }


aggregator = AircraftAggregator()
