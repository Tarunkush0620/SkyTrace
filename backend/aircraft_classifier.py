"""
Two-layer aircraft identification system:
1. Verified Metadata Intelligence (operator_type: commercial, cargo, private, military)
2. OpenSky ADS-B Emitter Category (codes 0-20 from extended=1)

Notice: Military and private are NOT ADS-B emitter categories and are NEVER
inferred from callsign or emitter category alone.
"""

from typing import Optional

ADS_B_CATEGORIES: dict[int, str] = {
    0: "unknown",
    1: "unknown",
    2: "light",
    3: "small",
    4: "large",
    5: "large",
    6: "heavy",
    7: "high_performance",
    8: "helicopter",
    9: "glider",
    10: "lighter_than_air",
    11: "parachutist",
    12: "ultralight",
    13: "unknown",
    14: "uav",
    15: "space",
    16: "surface_emergency",
    17: "surface_service",
    18: "obstacle",
    19: "obstacle",
    20: "obstacle",
}

ADS_B_CATEGORY_LABELS: dict[int, str] = {
    0: "No information",
    1: "No category information",
    2: "Light aircraft",
    3: "Small aircraft",
    4: "Large aircraft",
    5: "High vortex large",
    6: "Heavy aircraft",
    7: "High performance",
    8: "Rotorcraft",
    9: "Glider",
    10: "Lighter-than-air",
    11: "Parachutist",
    12: "Ultralight",
    13: "Reserved",
    14: "Unmanned aerial vehicle",
    15: "Space vehicle",
    16: "Surface emergency vehicle",
    17: "Surface service vehicle",
    18: "Point obstacle",
    19: "Cluster obstacle",
    20: "Line obstacle",
}


def classify_aircraft(
    category: Optional[int],
    metadata: Optional[dict] = None,
) -> dict:
    """
    Classify using:
      1. Verified operator metadata (commercial, cargo, private, military, helicopter)
      2. OpenSky ADS-B emitter category (extended=1)
    """
    metadata = metadata or {}

    if metadata.get("verified"):
        operator_type = (metadata.get("operator_type") or "").strip().lower()
        if operator_type in {"military", "private", "commercial", "cargo", "helicopter"}:
            return {
                "type": operator_type,
                "source": "verified_metadata",
                "confidence": "verified",
            }

    aircraft_type = ADS_B_CATEGORIES.get(category, "unknown") if category is not None else "unknown"
    return {
        "type": aircraft_type,
        "source": "adsb_category",
        "confidence": "category_reported" if aircraft_type != "unknown" else "unverified",
    }
