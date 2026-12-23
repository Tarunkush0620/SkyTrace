"""
Local aircraft metadata registry and clearly-labeled global simulation telemetry generator.

Note: Simulation mode is ONLY used when live OpenSky data is unavailable (missing OAuth2
credentials, network error, or HTTP 401/403/429 rate limit) or when the user explicitly
selects 'simulation' mode. All simulated records are explicitly tagged data_source='simulated'.
"""

import math
import random
import time
from typing import Optional

from aircraft_classifier import classify_aircraft
from aircraft_metadata import metadata_db

# ICAO airline prefix hint table for non-verified display enrichment (operator name only).
# IMPORTANT: These do NOT override classification unless backed by verified metadata.
AIRLINE_CALLSIGN_MAP = {
    "IGO": ("IndiGo", "India"),
    "AIC": ("Air India", "India"),
    "AXB": ("Air India Express", "India"),
    "SEJ": ("SpiceJet", "India"),
    "VTI": ("Vistara", "India"),
    "AKJ": ("Akasa Air", "India"),
    "UAE": ("Emirates", "United Arab Emirates"),
    "ETD": ("Etihad Airways", "United Arab Emirates"),
    "FDB": ("flydubai", "United Arab Emirates"),
    "ABY": ("Air Arabia", "United Arab Emirates"),
    "QTR": ("Qatar Airways", "Qatar"),
    "SIA": ("Singapore Airlines", "Singapore"),
    "BAW": ("British Airways", "United Kingdom"),
    "DLH": ("Lufthansa", "Germany"),
    "AFR": ("Air France", "France"),
    "KLM": ("KLM Royal Dutch", "Netherlands"),
    "AAL": ("American Airlines", "United States"),
    "DAL": ("Delta Air Lines", "United States"),
    "UAL": ("United Airlines", "United States"),
    "SWA": ("Southwest Airlines", "United States"),
    "FDX": ("FedEx Express", "United States"),
    "UPS": ("UPS Airlines", "United States"),
    "GTI": ("Atlas Air", "United States"),
    "ANA": ("All Nippon Airways", "Japan"),
    "JAL": ("Japan Airlines", "Japan"),
    "CPA": ("Cathay Pacific", "Hong Kong"),
    "KAL": ("Korean Air", "South Korea"),
    "QFA": ("Qantas", "Australia"),
    "THY": ("Turkish Airlines", "Turkey"),
    "SWR": ("Swiss International", "Switzerland"),
    "RYR": ("Ryanair", "Ireland"),
    "EZY": ("easyJet", "United Kingdom"),
    "TAM": ("LATAM Airlines", "Brazil"),
    "SAA": ("South African Airways", "South Africa"),
    "MSR": ("EgyptAir", "Egypt"),
    "ETH": ("Ethiopian Airlines", "Ethiopia"),
}

# Verified metadata dictionary keyed by lowercase ICAO24
# In production, load/sync this table from Supabase `aircraft_metadata`.
VERIFIED_METADATA: dict[str, dict] = {}


def get_region_for_coords(lat: Optional[float], lon: Optional[float]) -> str:
    if lat is None or lon is None:
        return "Other"
    if 6 <= lat <= 37 and 68 <= lon <= 98:
        return "India"
    if 24 <= lat <= 72 and -12 <= lon <= 45:
        return "Europe"
    if 15 <= lat <= 72 and -168 <= lon <= -52:
        return "N. America"
    if -56 <= lat < 15 and -84 <= lon <= -34:
        return "S. America"
    if -36 <= lat <= 37 and -18 <= lon <= 52:
        return "Africa"
    if -48 <= lat <= -10 and 110 <= lon <= 180:
        return "Oceania"
    if 5 <= lat <= 72 and 45 <= lon <= 180:
        return "Asia"
    return "Other"


def enrich_aircraft(
    item: dict,
    data_source: str = "opensky_public",
    db_record: Optional[dict] = None,
) -> dict:
    icao = (item.get("icao24") or "").lower()
    callsign = (item.get("callsign") or "").strip().upper()
    category = item.get("category")

    # Priority: real SQLite intelligence DB -> in-memory simulation/runtime verified dict
    meta = db_record if db_record is not None else VERIFIED_METADATA.get(icao)

    if meta:
        cls = classify_aircraft(category, meta)
        prefix = callsign[:3] if len(callsign) >= 3 else ""
        op_fallback = AIRLINE_CALLSIGN_MAP[prefix][0] if prefix in AIRLINE_CALLSIGN_MAP else None
        enriched_meta = {
            "registration": meta.get("registration"),
            "typecode": meta.get("typecode"),
            "manufacturer": meta.get("manufacturer"),
            "aircraft_model": meta.get("aircraft_model"),
            "operator": meta.get("operator") or op_fallback,
            "owner": meta.get("owner"),
            "aircraft_type": meta.get("aircraft_type") or meta.get("aircraft_model"),
            "built_year": meta.get("built_year"),
            "source": meta.get("source"),
            "route_origin": meta.get("route_origin"),
            "route_dest": meta.get("route_dest"),
            "origin_name": meta.get("origin_name"),
            "dest_name": meta.get("dest_name"),
            "progress": meta.get("progress"),
            "verified": bool(meta.get("verified", False)),
        }
    else:
        cls = classify_aircraft(category, None)
        prefix = callsign[:3] if len(callsign) >= 3 else ""
        op_name = AIRLINE_CALLSIGN_MAP[prefix][0] if prefix in AIRLINE_CALLSIGN_MAP else None
        enriched_meta = {
            "registration": None,
            "typecode": None,
            "manufacturer": None,
            "aircraft_model": None,
            "operator": op_name,
            "owner": None,
            "aircraft_type": None,
            "built_year": None,
            "source": None,
            "route_origin": None,
            "route_dest": None,
            "origin_name": None,
            "dest_name": None,
            "progress": None,
            "verified": False,
        }

    return {
        **item,
        "icao24": icao,
        "callsign": callsign,
        "aircraft_type": cls["type"],
        "classification_source": cls["source"],
        "classification_confidence": cls["confidence"],
        # Keep alias keys synced for backward compatibility
        "classification": cls["type"],
        "confidence": cls["confidence"],
        "metadata": enriched_meta,
        "region": get_region_for_coords(item.get("latitude"), item.get("longitude")),
        "data_source": data_source,
    }


def enrich_batch(items: list[dict], data_source: str = "opensky_public") -> list[dict]:
    """Batch-enrich thousands of aircraft via a single fast chunked SQLite lookup."""
    db_map: dict[str, dict] = {}
    if data_source != "simulated" and metadata_db.stats.get("loaded"):
        icao_ids = [item.get("icao24", "") for item in items if item.get("icao24")]
        db_map = metadata_db.lookup_batch(icao_ids)
    return [
        enrich_aircraft(
            item,
            data_source=data_source,
            db_record=db_map.get((item.get("icao24") or "").lower()),
        )
        for item in items
    ]


# --- Global Realistic Simulation Engine ---

AIRPORTS = {
    "DEL": (28.5562, 77.1000, "New Delhi"),
    "BOM": (19.0896, 72.8656, "Mumbai"),
    "BLR": (13.1986, 77.7066, "Bengaluru"),
    "HYD": (17.2403, 78.4294, "Hyderabad"),
    "MAA": (12.9941, 80.1709, "Chennai"),
    "CCU": (22.6547, 88.4467, "Kolkata"),
    "AMD": (23.0772, 72.6347, "Ahmedabad"),
    "COK": (10.1520, 76.4019, "Kochi"),
    "GOI": (15.3808, 73.8314, "Goa"),
    "PNQ": (18.5822, 73.9197, "Pune"),
    "DXB": (25.2532, 55.3657, "Dubai"),
    "AUH": (24.4330, 54.6511, "Abu Dhabi"),
    "DOH": (25.2731, 51.6081, "Doha"),
    "SIN": (1.3644, 103.9915, "Singapore"),
    "BKK": (13.6900, 100.7501, "Bangkok"),
    "KUL": (2.7456, 101.7072, "Kuala Lumpur"),
    "HKG": (22.3080, 113.9185, "Hong Kong"),
    "HND": (35.5494, 139.7798, "Tokyo"),
    "ICN": (37.4602, 126.4407, "Seoul"),
    "PEK": (40.0799, 116.6031, "Beijing"),
    "PVG": (31.1443, 121.8083, "Shanghai"),
    "LHR": (51.4700, -0.4543, "London"),
    "CDG": (49.0097, 2.5479, "Paris"),
    "FRA": (50.0379, 8.5622, "Frankfurt"),
    "AMS": (52.3105, 4.7683, "Amsterdam"),
    "MAD": (40.4983, -3.5676, "Madrid"),
    "FCO": (41.8003, 12.2389, "Rome"),
    "IST": (41.2753, 28.7519, "Istanbul"),
    "ZRH": (47.4647, 8.5492, "Zurich"),
    "MUC": (48.3538, 11.7861, "Munich"),
    "JFK": (40.6413, -73.7781, "New York"),
    "LAX": (33.9416, -118.4085, "Los Angeles"),
    "ORD": (41.9742, -87.9073, "Chicago"),
    "DFW": (32.8998, -97.0403, "Dallas"),
    "MIA": (25.7959, -80.2870, "Miami"),
    "ATL": (33.6407, -84.4277, "Atlanta"),
    "SFO": (37.6213, -122.3790, "San Francisco"),
    "SEA": (47.4502, -122.3088, "Seattle"),
    "YYZ": (43.6777, -79.6248, "Toronto"),
    "DCA": (38.8512, -77.0402, "Washington"),
    "GRU": (-23.4356, -46.4731, "São Paulo"),
    "EZE": (-34.8222, -58.5358, "Buenos Aires"),
    "BOG": (4.7016, -74.1469, "Bogotá"),
    "SCL": (-33.3930, -70.7858, "Santiago"),
    "JNB": (-26.1367, 28.2411, "Johannesburg"),
    "CAI": (30.1219, 31.4056, "Cairo"),
    "ADD": (8.9779, 38.7993, "Addis Ababa"),
    "NBO": (-1.3192, 36.9278, "Nairobi"),
    "CPT": (-33.9715, 18.6021, "Cape Town"),
    "SYD": (-33.9399, 151.1753, "Sydney"),
    "MEL": (-37.6690, 144.8410, "Melbourne"),
    "AKL": (-37.0082, 174.7850, "Auckland"),
    "PER": (-31.9403, 115.9672, "Perth"),
}

ROUTE_CORRIDORS = [
    # India & South Asia (rich density so the default India view looks impressive!)
    ("DEL", "BOM", "IGO", "IndiGo", "India", "Airbus", "A320-271N", "A20N", "commercial", "VT"),
    ("BOM", "DEL", "AIC", "Air India", "India", "Boeing", "787-8 Dreamliner", "B788", "commercial", "VT"),
    ("BLR", "DEL", "VTI", "Vistara", "India", "Airbus", "A321-251NX", "A21N", "commercial", "VT"),
    ("DEL", "CCU", "IGO", "IndiGo", "India", "Airbus", "A320-271N", "A20N", "commercial", "VT"),
    ("MAA", "BOM", "SEJ", "SpiceJet", "India", "Boeing", "737-800", "B738", "commercial", "VT"),
    ("HYD", "DEL", "AKJ", "Akasa Air", "India", "Boeing", "737 MAX 8", "B38M", "commercial", "VT"),
    ("BOM", "COK", "AXB", "Air India Express", "India", "Boeing", "737-800", "B738", "commercial", "VT"),
    ("DEL", "AMD", "IGO", "IndiGo", "India", "Airbus", "A320neo", "A20N", "commercial", "VT"),
    ("BLR", "CCU", "IGO", "IndiGo", "India", "Airbus", "A321neo", "A21N", "commercial", "VT"),
    ("PNQ", "DEL", "AIC", "Air India", "India", "Airbus", "A320neo", "A20N", "commercial", "VT"),
    ("GOI", "BOM", "IGO", "IndiGo", "India", "ATR", "72-600", "AT76", "commercial", "VT"),
    ("HYD", "BLR", "FDX", "FedEx Express", "United States", "Boeing", "767-300F", "B763", "cargo", "N"),
    ("DEL", "DXB", "UAE", "Emirates", "United Arab Emirates", "Boeing", "777-300ER", "B77W", "commercial", "A6"),
    ("BOM", "DXB", "FDB", "flydubai", "United Arab Emirates", "Boeing", "737 MAX 8", "B38M", "commercial", "A6"),
    ("DEL", "SIN", "SIA", "Singapore Airlines", "Singapore", "Airbus", "A350-900", "A359", "commercial", "9V"),
    ("MAA", "SIN", "IGO", "IndiGo", "India", "Airbus", "A321neo", "A21N", "commercial", "VT"),
    ("BLR", "DOH", "QTR", "Qatar Airways", "Qatar", "Boeing", "787-9", "B789", "commercial", "A7"),
    ("BOM", "AUH", "ETD", "Etihad Airways", "United Arab Emirates", "Airbus", "A350-1000", "A35K", "commercial", "A6"),
    ("DEL", "LHR", "AIC", "Air India", "India", "Boeing", "777-300ER", "B77W", "commercial", "VT"),
    ("BOM", "LHR", "BAW", "British Airways", "United Kingdom", "Airbus", "A350-1000", "A35K", "commercial", "G"),
    ("DEL", "FRA", "DLH", "Lufthansa", "Germany", "Boeing", "747-8i", "B748", "commercial", "D"),
    ("DEL", "BLR", "IAF", "Indian Air Force", "India", "Boeing", "C-17 Globemaster", "C17", "military", "CB"),
    ("BOM", "PNQ", "PHL", "Pawan Hans", "India", "Sikorsky", "S-76D Helicopter", "S76", "helicopter", "VT"),
    ("DEL", "AMD", "VJV", "Reliance Air", "India", "Bombardier", "Global 6500", "GLEX", "private", "VT"),
    # Middle East & Asia
    ("DXB", "SIN", "UAE", "Emirates", "United Arab Emirates", "Airbus", "A380-800", "A388", "commercial", "A6"),
    ("DOH", "BKK", "QTR", "Qatar Airways", "Qatar", "Airbus", "A380-800", "A388", "commercial", "A7"),
    ("SIN", "HND", "SIA", "Singapore Airlines", "Singapore", "Boeing", "787-10", "B78X", "commercial", "9V"),
    ("HKG", "BKK", "CPA", "Cathay Pacific", "Hong Kong", "Airbus", "A330-300", "A333", "commercial", "B"),
    ("HND", "ICN", "ANA", "All Nippon Airways", "Japan", "Boeing", "787-9", "B789", "commercial", "JA"),
    ("PVG", "SIN", "CPA", "Cathay Pacific", "Hong Kong", "Airbus", "A350-900", "A359", "cargo", "B"),
    ("KUL", "PEK", "FDX", "FedEx Express", "United States", "Boeing", "777F", "B77L", "cargo", "N"),
    ("DXB", "IST", "THY", "Turkish Airlines", "Turkey", "Airbus", "A330-300", "A333", "commercial", "TC"),
    ("DOH", "FRA", "QTR", "Qatar Airways", "Qatar", "Airbus", "A350-900", "A359", "commercial", "A7"),
    ("DXB", "AUH", "ABY", "Air Arabia", "United Arab Emirates", "Airbus", "A320-214", "A320", "commercial", "A6"),
    ("HND", "PVG", "JAL", "Japan Airlines", "Japan", "Boeing", "767-300ER", "B763", "commercial", "JA"),
    ("ICN", "HKG", "KAL", "Korean Air", "South Korea", "Boeing", "747-8F", "B748", "cargo", "HL"),
    # Europe
    ("LHR", "FRA", "BAW", "British Airways", "United Kingdom", "Airbus", "A320neo", "A20N", "commercial", "G"),
    ("CDG", "AMS", "AFR", "Air France", "France", "Airbus", "A220-300", "BCS3", "commercial", "F"),
    ("MAD", "FCO", "RYR", "Ryanair", "Ireland", "Boeing", "737-800", "B738", "commercial", "EI"),
    ("ZRH", "LHR", "SWR", "Swiss International", "Switzerland", "Airbus", "A220-300", "BCS3", "commercial", "HB"),
    ("MUC", "IST", "DLH", "Lufthansa", "Germany", "Airbus", "A321neo", "A21N", "commercial", "D"),
    ("AMS", "MAD", "KLM", "KLM Royal Dutch", "Netherlands", "Boeing", "737-900", "B739", "commercial", "PH"),
    ("FRA", "IST", "UPS", "UPS Airlines", "United States", "Boeing", "767-300F", "B763", "cargo", "N"),
    ("LHR", "ZRH", "GJV", "NetJets Europe", "Switzerland", "Cessna", "Citation Longitude", "C700", "private", "CS"),
    ("CDG", "MUC", "RAF", "Royal Air Force", "United Kingdom", "Airbus", "A400M Atlas", "A400", "military", "ZM"),
    ("AMS", "LHR", "EZY", "easyJet", "United Kingdom", "Airbus", "A320-214", "A320", "commercial", "G"),
    ("FCO", "FRA", "DLH", "Lufthansa", "Germany", "Airbus", "A319-114", "A319", "commercial", "D"),
    ("LHR", "CDG", "HLE", "London Air Rescue", "United Kingdom", "Airbus", "H145 Helicopter", "EC45", "helicopter", "G"),
    # North America
    ("JFK", "LAX", "AAL", "American Airlines", "United States", "Airbus", "A321-253NX", "A21N", "commercial", "N"),
    ("ORD", "DFW", "UAL", "United Airlines", "United States", "Boeing", "737-900ER", "B739", "commercial", "N"),
    ("MIA", "ATL", "DAL", "Delta Air Lines", "United States", "Boeing", "757-200", "B752", "commercial", "N"),
    ("DFW", "DCA", "SWA", "Southwest Airlines", "United States", "Boeing", "737-8H4", "B738", "commercial", "N"),
    ("SFO", "SEA", "UAL", "United Airlines", "United States", "Airbus", "A320-232", "A320", "commercial", "N"),
    ("YYZ", "MIA", "DAL", "Delta Air Lines", "United States", "Airbus", "A220-100", "BCS1", "commercial", "N"),
    ("ORD", "LAX", "FDX", "FedEx Express", "United States", "McDonnell Douglas", "MD-11F", "MD11", "cargo", "N"),
    ("MIA", "JFK", "GTI", "Atlas Air", "United States", "Boeing", "747-400F", "B744", "cargo", "N"),
    ("SFO", "LAX", "NJE", "Executive Jet Mgmt", "United States", "Gulfstream", "G650ER", "GLF6", "private", "N"),
    ("DCA", "ORD", "RCH", "US Air Force", "United States", "Boeing", "KC-135 Stratotanker", "K35R", "military", "AF"),
    ("LAX", "SFO", "BFL", "Coastal Heli Ops", "United States", "Bell", "429 GlobalRanger Helicopter", "B429", "helicopter", "N"),
    ("JFK", "LHR", "BAW", "British Airways", "United Kingdom", "Boeing", "777-200ER", "B772", "commercial", "G"),
    ("FRA", "JFK", "DLH", "Lufthansa", "Germany", "Airbus", "A340-600", "A346", "commercial", "D"),
    # South America
    ("GRU", "EZE", "TAM", "LATAM Airlines", "Brazil", "Airbus", "A320neo", "A20N", "commercial", "PT"),
    ("BOG", "MIA", "AAL", "American Airlines", "United States", "Boeing", "737 MAX 8", "B38M", "commercial", "N"),
    ("SCL", "GRU", "TAM", "LATAM Airlines", "Chile", "Boeing", "787-9", "B789", "commercial", "CC"),
    # Africa
    ("JNB", "CAI", "MSR", "EgyptAir", "Egypt", "Boeing", "787-9", "B789", "commercial", "SU"),
    ("ADD", "DXB", "ETH", "Ethiopian Airlines", "Ethiopia", "Airbus", "A350-900", "A359", "commercial", "ET"),
    ("CPT", "JNB", "SAA", "South African Airways", "South Africa", "Airbus", "A320-232", "A320", "commercial", "ZS"),
    ("NBO", "DOH", "QTR", "Qatar Airways", "Qatar", "Boeing", "787-8", "B788", "commercial", "A7"),
    # Oceania
    ("SYD", "MEL", "QFA", "Qantas", "Australia", "Boeing", "737-800", "B738", "commercial", "VH"),
    ("SYD", "AKL", "QFA", "Qantas", "Australia", "Airbus", "A330-200", "A332", "commercial", "VH"),
    ("PER", "SIN", "SIA", "Singapore Airlines", "Singapore", "Boeing", "787-10", "B78X", "commercial", "9V"),
]


def _bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dlon = math.radians(lon2 - lon1)
    y = math.sin(dlon) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(dlon)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


class SimulatedAirspace:
    """Deterministic-feeling global radar simulator for offline / rate-limited mode."""

    def __init__(self, copies_per_corridor: int = 3):
        rng = random.Random(42)
        self.flights: list[dict] = []
        idx = 0
        for corridor in ROUTE_CORRIDORS:
            orig, dest, prefix, operator, country, mfg, model, type_code, op_type, reg_pfx = corridor
            for copy_i in range(copies_per_corridor):
                idx += 1
                # Flip direction for alternating copies
                o_code, d_code = (orig, dest) if copy_i % 2 == 0 else (dest, orig)
                olat, olon, oname = AIRPORTS[o_code]
                dlat, dlon, dname = AIRPORTS[d_code]

                icao = f"{(0x800000 + idx * 973) & 0xFFFFFF:06x}"
                flight_num = 100 + ((idx * 37) % 880)
                callsign = f"{prefix}{flight_num}"
                reg = f"{reg_pfx}-{chr(65 + (idx % 26))}{chr(65 + ((idx * 7) % 26))}{chr(65 + ((idx * 13) % 26))}"

                progress = (copy_i * 0.31 + rng.uniform(0.05, 0.25)) % 0.92 + 0.04
                base_alt = (
                    rng.uniform(900, 2600)
                    if op_type == "helicopter"
                    else rng.uniform(9500, 12800)
                    if op_type in ("commercial", "cargo")
                    else rng.uniform(7500, 13400)
                )
                base_speed = (
                    rng.uniform(65, 95)
                    if op_type == "helicopter"
                    else rng.uniform(210, 265)
                )
                # Slight lateral jitter so parallel tracks don't stack on top of each other
                lat_offset = rng.uniform(-0.8, 0.8)
                lon_offset = rng.uniform(-0.8, 0.8)

                # Leave ~6% intentionally unverified to honor blueprint transparency rules
                is_verified = (idx % 17 != 0)
                if not is_verified:
                    VERIFIED_METADATA.pop(icao, None)
                else:
                    VERIFIED_METADATA[icao] = {
                        "icao24": icao,
                        "registration": reg,
                        "manufacturer": mfg,
                        "aircraft_model": f"{mfg} {model}",
                        "operator": operator,
                        "operator_type": op_type,
                        "aircraft_type": f"{type_code} · {mfg} {model}",
                        "route_origin": o_code,
                        "route_dest": d_code,
                        "origin_name": oname,
                        "dest_name": dname,
                        "verified": True,
                    }

                self.flights.append(
                    {
                        "icao24": icao,
                        "callsign": callsign,
                        "origin_country": country,
                        "o_code": o_code,
                        "d_code": d_code,
                        "olat": olat + lat_offset,
                        "olon": olon + lon_offset,
                        "dlat": dlat + lat_offset,
                        "dlon": dlon + lon_offset,
                        "progress": progress,
                        "speed_progress": rng.uniform(0.00055, 0.00145),
                        "cruise_alt": base_alt,
                        "velocity": base_speed,
                        "squawk": f"{rng.randint(1000, 7770):04d}",
                        "op_type": op_type,
                        "on_ground": False,
                    }
                )

    def _compute_position(self, f: dict, prog: float) -> tuple[float, float, float, float, float]:
        # Smooth linear interpolation with slight great-circle-like arc bulge
        lat = f["olat"] + (f["dlat"] - f["olat"]) * prog
        lon = f["olon"] + (f["dlon"] - f["olon"]) * prog
        # Slight curve for longer flights
        arc = math.sin(prog * math.pi) * min(2.2, abs(f["dlon"] - f["olon"]) * 0.03)
        lat += arc

        next_prog = min(1.0, prog + 0.005)
        nlat = f["olat"] + (f["dlat"] - f["olat"]) * next_prog + math.sin(next_prog * math.pi) * min(2.2, abs(f["dlon"] - f["olon"]) * 0.03)
        nlon = f["olon"] + (f["dlon"] - f["olon"]) * next_prog
        heading = _bearing_deg(lat, lon, nlat, nlon)

        # Realistic climb/cruise/descent profile
        if prog < 0.14:
            alt = f["cruise_alt"] * (0.15 + 0.85 * (prog / 0.14))
            vr = 8.4
        elif prog > 0.86:
            alt = f["cruise_alt"] * (0.15 + 0.85 * ((1.0 - prog) / 0.14))
            vr = -6.8
        else:
            alt = f["cruise_alt"]
            vr = 0.0
        return round(lat, 5), round(lon, 5), round(alt, 1), round(heading, 1), vr

    def seed_trails(self, trail_store: dict, max_points: int = 24) -> None:
        now = int(time.time())
        for f in self.flights:
            icao = f["icao24"]
            pts = []
            for step in range(max_points, 0, -1):
                p = f["progress"] - step * f["speed_progress"] * 4.5
                if p < 0.01:
                    continue
                lat, lon, alt, _, _ = self._compute_position(f, p)
                pts.append(
                    {
                        "lat": lat,
                        "lon": lon,
                        "alt": alt,
                        "ts": now - step * 18,
                    }
                )
            trail_store[icao] = pts

    def step(self) -> tuple[list[dict], int]:
        now = int(time.time())
        states: list[dict] = []
        for f in self.flights:
            f["progress"] += f["speed_progress"]
            if f["progress"] >= 0.99:
                f["progress"] = 0.02
                # Swap origin and destination for seamless turnaround
                f["olat"], f["dlat"] = f["dlat"], f["olat"]
                f["olon"], f["dlon"] = f["dlon"], f["olon"]
                f["o_code"], f["d_code"] = f["d_code"], f["o_code"]
                meta = VERIFIED_METADATA.get(f["icao24"])
                if meta:
                    meta["route_origin"], meta["route_dest"] = meta["route_dest"], meta["route_origin"]
                    meta["origin_name"], meta["dest_name"] = meta["dest_name"], meta["origin_name"]

            lat, lon, alt, heading, vr = self._compute_position(f, f["progress"])
            meta = VERIFIED_METADATA.get(f["icao24"])
            if meta:
                meta["progress"] = round(f["progress"], 3)

            sim_category = (
                8
                if f["op_type"] == "helicopter"
                else 6
                if f["op_type"] in ("cargo", "military")
                else 3
                if f["op_type"] == "private"
                else 4
            )
            states.append(
                {
                    "icao24": f["icao24"],
                    "callsign": f["callsign"],
                    "origin_country": f["origin_country"],
                    "time_position": now,
                    "last_contact": now,
                    "longitude": lon,
                    "latitude": lat,
                    "baro_altitude": alt,
                    "on_ground": False,
                    "velocity": round(f["velocity"], 1),
                    "true_track": heading,
                    "vertical_rate": vr,
                    "squawk": f["squawk"],
                    "category": sim_category,
                }
            )
        return states, now


simulator = SimulatedAirspace(copies_per_corridor=3)
