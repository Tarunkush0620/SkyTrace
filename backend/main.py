"""
SKYTRACE 2.0 FastAPI Multi-Provider Backend Server
Aggregates OpenSky (global) + ADSB.lol (military + regional) + ADSB.fi (optional regional),
deduplicates by ICAO24, enriches via 737k-aircraft SQLite intelligence DB, and serves
real live aircraft photographs via Planespotters.net + local dataset fallback.
"""

import asyncio
import os
import time
from collections import Counter, deque
from contextlib import asynccontextmanager
from typing import Optional

from dotenv import load_dotenv

# Always load .env BEFORE importing provider/aggregator modules
load_dotenv()

from fastapi import FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
import httpx
from pydantic import BaseModel
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from aircraft_metadata import metadata_db
from aircraft_photos import photo_service
from aircraft_routes import route_service
from opensky import opensky
from services.aggregator import aggregator
from services.blackbox_service import build_live_trace
from services.copilot_service import answer_question
from services.investigations_service import (
    INVESTIGATION_REFERENCES,
    OFFICIAL_SOURCES,
    SAFETY_RECOMMENDATIONS,
)
from services.military_aggregator import military_aggregator
from services.weather_service import (
    decode_metar_plain,
    fetch_metar,
    fetch_sigmets,
    fetch_taf,
    find_sigmets_near_path,
    sample_route_points,
)

SUPABASE_URL = (os.getenv("SUPABASE_URL") or "").strip()
SUPABASE_KEY = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()

trail_history: dict[str, deque] = {}
favorites_store: set[str] = set()
connected_clients: set[WebSocket] = set()

limiter = Limiter(key_func=get_remote_address)


def _record_trails(items: list[dict], timestamp: int) -> None:
    for item in items:
        icao = item["icao24"]
        lat = item.get("latitude")
        lon = item.get("longitude")
        if lat is None or lon is None:
            continue
        if icao not in trail_history:
            trail_history[icao] = deque(maxlen=60)
        q = trail_history[icao]
        if q and q[-1]["lat"] == lat and q[-1]["lon"] == lon:
            continue
        q.append(
            {
                "lat": lat,
                "lon": lon,
                "alt": item.get("baro_altitude"),
                "ts": timestamp,
            }
        )


async def broadcast_snapshot() -> None:
    snapshot = await aggregator.snapshot()
    if snapshot:
        _record_trails(snapshot, int(time.time()))
    if not connected_clients:
        return
    payload = {
        "type": "aircraft_update",
        "timestamp": aggregator.last_update or int(time.time()),
        "count": len(snapshot),
        "data_source": aggregator.data_source,
        "mode": aggregator.mode,
        "last_error": aggregator.last_error,
        "aircraft": snapshot,
    }
    dead: list[WebSocket] = []
    for ws in list(connected_clients):
        try:
            await ws.send_json(payload)
        except Exception:
            dead.append(ws)
    for ws in dead:
        connected_clients.discard(ws)


@asynccontextmanager
async def lifespan(app: FastAPI):
    aggregator.set_on_update(broadcast_snapshot)
    await aggregator.start()
    await military_aggregator.start()
    yield
    await military_aggregator.stop()
    await aggregator.stop()


app = FastAPI(
    title="SKYTRACE Multi-Provider API",
    description="Global aircraft tracking & aviation intelligence platform",
    version="2.0.0",
    lifespan=lifespan,
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

allowed_origins = list(
    {
        os.getenv("FRONTEND_URL", "http://localhost:5173"),
        "http://127.0.0.1:5173",
        "http://localhost:5173",
    }
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


class ModeUpdate(BaseModel):
    mode: str


class CopilotRequest(BaseModel):
    question: str
    selected_icao24: Optional[str] = None


@app.get("/")
async def root():
    return {
        "name": "SKYTRACE",
        "status": "online",
        "version": "2.0.0",
        "engine": "multi-provider",
        "data_source": aggregator.data_source,
        "docs": "/docs",
    }


@app.get("/api/health")
async def health():
    snapshot = await aggregator.snapshot()
    return {
        "status": "healthy",
        "engine": "multi-provider",
        "aircraft_count": len(snapshot),
        "last_update": aggregator.last_update,
        "data_source": aggregator.data_source,
        "mode": aggregator.mode,
        "opensky_oauth_configured": opensky.has_oauth_credentials,
        "supabase_configured": bool(SUPABASE_URL and SUPABASE_KEY),
        "connected_ws_clients": len(connected_clients),
        "metadata_db": metadata_db.stats,
        "last_error": aggregator.last_error,
    }


@app.get("/api/providers")
async def get_providers():
    return await aggregator.health()


@app.get("/api/military")
async def get_military_aircraft():
    aircraft = await military_aggregator.snapshot()
    return {
        "count": len(aircraft),
        "timestamp": int(time.time()),
        "aircraft": aircraft,
    }


@app.get("/api/military/providers")
async def get_military_providers():
    return await military_aggregator.health()


@app.websocket("/ws/military")
async def military_socket(websocket: WebSocket):
    await websocket.accept()
    try:
        while True:
            aircraft = await military_aggregator.snapshot()
            await websocket.send_json(
                {
                    "type": "military_update",
                    "timestamp": int(time.time()),
                    "count": len(aircraft),
                    "aircraft": aircraft,
                }
            )
            await asyncio.sleep(5)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass


@app.get("/api/aircraft")
@limiter.limit("60/minute")
async def get_aircraft(
    request: Request,
    lamin: Optional[float] = Query(None),
    lomin: Optional[float] = Query(None),
    lamax: Optional[float] = Query(None),
    lomax: Optional[float] = Query(None),
    category: Optional[str] = Query(None),
    country: Optional[str] = Query(None),
    region: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    min_alt_ft: Optional[float] = Query(None),
    max_alt_ft: Optional[float] = Query(None),
    airborne_only: bool = Query(False),
    search: Optional[str] = Query(None),
):
    results = await aggregator.snapshot()

    if lamin is not None and lamax is not None:
        results = [a for a in results if a["latitude"] is not None and lamin <= a["latitude"] <= lamax]
    if lomin is not None and lomax is not None:
        results = [a for a in results if a["longitude"] is not None and lomin <= a["longitude"] <= lomax]
    if category and category.lower() not in ("all", "overview"):
        cat = category.lower()
        results = [a for a in results if a.get("aircraft_type") == cat]
    if source:
        src = source.lower()
        results = [a for a in results if src in (a.get("sources") or [])]
    if country:
        ctry = country.lower()
        results = [a for a in results if (a.get("origin_country") or "").lower() == ctry]
    if region:
        reg = region.lower()
        results = [a for a in results if (a.get("region") or "").lower() == reg]
    if airborne_only:
        results = [a for a in results if not a.get("on_ground")]
    if min_alt_ft is not None:
        results = [
            a
            for a in results
            if a.get("baro_altitude") is not None and a["baro_altitude"] * 3.28084 >= min_alt_ft
        ]
    if max_alt_ft is not None:
        results = [
            a
            for a in results
            if a.get("baro_altitude") is not None and a["baro_altitude"] * 3.28084 <= max_alt_ft
        ]
    if search:
        q = search.strip().lower()
        results = [
            a
            for a in results
            if q in (a.get("callsign") or "").lower()
            or q in (a.get("icao24") or "").lower()
            or q in (a.get("origin_country") or "").lower()
            or q in ((a.get("metadata") or {}).get("operator") or "").lower()
            or q in ((a.get("metadata") or {}).get("registration") or "").lower()
        ]

    return {
        "count": len(results),
        "timestamp": aggregator.last_update or int(time.time()),
        "data_source": aggregator.data_source,
        "mode": aggregator.mode,
        "last_error": aggregator.last_error,
        "aircraft": results,
    }


@app.get("/api/aircraft/model-photo/{model_key}")
async def get_model_photo(model_key: str):
    path = photo_service.local_index.get_file(model_key)
    if not path or not path.exists():
        raise HTTPException(status_code=404, detail="Model reference photo not found")
    return FileResponse(path, media_type="image/jpeg")


# --- 3D Terrain Elevation & Real OSM Buildings Endpoints (Zero API Key) ---
_elevation_cache: dict[str, bytes] = {}
_buildings_cache: dict[str, tuple[float, list[dict]]] = {}


@app.get("/api/3d/elevation/{z}/{x}/{y}.png")
async def proxy_elevation_tile(z: int, x: int, y: int):
    if not (0 <= z <= 14):
        raise HTTPException(status_code=400, detail="Invalid zoom")
    key = f"{z}/{x}/{y}"
    if key in _elevation_cache:
        return Response(content=_elevation_cache[key], media_type="image/png")
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            r = await client.get(url)
            if r.status_code != 200:
                raise HTTPException(status_code=404, detail="Elevation tile unavailable")
            if len(_elevation_cache) < 256:
                _elevation_cache[key] = r.content
            return Response(content=r.content, media_type="image/png")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


OVERPASS_MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
]


@app.get("/api/3d/buildings")
@limiter.limit("30/minute")
async def get_3d_buildings(
    request: Request,
    lat: float = Query(...),
    lon: float = Query(...),
    radius_m: int = Query(2600),
):
    import math
    rad = min(5000, max(500, radius_m))
    # Round cache key to ~1.1 km grid so nearby lookups hit cache instantly
    cache_key = f"{round(lat, 2)}:{round(lon, 2)}:{rad}"
    now = time.time()
    cached = _buildings_cache.get(cache_key)
    if cached and cached[0] > now:
        return {
            "count": len(cached[1]),
            "buildings": cached[1],
            "cached": True,
            "source": "overpass_osm",
        }

    dlat = rad / 111320.0
    cos_lat = max(0.2, math.cos(math.radians(lat)))
    dlon = rad / (111320.0 * cos_lat)
    s, w, n, e = lat - dlat, lon - dlon, lat + dlat, lon + dlon

    query = f'[out:json][timeout:12];way["building"]({s:.5f},{w:.5f},{n:.5f},{e:.5f});out geom 700;'
    buildings: list[dict] = []
    succeeded = False
    for mirror in OVERPASS_MIRRORS:
        try:
            async with httpx.AsyncClient(timeout=14) as client:
                r = await client.post(
                    mirror,
                    data={"data": query},
                    headers={"User-Agent": "SKYTRACE/2.0 (tarunkushwaha5656@gmail.com)"},
                )
                if r.status_code != 200:
                    continue
                data = r.json()
                succeeded = True
                for el in data.get("elements") or []:
                    geom = el.get("geometry") or []
                    if len(geom) < 3:
                        continue
                    tags = el.get("tags") or {}
                    h_m = 10.0
                    raw_h = str(tags.get("height") or "").replace("m", "").strip()
                    if raw_h:
                        try:
                            h_m = max(4.0, min(420.0, float(raw_h.split()[0])))
                        except ValueError:
                            pass
                    elif tags.get("building:levels"):
                        try:
                            h_m = max(4.0, min(380.0, float(tags["building:levels"]) * 3.5))
                        except ValueError:
                            pass
                    else:
                        btype = str(tags.get("building") or "").lower()
                        if btype in ("commercial", "office", "hotel", "apartments", "tower"):
                            h_m = 28.0
                        elif btype in ("industrial", "warehouse", "hangar", "transportation", "terminal"):
                            h_m = 15.0
                        else:
                            h_m = 9.5

                    pts = []
                    for node in geom[:16]:
                        dx = (node["lon"] - lon) * 111320.0 * cos_lat
                        dz = -(node["lat"] - lat) * 111320.0
                        pts.append([round(dx, 1), round(dz, 1)])
                    buildings.append(
                        {
                            "pts": pts,
                            "h": round(h_m, 1),
                            "kind": str(tags.get("building") or "yes"),
                        }
                    )
                break
        except Exception:
            continue

    # Only cache successful responses long-term; avoid pinning transient timeouts to 0 buildings for 1 hour
    if succeeded:
        ttl = 3600 if buildings else 300
        _buildings_cache[cache_key] = (now + ttl, buildings)
    return {
        "count": len(buildings),
        "buildings": buildings,
        "cached": False,
        "source": "overpass_osm" if succeeded else "unavailable",
    }


@app.get("/api/aircraft/{icao24}/route")
@limiter.limit("60/minute")
async def get_aircraft_route(request: Request, icao24: str):
    key = icao24.strip().lower()
    ac = await aggregator.get_by_icao(key)
    if not ac:
        return {"found": False}
    return await route_service.get_route(
        callsign=ac.get("callsign"),
        lat=ac.get("latitude"),
        lon=ac.get("longitude"),
    )


@app.get("/api/aircraft/{icao24}/photo")
@limiter.limit("120/minute")
async def get_aircraft_photo(request: Request, icao24: str):
    key = icao24.strip().lower()
    ac = await aggregator.get_by_icao(key)
    if not ac:
        mil_list = await military_aggregator.snapshot()
        ac = next((m for m in mil_list if m["icao24"] == key), None)
    meta = (ac or {}).get("metadata") or {}
    return await photo_service.get_photo(
        icao24=key,
        registration=meta.get("registration") or (ac or {}).get("registration"),
        typecode=meta.get("typecode") or (ac or {}).get("typecode"),
        model=meta.get("aircraft_model") or (ac or {}).get("aircraft_model"),
        manufacturer=meta.get("manufacturer") or (ac or {}).get("manufacturer"),
    )


@app.get("/api/aircraft/{icao24}")
async def get_aircraft_by_icao(icao24: str):
    key = icao24.strip().lower()
    result = await aggregator.get_by_icao(key)
    if not result:
        raise HTTPException(status_code=404, detail="Aircraft not found in current cache")
    trail = list(trail_history.get(key, []))
    return {**result, "trail": trail}


@app.get("/api/aircraft/{icao24}/track")
async def get_aircraft_track(icao24: str):
    key = icao24.strip().lower()
    source = "backend_history"
    points: list[dict] = []

    if opensky.has_oauth_credentials and aggregator.mode != "simulation":
        try:
            os_track = await opensky.get_track(key)
            if os_track and os_track.get("path"):
                source = "opensky_track"
                for wp in os_track["path"]:
                    if wp[1] is not None and wp[2] is not None:
                        points.append(
                            {
                                "ts": wp[0],
                                "lat": wp[1],
                                "lon": wp[2],
                                "alt": wp[3],
                            }
                        )
        except Exception:
            pass

    if not points:
        points = list(trail_history.get(key, []))

    coords = [[p["lon"], p["lat"]] for p in points]
    return {
        "icao24": key,
        "source": source,
        "point_count": len(points),
        "points": points,
        "geojson": {
            "type": "Feature",
            "properties": {"icao24": key, "source": source},
            "geometry": {"type": "LineString", "coordinates": coords},
        },
    }


@app.get("/api/analytics")
async def get_analytics():
    snapshot = await aggregator.snapshot()
    total = len(snapshot)
    airborne = sum(1 for a in snapshot if not a.get("on_ground"))
    on_ground = total - airborne

    alt_values = [a["baro_altitude"] * 3.28084 for a in snapshot if a.get("baro_altitude") is not None]
    spd_values = [a["velocity"] * 1.94384 for a in snapshot if a.get("velocity") is not None]

    cat_counts = Counter(a.get("aircraft_type") or "unknown" for a in snapshot)
    source_counts = Counter(a.get("classification_source") or "adsb_category" for a in snapshot)
    conf_counts = Counter(a.get("classification_confidence") or "unverified" for a in snapshot)
    country_counts = Counter(a.get("origin_country") or "Unknown" for a in snapshot)
    region_counts = Counter(a.get("region") or "Other" for a in snapshot)
    provider_counts = Counter(
        src for a in snapshot for src in (a.get("sources") or [])
    )

    alt_bands = {
        "0-10k ft": sum(1 for v in alt_values if v < 10000),
        "10k-20k ft": sum(1 for v in alt_values if 10000 <= v < 20000),
        "20k-30k ft": sum(1 for v in alt_values if 20000 <= v < 30000),
        "30k-40k ft": sum(1 for v in alt_values if 30000 <= v < 40000),
        "40k+ ft": sum(1 for v in alt_values if v >= 40000),
    }

    speed_bands = {
        "< 150 kt": sum(1 for v in spd_values if v < 150),
        "150-300 kt": sum(1 for v in spd_values if 150 <= v < 300),
        "300-450 kt": sum(1 for v in spd_values if 300 <= v < 450),
        "450-550 kt": sum(1 for v in spd_values if 450 <= v < 550),
        "550+ kt": sum(1 for v in spd_values if v >= 550),
    }

    return {
        "timestamp": aggregator.last_update or int(time.time()),
        "data_source": aggregator.data_source,
        "total": total,
        "airborne": airborne,
        "on_ground": on_ground,
        "countries_count": len(country_counts),
        "avg_altitude_ft": round(sum(alt_values) / len(alt_values)) if alt_values else 0,
        "max_altitude_ft": round(max(alt_values)) if alt_values else 0,
        "avg_speed_kt": round(sum(spd_values) / len(spd_values)) if spd_values else 0,
        "categories": dict(cat_counts),
        "classification_sources": dict(source_counts),
        "confidence": dict(conf_counts),
        "providers": dict(provider_counts),
        "altitude_bands": alt_bands,
        "speed_bands": speed_bands,
        "regions": dict(region_counts),
        "top_countries": [{"country": c, "count": n} for c, n in country_counts.most_common(10)],
    }


@app.post("/api/config/mode")
async def set_mode(payload: ModeUpdate):
    mode = payload.mode.strip().lower()
    if mode not in ("auto", "opensky", "simulation"):
        raise HTTPException(status_code=400, detail="Mode must be auto, opensky, or simulation")
    await aggregator.set_mode(mode)
    await asyncio.sleep(0.5)
    snapshot = await aggregator.snapshot()
    return {
        "mode": aggregator.mode,
        "data_source": aggregator.data_source,
        "aircraft_count": len(snapshot),
        "last_error": aggregator.last_error,
    }


@app.get("/api/favorites")
async def list_favorites():
    return {"favorites": sorted(favorites_store)}


@app.post("/api/favorites/{icao24}")
async def add_favorite(icao24: str):
    key = icao24.strip().lower()
    favorites_store.add(key)
    return {"favorites": sorted(favorites_store)}


@app.delete("/api/favorites/{icao24}")
async def remove_favorite(icao24: str):
    key = icao24.strip().lower()
    favorites_store.discard(key)
    return {"favorites": sorted(favorites_store)}


# --- SKYTRACE Unified Platform /api/v1 Endpoints ---

@app.get("/api/v1/weather/metar/{icao}")
@limiter.limit("30/minute")
async def v1_weather_metar(request: Request, icao: str):
    code = icao.strip().upper()
    if len(code) != 4 or not code.isalnum():
        raise HTTPException(status_code=400, detail="Invalid 4-letter ICAO airport code")
    try:
        data = await fetch_metar(code)
        decoded = decode_metar_plain(data[0]) if data else None
        return {
            "icao": code,
            "source": "AviationWeather.gov",
            "observations": data,
            "decoded": decoded,
        }
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Weather service unavailable: {exc}")


@app.get("/api/v1/weather/route-check")
@limiter.limit("40/minute")
async def v1_weather_route_check(
    request: Request,
    lat: Optional[float] = Query(None),
    lon: Optional[float] = Query(None),
    dlat: Optional[float] = Query(None),
    dlon: Optional[float] = Query(None),
    orig_icao: Optional[str] = Query(None),
    dest_icao: Optional[str] = Query(None),
):
    origin_wx = None
    dest_wx = None
    sigmets_near: list[dict] = []

    tasks = []
    labels = []
    if orig_icao and len(orig_icao.strip()) == 4:
        tasks.append(fetch_metar(orig_icao.strip().upper()))
        labels.append("orig")
    if dest_icao and len(dest_icao.strip()) == 4:
        tasks.append(fetch_metar(dest_icao.strip().upper()))
        labels.append("dest")
    tasks.append(fetch_sigmets())
    labels.append("sigmets")

    results = await asyncio.gather(*tasks, return_exceptions=True)
    for lbl, res in zip(labels, results):
        if isinstance(res, Exception):
            continue
        if lbl == "orig" and isinstance(res, list) and res:
            origin_wx = decode_metar_plain(res[0])
        elif lbl == "dest" and isinstance(res, list) and res:
            dest_wx = decode_metar_plain(res[0])
        elif lbl == "sigmets" and isinstance(res, list):
            pts = sample_route_points(lat, lon, dlat, dlon)
            sigmets_near = find_sigmets_near_path(res, pts)

    return {
        "source": "AviationWeather.gov",
        "origin": origin_wx,
        "destination": dest_wx,
        "sigmets_near_route": sigmets_near,
    }


@app.get("/api/airports")
async def list_airports(limit: int = Query(1200)):
    items = metadata_db.list_major_airports(limit=min(1500, max(100, limit)))
    return {"count": len(items), "airports": items}


@app.get("/api/airports/{code}")
@limiter.limit("45/minute")
async def get_airport_live(request: Request, code: str):
    import math
    ap = metadata_db.get_airport(code)
    if not ap:
        raise HTTPException(status_code=404, detail="Airport not found in OurAirports DB")

    alat, alon = ap["lat"], ap["lon"]
    snap = await aggregator.snapshot()
    cos_lat = max(0.2, math.cos(math.radians(alat)))

    nearby = []
    for a in snap:
        plat = a.get("latitude")
        plon = a.get("longitude")
        if plat is None or plon is None:
            continue
        # Fast bounding box pre-filter (~0.6 deg ~ 66km)
        if abs(plat - alat) > 0.65 or abs(plon - alon) > (0.65 / cos_lat):
            continue
        dx = (plon - alon) * 111.32 * cos_lat
        dy = (plat - alat) * 111.32
        dist_km = math.hypot(dx, dy)
        if dist_km > 55.6:  # 30 NM
            continue
        alt_m = a.get("baro_altitude")
        alt_ft = round(alt_m * 3.28084) if alt_m is not None else None
        vr = a.get("vertical_rate") or 0
        nearby.append(
            {
                "icao24": a["icao24"],
                "callsign": a.get("callsign") or a["icao24"].upper(),
                "registration": (a.get("metadata") or {}).get("registration"),
                "operator": (a.get("metadata") or {}).get("operator"),
                "model": (a.get("metadata") or {}).get("aircraft_model"),
                "altitude_ft": alt_ft,
                "speed_kt": round(a["velocity"] * 1.94384) if a.get("velocity") is not None else None,
                "vertical_rate": vr,
                "on_ground": bool(a.get("on_ground")),
                "distance_km": round(dist_km, 1),
            }
        )

    nearby.sort(key=lambda x: x["distance_km"])
    departing = [
        x for x in nearby if x["on_ground"] or x["vertical_rate"] > 1.5
    ][:12]
    arriving = [
        x
        for x in nearby
        if not x["on_ground"] and x["vertical_rate"] < -1.0
    ][:12]
    overflying = [
        x
        for x in nearby
        if not x["on_ground"] and -1.0 <= x["vertical_rate"] <= 1.5
    ][:10]

    wx_raw = None
    wx_decoded = None
    icao_code = (ap.get("icao") or "").strip().upper()
    if len(icao_code) == 4:
        try:
            obs_list = await fetch_metar(icao_code)
            if obs_list:
                wx_raw = obs_list[0].get("rawOb")
                wx_decoded = decode_metar_plain(obs_list[0])
        except Exception:
            pass

    return {
        "airport": ap,
        "weather": wx_decoded,
        "raw_metar": wx_raw,
        "radius_nm": 30,
        "total_nearby": len(nearby),
        "departing": departing,
        "arriving": arriving,
        "overflying": overflying,
    }


@app.get("/api/v1/weather/taf/{icao}")
@limiter.limit("30/minute")
async def v1_weather_taf(request: Request, icao: str):
    code = icao.strip().upper()
    if len(code) != 4 or not code.isalnum():
        raise HTTPException(status_code=400, detail="Invalid 4-letter ICAO airport code")
    try:
        data = await fetch_taf(code)
        return {"icao": code, "source": "AviationWeather.gov", "forecasts": data}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Weather service unavailable: {exc}")


@app.get("/api/v1/weather/sigmets")
@limiter.limit("20/minute")
async def v1_weather_sigmets(request: Request):
    try:
        data = await fetch_sigmets()
        return {"count": len(data), "source": "AviationWeather.gov", "sigmets": data}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"SIGMET feed unavailable: {exc}")


@app.get("/api/v1/blackbox/live-flights")
async def v1_blackbox_live_flights():
    snap = await aggregator.snapshot()
    # Pick diverse real airborne flights with callsigns & altitude (prioritizing India + major jets)
    airborne = [
        a
        for a in snap
        if not a.get("on_ground")
        and a.get("callsign")
        and a.get("baro_altitude") is not None
        and a["baro_altitude"] > 1500
    ]
    india_first = [a for a in airborne if a.get("region") == "India"]
    verified_others = [
        a
        for a in airborne
        if a.get("region") != "India"
        and (a.get("metadata") or {}).get("registration")
    ]
    picked = (india_first[:4] + verified_others[:8])[:10]
    return {
        "count": len(picked),
        "flights": [
            {
                "icao24": a["icao24"],
                "callsign": a["callsign"],
                "registration": (a.get("metadata") or {}).get("registration"),
                "aircraft_model": (a.get("metadata") or {}).get("aircraft_model"),
                "operator": (a.get("metadata") or {}).get("operator"),
                "region": a.get("region"),
                "altitude_ft": round(a["baro_altitude"] * 3.28084) if a.get("baro_altitude") is not None else 0,
            }
            for a in picked
        ],
    }


@app.get("/api/v1/blackbox/trace/{icao24}")
async def v1_blackbox_trace(icao24: str):
    key = icao24.strip().lower()
    raw_waypoints: list[dict] = []
    source = "backend_history"

    if opensky.has_oauth_credentials and aggregator.mode != "simulation":
        try:
            os_track = await opensky.get_track(key)
            if os_track and os_track.get("path"):
                source = "opensky_track"
                for wp in os_track["path"]:
                    if wp[1] is not None and wp[2] is not None:
                        raw_waypoints.append(
                            {
                                "ts": wp[0],
                                "lat": wp[1],
                                "lon": wp[2],
                                "alt": wp[3],
                                "hdg": wp[4] if len(wp) > 4 else None,
                            }
                        )
        except Exception:
            pass

    if not raw_waypoints:
        raw_waypoints = list(trail_history.get(key, []))

    samples = build_live_trace(raw_waypoints, source=source)
    ac = await aggregator.get_by_icao(key)
    if not ac:
        mil_list = await military_aggregator.snapshot()
        ac = next((m for m in mil_list if m["icao24"] == key), None)

    return {
        "icao24": key,
        "callsign": (ac or {}).get("callsign") or key.upper(),
        "registration": ((ac or {}).get("metadata") or {}).get("registration") or (ac or {}).get("registration"),
        "aircraft_model": ((ac or {}).get("metadata") or {}).get("aircraft_model") or (ac or {}).get("aircraft_model"),
        "operator": ((ac or {}).get("metadata") or {}).get("operator") or (ac or {}).get("operator"),
        "source": source,
        "is_simulated": False,
        "count": len(samples),
        "samples": samples,
    }


@app.get("/api/v1/investigations")
async def v1_investigations():
    return {
        "references": INVESTIGATION_REFERENCES,
        "sources": OFFICIAL_SOURCES,
        "recommendations": SAFETY_RECOMMENDATIONS,
    }


@app.post("/api/v1/copilot/chat")
async def v1_copilot_chat(payload: CopilotRequest):
    snap = await aggregator.snapshot()
    mil = await military_aggregator.snapshot()
    india_cnt = sum(1 for a in snap if a.get("region") == "India")
    sel = None
    if payload.selected_icao24:
        sel = await aggregator.get_by_icao(payload.selected_icao24)
    return answer_question(
        question=payload.question,
        live_total=len(snap),
        live_mil=len(mil),
        live_india=india_cnt,
        selected_aircraft=sel,
    )


@app.websocket("/ws/aircraft")
async def aircraft_websocket(websocket: WebSocket):
    await websocket.accept()
    connected_clients.add(websocket)
    try:
        snapshot = await aggregator.snapshot()
        await websocket.send_json(
            {
                "type": "aircraft_update",
                "timestamp": aggregator.last_update or int(time.time()),
                "count": len(snapshot),
                "data_source": aggregator.data_source,
                "mode": aggregator.mode,
                "last_error": aggregator.last_error,
                "aircraft": snapshot,
            }
        )
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        connected_clients.discard(websocket)
    except Exception:
        connected_clients.discard(websocket)
