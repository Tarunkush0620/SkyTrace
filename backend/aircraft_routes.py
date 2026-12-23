"""
Free Live Flight Route Lookup Service using api.adsbdb.com (zero API key required).

Given an aircraft callsign (e.g. 'AIC2335', 'UAL1795', 'BAW117') and its live
coordinates, returns origin/destination airports, airline, total great-circle
distance (km), distance flown/remaining, and accurate progress (0.0 - 1.0).
"""

import math
import time
from typing import Optional

import httpx

BASE_URL = "https://api.adsbdb.com/v0/callsign"
CACHE_TTL_SECONDS = 12 * 3600  # 12 hours
NEGATIVE_TTL_SECONDS = 30 * 60  # 30 min


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a)))


class FlightRouteService:
    def __init__(self):
        self._cache: dict[str, tuple[float, Optional[dict]]] = {}

    async def _fetch(self, callsign: str) -> Optional[dict]:
        cs = (callsign or "").strip().upper()
        if len(cs) < 3:
            return None
        headers = {"Accept": "application/json", "User-Agent": "SKYTRACE/2.0"}
        try:
            async with httpx.AsyncClient(timeout=8) as client:
                res = await client.get(f"{BASE_URL}/{cs}", headers=headers)
                if res.status_code != 200:
                    return None
                data = res.json()
                fr = ((data.get("response") or {}).get("flightroute")) or None
                if not fr:
                    return None
                origin = fr.get("origin") or {}
                dest = fr.get("destination") or {}
                airline = fr.get("airline") or {}
                if not (origin.get("iata_code") or origin.get("icao_code")):
                    return None
                if not (dest.get("iata_code") or dest.get("icao_code")):
                    return None
                return {
                    "callsign": fr.get("callsign") or cs,
                    "airline": airline.get("name"),
                    "origin": {
                        "iata": origin.get("iata_code") or origin.get("icao_code"),
                        "icao": origin.get("icao_code"),
                        "name": origin.get("name"),
                        "city": origin.get("municipality") or origin.get("name"),
                        "country": origin.get("country_name"),
                        "lat": origin.get("latitude"),
                        "lon": origin.get("longitude"),
                    },
                    "destination": {
                        "iata": dest.get("iata_code") or dest.get("icao_code"),
                        "icao": dest.get("icao_code"),
                        "name": dest.get("name"),
                        "city": dest.get("municipality") or dest.get("name"),
                        "country": dest.get("country_name"),
                        "lat": dest.get("latitude"),
                        "lon": dest.get("longitude"),
                    },
                }
        except Exception:
            return None

    async def get_route(
        self,
        callsign: Optional[str],
        lat: Optional[float] = None,
        lon: Optional[float] = None,
    ) -> dict:
        cs = (callsign or "").strip().upper()
        if len(cs) < 3:
            return {"found": False}

        now = time.time()
        cached = self._cache.get(cs)
        if cached and cached[0] > now:
            base = cached[1]
        else:
            base = await self._fetch(cs)
            ttl = CACHE_TTL_SECONDS if base else NEGATIVE_TTL_SECONDS
            self._cache[cs] = (now + ttl, base)

        if not base:
            return {"found": False}

        result = {**base, "found": True}
        o = base["origin"]
        d = base["destination"]
        if (
            o.get("lat") is not None
            and o.get("lon") is not None
            and d.get("lat") is not None
            and d.get("lon") is not None
        ):
            total_km = haversine_km(o["lat"], o["lon"], d["lat"], d["lon"])
            result["total_km"] = round(total_km)
            if lat is not None and lon is not None and total_km > 1:
                rem_km = haversine_km(lat, lon, d["lat"], d["lon"])
                flown_km = max(0.0, total_km - rem_km)
                prog = max(0.02, min(0.98, flown_km / total_km))
                result["flown_km"] = round(flown_km)
                result["remaining_km"] = round(rem_km)
                result["progress"] = round(prog, 3)

        return result


route_service = FlightRouteService()
