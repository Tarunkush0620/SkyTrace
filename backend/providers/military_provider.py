"""
Dedicated Military Aircraft Provider Adapter (ADSB.lol & ADSB.fi /v2/mil).

Only ingests publicly broadcast aircraft that participating providers explicitly
label as military. Does NOT infer military status from callsign, size, squawk,
or flight path, and does NOT attempt to defeat privacy restrictions.
"""

import os
import time
from typing import Optional

import httpx

ADSBLOL_URL = "https://api.adsb.lol"
ADSBFI_URL = "https://opendata.adsb.fi/api"


def normalize_military(item: dict, source: str) -> Optional[dict]:
    hex_id = (item.get("hex") or "").strip().lower()
    if not hex_id or hex_id.startswith("~"):
        return None

    lat = item.get("lat")
    lon = item.get("lon")
    seen_pos = item.get("seen_pos")
    if lat is None or lon is None or seen_pos is None:
        return None

    try:
        lat_f = float(lat)
        lon_f = float(lon)
        seen_f = float(seen_pos)
    except (TypeError, ValueError):
        return None

    if not (-90 <= lat_f <= 90 and -180 <= lon_f <= 180):
        return None

    now = time.time()
    last_contact = now - seen_f

    alt = item.get("alt_baro")
    if isinstance(alt, (int, float)):
        altitude = float(alt) * 0.3048
        on_ground = False
    elif isinstance(alt, str) and alt.lower() == "ground":
        altitude = 0.0
        on_ground = True
    else:
        altitude = None
        on_ground = None

    speed = item.get("gs")
    velocity = float(speed) * 0.514444 if speed is not None else None
    baro_rate = item.get("baro_rate")
    vertical_rate = float(baro_rate) * 0.00508 if baro_rate is not None else None

    typecode = (item.get("t") or "").strip().upper() or None
    desc = (item.get("desc") or "").strip() or None

    return {
        "icao24": hex_id,
        "callsign": (item.get("flight") or "").strip().upper(),
        "registration": (item.get("r") or "").strip() or None,
        "typecode": typecode,
        "aircraft_model": desc or typecode,
        "latitude": lat_f,
        "longitude": lon_f,
        "altitude": altitude,
        "baro_altitude": altitude,
        "velocity": velocity,
        "heading": item.get("track"),
        "true_track": item.get("track"),
        "vertical_rate": vertical_rate,
        "squawk": (item.get("squawk") or "").strip() or None,
        "on_ground": on_ground,
        "last_contact": last_contact,
        "classification": "military",
        "classification_source": source,
        "classification_confidence": "provider_labelled",
        "sources": [source],
    }


async def fetch_military(client: httpx.AsyncClient, provider: str = "adsblol") -> list[dict]:
    headers = {"Accept": "application/json", "User-Agent": "SKYTRACE/2.0"}
    if provider == "adsblol":
        url = f"{ADSBLOL_URL}/v2/mil"
        api_key = (os.getenv("ADSBLOL_API_KEY") or "").strip()
        if api_key:
            headers["x-api-key"] = api_key
    elif provider == "adsbfi":
        url = f"{ADSBFI_URL}/v2/mil"
    else:
        raise ValueError(f"Unsupported military provider: {provider}")

    response = await client.get(url, headers=headers, timeout=25)
    response.raise_for_status()
    data = response.json()
    return [
        ac
        for item in (data.get("ac") or [])
        if (ac := normalize_military(item, provider)) is not None
    ]
