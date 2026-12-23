"""
SKYTRACE Weather Centre Service (Live AviationWeather.gov Data API).
Fetches worldwide METAR, TAF, and ISIGMET advisories with polite in-memory caching,
plain-English decoding for passengers, and live route SIGMET proximity checks.
"""

import math
import os
import time
from typing import Any, Optional

import httpx

BASE_URL = "https://aviationweather.gov/api/data"
CONTACT = os.getenv("PLANESPOTTERS_CONTACT", "tarunkushwaha5656@gmail.com")
HEADERS = {
    "User-Agent": f"SKYTRACE/2.0 (contact: {CONTACT})",
    "Accept": "application/json",
}

CACHE_TTL = 600  # 10 min
_cache: dict[str, tuple[float, Any]] = {}


async def _cached_get(cache_key: str, path: str, params: dict) -> Any:
    now = time.time()
    entry = _cache.get(cache_key)
    if entry and entry[0] > now:
        return entry[1]

    async with httpx.AsyncClient(timeout=20, headers=HEADERS) as client:
        res = await client.get(f"{BASE_URL}{path}", params=params)
        if res.status_code == 204:
            _cache[cache_key] = (now + CACHE_TTL, [])
            return []
        res.raise_for_status()
        data = res.json()
        _cache[cache_key] = (now + CACHE_TTL, data)
        return data


async def fetch_metar(icao: str) -> list[dict]:
    code = icao.strip().upper()
    return await _cached_get(f"metar:{code}", "/metar", {"ids": code, "format": "json"})


async def fetch_taf(icao: str) -> list[dict]:
    code = icao.strip().upper()
    return await _cached_get(f"taf:{code}", "/taf", {"ids": code, "format": "json"})


async def fetch_sigmets() -> list[dict]:
    data = await _cached_get("sigmets:global", "/isigmet", {"format": "json"})
    return data if isinstance(data, list) else []


def _compass_dir(deg: Any) -> str:
    try:
        val = float(deg) % 360
        dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
        return dirs[int((val + 22.5) // 45) % 8]
    except Exception:
        return "VAR"


def decode_metar_plain(obs: Optional[dict]) -> Optional[dict]:
    """Translate raw METAR JSON into plain-English weather & delay hints for travelers."""
    if not obs:
        return None

    raw = str(obs.get("rawOb") or "").upper()
    flt_cat = str(obs.get("fltCat") or "").upper()
    wx_str = str(obs.get("wxString") or raw).upper()

    # Visibility in statute miles
    vis_raw = obs.get("visib")
    vis_sm: Optional[float] = None
    if isinstance(vis_raw, (int, float)):
        vis_sm = float(vis_raw)
    elif isinstance(vis_raw, str):
        cleaned = vis_raw.replace("+", "").strip()
        try:
            vis_sm = float(cleaned)
        except ValueError:
            vis_sm = None

    wspd = obs.get("wspd") or 0
    wgst = obs.get("wgst") or 0
    wdir = obs.get("wdir")
    try:
        wspd_kt = float(wspd)
    except Exception:
        wspd_kt = 0.0
    try:
        wgst_kt = float(wgst)
    except Exception:
        wgst_kt = 0.0
    max_wind = max(wspd_kt, wgst_kt)

    # Determine plain-English primary condition badge & risk
    badge = "Clear"
    risk = "low"
    delay_hint = "Good flying conditions; low weather-related delay risk."

    if any(k in wx_str for k in ("TS", "SQ", "FC")):
        badge = "Thunderstorm"
        risk = "high"
        delay_hint = "Thunderstorm activity reported; holding, delays, or bumpy approach possible."
    elif "FG" in wx_str or (vis_sm is not None and vis_sm < 1.0):
        badge = "Dense Fog"
        risk = "high"
        delay_hint = "Very low visibility/fog; instrument approaches or delays are common."
    elif any(k in wx_str for k in ("SN", "BLSN", "FZRA", "FZDZ", "PL", "GR")):
        badge = "Snow / Ice"
        risk = "high"
        delay_hint = "Winter precipitation reported; de-icing or runway delays possible."
    elif any(k in wx_str for k in ("RA", "SHRA", "DZ")):
        badge = "Rain / Showers"
        risk = "moderate"
        delay_hint = "Wet runway and rain showers; minor delays or light bumps possible."
    elif vis_sm is not None and vis_sm < 3.0:
        badge = "Low Visibility"
        risk = "moderate"
        delay_hint = "Reduced visibility reported; arrivals may be spaced farther apart."
    elif any(k in wx_str for k in ("HZ", "BR", "FU", "DU")):
        badge = "Haze / Mist"
        risk = "moderate" if (vis_sm is not None and vis_sm < 4.0) else "low"
        delay_hint = "Haze or mist reducing clarity; usually normal operations unless thickening."
    elif max_wind >= 25:
        badge = "Strong Wind"
        risk = "moderate"
        delay_hint = "Gusty winds reported; possible crosswind gusts or bumpy landing."
    elif flt_cat in ("IFR", "LIFR"):
        badge = "Low Clouds"
        risk = "moderate"
        delay_hint = "Low cloud ceiling requiring instrument approaches."

    # Wind text
    if wspd_kt <= 2:
        wind_text = "Calm wind"
    else:
        wind_text = f"{round(wspd_kt)} kt from {_compass_dir(wdir)}"
        if wgst_kt > wspd_kt + 4:
            wind_text += f" (gusting {round(wgst_kt)} kt)"

    # Visibility text
    if vis_sm is None:
        vis_text = "Not reported"
    else:
        vis_km = round(vis_sm * 1.60934, 1)
        vis_text = f"{vis_km}+ km" if str(vis_raw).endswith("+") else f"{vis_km} km ({vis_raw} SM)"

    temp = obs.get("temp")
    temp_text = f"{temp}°C" if temp is not None else "—"

    summary = f"{badge} · {temp_text} · {wind_text} · Visibility {vis_text}"
    return {
        "badge": badge,
        "risk": risk,
        "flt_cat": flt_cat or None,
        "delay_hint": delay_hint,
        "wind_text": wind_text,
        "visibility_text": vis_text,
        "temp_text": temp_text,
        "summary": summary,
    }


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a)))


def _sigmet_bbox(sig: dict) -> Optional[tuple[float, float, float, float]]:
    coords = sig.get("coords")
    if not isinstance(coords, list) or len(coords) < 3:
        return None
    lats = [c.get("lat") for c in coords if isinstance(c, dict) and c.get("lat") is not None]
    lons = [c.get("lon") for c in coords if isinstance(c, dict) and c.get("lon") is not None]
    if not lats or not lons:
        return None
    return (min(lats), min(lons), max(lats), max(lons))


def find_sigmets_near_path(
    sigmets: list[dict],
    points: list[tuple[float, float]],
    pad_deg: float = 1.2,
) -> list[dict]:
    """Return active SIGMET advisories whose bounding polygon lies near any sampled flight path point."""
    if not points or not sigmets:
        return []
    matched = []
    seen = set()
    for s in sigmets:
        bbox = _sigmet_bbox(s)
        if not bbox:
            continue
        min_lat, min_lon, max_lat, max_lon = bbox
        hit = False
        for plat, plon in points:
            if (min_lat - pad_deg) <= plat <= (max_lat + pad_deg) and (min_lon - pad_deg) <= plon <= (max_lon + pad_deg):
                hit = True
                break
        if hit:
            key = f"{s.get('icaoId')}:{s.get('hazard')}:{s.get('seriesId') or s.get('rawSigmet', '')[:28]}"
            if key in seen:
                continue
            seen.add(key)
            matched.append(
                {
                    "icao": s.get("icaoId"),
                    "fir": s.get("firName"),
                    "hazard": s.get("hazard") or "ADVISORY",
                    "qualifier": s.get("qualifier"),
                    "raw": s.get("rawSigmet"),
                }
            )
            if len(matched) >= 4:
                break
    return matched


def sample_route_points(
    curr_lat: Optional[float],
    curr_lon: Optional[float],
    dest_lat: Optional[float],
    dest_lon: Optional[float],
) -> list[tuple[float, float]]:
    pts: list[tuple[float, float]] = []
    if curr_lat is not None and curr_lon is not None:
        pts.append((curr_lat, curr_lon))
    if (
        curr_lat is not None
        and curr_lon is not None
        and dest_lat is not None
        and dest_lon is not None
    ):
        for t in (0.25, 0.5, 0.75, 1.0):
            pts.append(
                (
                    curr_lat + (dest_lat - curr_lat) * t,
                    curr_lon + (dest_lon - curr_lon) * t,
                )
            )
    return pts
