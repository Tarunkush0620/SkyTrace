"""OpenSky Network global state-vector provider adapter."""

from opensky import opensky


async def fetch_aircraft() -> list[dict]:
    raw, source_label = await opensky.get_states()
    records: list[dict] = []
    for s in raw.get("states") or []:
        if len(s) < 17:
            continue
        lon = s[5]
        lat = s[6]
        if lon is None or lat is None:
            continue
        icao = (s[0] or "").strip().lower()
        if not icao:
            continue
        records.append(
            {
                "icao24": icao,
                "callsign": (s[1] or "").strip().upper(),
                "origin_country": s[2] or "Unknown",
                "time_position": s[3],
                "last_contact": s[4],
                "latitude": lat,
                "longitude": lon,
                "altitude": s[7],
                "velocity": s[9],
                "heading": s[10],
                "vertical_rate": s[11],
                "squawk": s[14],
                "on_ground": bool(s[8]),
                "category": s[17] if len(s) > 17 else None,
                "registration": None,
                "aircraft_model": None,
                "source": "opensky",
                "position_source": s[16],
                "sources": ["opensky"],
                "provider_auth": source_label,
                "provider_military": False,
            }
        )
    return records
