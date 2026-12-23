"""
SKYTRACE Live Flight Telemetry Trace Service.

Computes real replayable flight parameters directly from LIVE OpenSky Network
`/tracks/all` GPS/barometric waypoints (or backend live ADS-B rolling history).
NO synthetic or simulated scenarios.

Honesty note:
- Altitude, latitude, longitude, timestamp, and heading come directly from live telemetry.
- Ground speed, vertical rate, flight-path pitch, and coordinated-turn bank are
  geometrically derived from consecutive waypoints (NOT onboard FDR accelerometers or CVR audio).
"""

import math
from typing import Optional


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1 - a)))


def _bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


def _angle_diff(a: float, b: float) -> float:
    d = (b - a + 540) % 360 - 180
    return d


def build_live_trace(raw_waypoints: list[dict], source: str) -> list[dict]:
    """
    Convert raw OpenSky /track waypoints ([{ts, lat, lon, alt, hdg?}]) into rich,
    monotonic, replay-ready telemetry samples with derived speed, V/S, pitch, and bank.
    """
    valid = [
        p
        for p in raw_waypoints
        if p.get("lat") is not None and p.get("lon") is not None and p.get("ts") is not None
    ]
    valid.sort(key=lambda x: x["ts"])
    if not valid:
        return []

    t0 = valid[0]["ts"]
    samples: list[dict] = []
    prev_hdg: Optional[float] = None
    last_good_spd_kts = 0.0

    for i, wp in enumerate(valid):
        lat = float(wp["lat"])
        lon = float(wp["lon"])
        ts = float(wp["ts"])
        alt_m = float(wp["alt"]) if wp.get("alt") is not None else 0.0
        alt_ft = round(alt_m * 3.28084)

        hdg = wp.get("hdg")
        if i > 0:
            prev = valid[i - 1]
            dt = max(0.5, ts - float(prev["ts"]))
            dist_m = _haversine_m(float(prev["lat"]), float(prev["lon"]), lat, lon)
            spd_mps = dist_m / dt
            # Sanity-clamp noisy jumps (> 360 m/s ≈ 700 kt)
            if 0 <= spd_mps <= 360:
                spd_kts = round(spd_mps * 1.94384)
                last_good_spd_kts = spd_kts
            else:
                spd_kts = last_good_spd_kts
                spd_mps = spd_kts / 1.94384

            prev_alt_m = float(prev["alt"]) if prev.get("alt") is not None else alt_m
            vs_mps = (alt_m - prev_alt_m) / dt
            vs_fpm = round(max(-6000.0, min(6000.0, vs_mps * 196.85)))

            if hdg is None:
                if dist_m > 15:
                    hdg = round(_bearing_deg(float(prev["lat"]), float(prev["lon"]), lat, lon), 1)
                else:
                    hdg = prev_hdg if prev_hdg is not None else 0.0

            # Geometrically derived flight path pitch angle (deg)
            horiz_mps = max(10.0, spd_mps)
            pitch_est = round(
                max(-18.0, min(20.0, math.degrees(math.atan2(vs_mps, horiz_mps)))), 1
            )

            # Coordinated turn bank estimate: phi = atan(v * omega / g)
            if prev_hdg is not None and dt <= 60:
                turn_rate_rad = math.radians(_angle_diff(prev_hdg, float(hdg))) / dt
                bank_rad = math.atan((spd_mps * turn_rate_rad) / 9.81)
                roll_est = round(max(-35.0, min(35.0, math.degrees(bank_rad))), 1)
            else:
                roll_est = 0.0
        else:
            spd_kts = 0
            vs_fpm = 0
            hdg = round(float(hdg), 1) if hdg is not None else 0.0
            pitch_est = 0.0
            roll_est = 0.0

        prev_hdg = float(hdg)

        if alt_ft < 100 and spd_kts < 45:
            phase = "Ground / Taxi"
        elif vs_fpm > 350:
            phase = "Climb"
        elif vs_fpm < -350:
            phase = "Descent"
        else:
            phase = "Cruise / Level"

        samples.append(
            {
                "elapsed_seconds": round(ts - t0),
                "timestamp": int(ts),
                "latitude": round(lat, 5),
                "longitude": round(lon, 5),
                "altitude_ft": alt_ft,
                "ground_speed_kts": spd_kts,
                "vertical_fpm": vs_fpm,
                "heading_deg": round(float(hdg), 1),
                "pitch_deg": pitch_est,
                "roll_deg": roll_est,
                "phase": phase,
                "source": source,
            }
        )

    # Backfill sample 0 speed/heading cleanly from sample 1 so chart never dips to 0
    if len(samples) >= 2 and samples[0]["ground_speed_kts"] == 0:
        samples[0]["ground_speed_kts"] = samples[1]["ground_speed_kts"]
        samples[0]["heading_deg"] = samples[1]["heading_deg"]

    return samples
