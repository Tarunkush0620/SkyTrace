"""
ADSB.lol provider adapter.
- /v2/mil: global aircraft flagged military in ADSB.lol data
- /v2/point/{lat}/{lon}/{radius}: regional query (max 250 NM)

Anonymous quota: 500 req/day (1,000/day with free adhoc API key via x-api-key).
"""

import os
import time
from typing import Optional

import httpx

BASE_URL = "https://api.adsb.lol"


def normalize_aircraft(
    item: dict,
    source_tag: str = "adsblol",
    is_military_feed: bool = False,
) -> Optional[dict]:
    now = time.time()
    hex_id = (item.get("hex") or "").strip().lower()
    if not hex_id or hex_id.startswith("~"):
        return None

    lat = item.get("lat")
    lon = item.get("lon")
    if lat is None or lon is None:
        return None

    raw_alt = item.get("alt_baro")
    if isinstance(raw_alt, str):
        if raw_alt.lower() == "ground":
            on_ground = True
            altitude = 0.0
        else:
            on_ground = False
            altitude = None
    else:
        on_ground = False if raw_alt is not None else None
        altitude = float(raw_alt) * 0.3048 if raw_alt is not None else None

    gs = item.get("gs")
    velocity = float(gs) * 0.514444 if gs is not None else None

    baro_rate = item.get("baro_rate")
    vertical_rate = float(baro_rate) * 0.00508 if baro_rate is not None else None

    seen_pos = item.get("seen_pos")
    if seen_pos is not None:
        last_contact = now - float(seen_pos)
    else:
        seen = item.get("seen", 0)
        last_contact = now - float(seen or 0)

    db_flags = item.get("dbFlags") or 0
    mil_flag = bool(is_military_feed or (isinstance(db_flags, int) and (db_flags & 1)))

    return {
        "icao24": hex_id,
        "callsign": (item.get("flight") or "").strip().upper(),
        "origin_country": None,
        "registration": (item.get("r") or "").strip() or None,
        "aircraft_model": (item.get("desc") or item.get("t") or "").strip() or None,
        "typecode": (item.get("t") or "").strip().upper() or None,
        "latitude": float(lat),
        "longitude": float(lon),
        "altitude": altitude,
        "velocity": velocity,
        "heading": item.get("track"),
        "vertical_rate": vertical_rate,
        "squawk": (item.get("squawk") or "").strip() or None,
        "on_ground": on_ground if on_ground is not None else False,
        "last_contact": last_contact,
        "category": None,
        "source": source_tag,
        "position_source": item.get("type"),
        "sources": [source_tag],
        "provider_military": mil_flag,
    }


async def _request_aircraft(
    path: str,
    source_tag: str,
    is_military_feed: bool = False,
) -> list[dict]:
    headers = {"Accept": "application/json", "User-Agent": "SKYTRACE/2.0"}
    api_key = (os.getenv("ADSBLOL_API_KEY") or "").strip()
    if api_key:
        headers["x-api-key"] = api_key

    async with httpx.AsyncClient(timeout=25) as client:
        response = await client.get(f"{BASE_URL}{path}", headers=headers)
        response.raise_for_status()
        data = response.json()
        return [
            rec
            for item in (data.get("ac") or [])
            if (
                rec := normalize_aircraft(
                    item,
                    source_tag=source_tag,
                    is_military_feed=is_military_feed,
                )
            )
            is not None
        ]


async def fetch_military() -> list[dict]:
    return await _request_aircraft(
        "/v2/mil",
        source_tag="adsblol_mil",
        is_military_feed=True,
    )


async def fetch_region(lat: float, lon: float, radius_nm: int = 250) -> list[dict]:
    capped_radius = min(250, max(1, int(radius_nm)))
    return await _request_aircraft(
        f"/v2/point/{lat}/{lon}/{capped_radius}",
        source_tag="adsblol",
        is_military_feed=False,
    )
