"""
ADSB.fi optional regional provider adapter.
Public radius queries up to 250 NM, rate-limited to 1 req/sec.
Personal, non-commercial use only with attribution.
"""

import time

import httpx

BASE_URL = "https://opendata.adsb.fi/api"


async def fetch_region(lat: float, lon: float, radius_nm: int = 250) -> list[dict]:
    capped_radius = min(250, max(1, int(radius_nm)))
    url = f"{BASE_URL}/v3/lat/{lat}/lon/{lon}/dist/{capped_radius}"
    headers = {"Accept": "application/json", "User-Agent": "SKYTRACE/2.0"}

    async with httpx.AsyncClient(timeout=25) as client:
        response = await client.get(url, headers=headers)
        response.raise_for_status()
        data = response.json()

    now = time.time()
    records: list[dict] = []
    for item in data.get("ac") or []:
        hex_id = (item.get("hex") or "").strip().lower()
        if not hex_id or hex_id.startswith("~"):
            continue
        lat_v = item.get("lat")
        lon_v = item.get("lon")
        if lat_v is None or lon_v is None:
            continue

        seen = item.get("seen_pos")
        raw_alt = item.get("alt_baro")
        on_ground = isinstance(raw_alt, str) and raw_alt.lower() == "ground"
        if isinstance(raw_alt, str):
            altitude = 0.0 if on_ground else None
        elif raw_alt is not None:
            altitude = float(raw_alt) * 0.3048
        else:
            altitude = None

        speed = item.get("gs")
        velocity = float(speed) * 0.514444 if speed is not None else None
        baro_rate = item.get("baro_rate")
        vertical_rate = float(baro_rate) * 0.00508 if baro_rate is not None else None
        db_flags = item.get("dbFlags") or 0

        records.append(
            {
                "icao24": hex_id,
                "callsign": (item.get("flight") or "").strip().upper(),
                "origin_country": None,
                "registration": (item.get("r") or "").strip() or None,
                "aircraft_model": (item.get("desc") or item.get("t") or "").strip() or None,
                "typecode": (item.get("t") or "").strip().upper() or None,
                "latitude": float(lat_v),
                "longitude": float(lon_v),
                "altitude": altitude,
                "velocity": velocity,
                "heading": item.get("track"),
                "vertical_rate": vertical_rate,
                "squawk": (item.get("squawk") or "").strip() or None,
                "on_ground": on_ground,
                "last_contact": now - float(seen) if seen is not None else now,
                "category": None,
                "source": "adsbfi",
                "position_source": item.get("type"),
                "sources": ["adsbfi"],
                "provider_military": bool(isinstance(db_flags, int) and (db_flags & 1)),
            }
        )
    return records
