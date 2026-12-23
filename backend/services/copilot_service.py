"""
SKYTRACE Copilot — Grounded Aviation Knowledge & Live Telemetry Assistant.
Uses curated, citation-backed aviation reference knowledge plus live SKYTRACE
snapshot stats. Never invents investigation conclusions or flight-danger claims.
"""

from typing import Optional

KNOWLEDGE_BASE = [
    {
        "keywords": ["circle", "circles", "holding", "orbit", "pattern", "loop"],
        "answer": (
            "Aircraft commonly fly circular or racetrack (holding) patterns for several normal operational reasons:\n"
            "• Air traffic congestion or arrival sequencing into a busy airport.\n"
            "• Temporary weather avoidance (thunderstorms, wind shear, fog).\n"
            "• Fuel burn-off before landing or checklist completion.\n"
            "• Flight training, aerial survey, or patrol missions.\n\n"
            "Important: A live tracking map alone cannot establish which exact reason applies to a specific aircraft without ATC/operator confirmation."
        ),
        "citations": [
            {"source": "ICAO / Standard Air Traffic Procedures", "ref": "Holding Procedures"},
        ],
    },
    {
        "keywords": ["7700", "7600", "7500", "squawk", "transponder"],
        "answer": (
            "Standard international emergency transponder (squawk) codes:\n"
            "• **7700** — General emergency (medical, mechanical, fuel, or priority handling).\n"
            "• **7600** — Loss of two-way radio communications (NORDO).\n"
            "• **7500** — Unlawful interference / hijacking.\n"
            "• **1200 / 7000** — Standard VFR traffic (US/Europe respectively).\n\n"
            "Note: A reported squawk code does not by itself confirm the nature or severity of an event. Only official ATC/airline/authority statements confirm status."
        ),
        "citations": [
            {"source": "ICAO Annex 10 / Standard SSR Codes", "ref": "Transponder Mode A"},
        ],
    },
    {
        "keywords": ["black box", "fdr", "cvr", "qar", "recorder"],
        "answer": (
            "Commercial aircraft typically carry two crash-survivable recorders (often painted bright orange for visibility):\n"
            "• **FDR (Flight Data Recorder):** Records technical parameters like pressure altitude, airspeed, heading, pitch, roll, vertical acceleration (G), and engine metrics.\n"
            "• **CVR (Cockpit Voice Recorder):** Records cockpit audio, intercom, ambient cockpit sounds, and radio transmissions.\n"
            "• **QAR (Quick Access Recorder):** Non-crash-hardened recorder used for airline maintenance and safety monitoring.\n\n"
            "Black boxes are **not** live tracking devices—they record onboard and are analyzed after recovery. Open **Black Box Lab** in the left rail to explore interactive simulated FDR timelines."
        ),
        "citations": [
            {"source": "ATSB Educational Fact Sheet", "ref": "https://www.atsb.gov.au/publications/educational-fact-sheet/2022/aviation/black-box-flight-recorders"},
        ],
    },
    {
        "keywords": ["metar", "taf", "sigmet", "weather", "ifr", "vfr"],
        "answer": (
            "Three core aviation weather reports available live in SKYTRACE's **Weather Centre**:\n"
            "• **METAR:** Current observed weather at an airport (wind, visibility, clouds, temperature, altimeter pressure).\n"
            "• **TAF:** Terminal Aerodrome Forecast covering expected conditions typically over 24–30 hours.\n"
            "• **SIGMET:** Significant Meteorological advisory warning of severe turbulence, icing, thunderstorms, or volcanic ash.\n\n"
            "An active advisory near a route does not automatically mean a specific flight is affected or unsafe."
        ),
        "citations": [
            {"source": "AviationWeather.gov Data API", "ref": "https://aviationweather.gov/data/api/"},
        ],
    },
    {
        "keywords": ["ads-b", "adsb", "mlat", "radar", "missing", "military", "coverage"],
        "answer": (
            "Why some aircraft don't appear on free tracking maps:\n"
            "• **Receiver coverage:** Terrestrial ADS-B receivers are dense in Europe/North America, sparser over oceans, deserts, and parts of Asia/Africa.\n"
            "• **Privacy/blocking:** Military and some private aircraft may disable public ADS-B broadcasts or use blocked/privacy addresses.\n"
            "• **MLAT & satellite ADS-B:** Older non-ADS-B planes require multilateration (MLAT) and oceanic routes require paid satellite networks.\n\n"
            "SKYTRACE combines OpenSky (global), ADSB.fi (multi-hub regional + military), and ADSB.lol (military + regional) and deduplicates by ICAO24."
        ),
        "citations": [
            {"source": "OpenSky REST API & ADSB.lol Docs", "ref": "https://www.adsb.lol/docs/open-data/api"},
        ],
    },
    {
        "keywords": ["lift", "fly", "wing", "drag", "thrust", "weight"],
        "answer": (
            "Four fundamental forces act on an aircraft in flight:\n"
            "• **Lift** (upward): Generated primarily by wings accelerating airflow downward via wing shape (airfoil) and angle of attack.\n"
            "• **Weight** (downward): Gravity acting on the aircraft, fuel, passengers, and cargo.\n"
            "• **Thrust** (forward): Produced by jet engines or propellers.\n"
            "• **Drag** (backward): Air resistance opposing forward motion.\n\n"
            "In steady level cruise, Lift ≈ Weight and Thrust ≈ Drag."
        ),
        "citations": [
            {"source": "SKYTRACE Aviation Academy", "ref": "Fundamentals Module"},
        ],
    },
    {
        "keywords": ["ground speed", "airspeed", "altitude", "baro", "fl", "flight level"],
        "answer": (
            "Key speed and altitude terms:\n"
            "• **Indicated Airspeed (IAS):** Speed measured through surrounding air — crucial for wing lift and stall margins.\n"
            "• **Ground Speed (GS):** Actual speed over the Earth's surface (airspeed ± tailwind/headwind). ADS-B usually reports Ground Speed.\n"
            "• **Flight Level (FL):** Barometric altitude in hundreds of feet using standard pressure (1013.25 hPa). For example, **FL340 ≈ 34,000 ft**."
        ),
        "citations": [
            {"source": "ICAO Doc 8168 / Standard Flight Ops", "ref": "Altimetry & Speeds"},
        ],
    },
]


def answer_question(
    question: str,
    live_total: int = 0,
    live_mil: int = 0,
    live_india: int = 0,
    selected_aircraft: Optional[dict] = None,
) -> dict:
    q = (question or "").strip().lower()

    if any(k in q for k in ("how many", "live count", "right now", "tracking now", "india")):
        return {
            "answer": (
                f"SKYTRACE is currently tracking **{live_total:,} unique live aircraft** globally "
                f"(including **{live_india:,}** in the India sector) plus **{live_mil:,} provider-labelled military aircraft** "
                f"from the dedicated ADSB.lol + ADSB.fi military feed.\n\n"
                f"Coverage reflects publicly available receiver reports only and cannot guarantee every aircraft worldwide."
            ),
            "citations": [
                {"source": "SKYTRACE Live Multi-Provider Aggregator", "ref": "/api/providers"},
                {"source": "SKYTRACE Dedicated Military Engine", "ref": "/api/military/providers"},
            ],
            "confidence": "live_telemetry",
            "limitations": ["Public ADS-B receiver coverage varies by region."],
        }

    if selected_aircraft and any(k in q for k in ("this flight", "this aircraft", "this plane", "selected")):
        cs = selected_aircraft.get("callsign") or selected_aircraft.get("icao24", "").upper()
        alt = selected_aircraft.get("baro_altitude")
        alt_txt = f"{round(alt * 3.28084):,} ft" if alt is not None else "unknown altitude"
        spd = selected_aircraft.get("velocity")
        spd_txt = f"{round(spd * 1.94384):,} kt" if spd is not None else "unknown speed"
        model = (selected_aircraft.get("metadata") or {}).get("aircraft_model") or "model not in registry"
        return {
            "answer": (
                f"**{cs}** (`{selected_aircraft.get('icao24', '').upper()}`) — {model}.\n"
                f"Last reported at **{alt_txt}**, ground speed **{spd_txt}**.\n"
                f"Classification: **{selected_aircraft.get('aircraft_type', 'unknown')}** "
                f"(`{selected_aircraft.get('classification_confidence', 'unverified')}`)."
            ),
            "citations": [
                {"source": "SKYTRACE Live Vector + 737k Registry DB", "ref": f"/api/aircraft/{selected_aircraft.get('icao24', '')}"},
            ],
            "confidence": "source_supported",
            "limitations": ["Telemetry reflects last received public broadcast."],
        }

    for entry in KNOWLEDGE_BASE:
        if any(kw in q for kw in entry["keywords"]):
            return {
                "answer": entry["answer"],
                "citations": entry["citations"],
                "confidence": "source_supported",
                "limitations": ["Educational summary; consult official authorities for operational decisions."],
            }

    return {
        "answer": (
            "I can help explain:\n"
            "• **Live counts** (e.g., *\"How many live aircraft right now?\"*)\n"
            "• **Holding patterns** (*\"Why is a plane flying in circles?\"*)\n"
            "• **Squawk codes** (*\"What does squawk 7700 mean?\"*)\n"
            "• **Black boxes** (*\"Difference between FDR and CVR?\"*)\n"
            "• **Weather** (*\"What are METAR, TAF, and SIGMET?\"*)\n"
            "• **Flight physics** (*\"How does lift work?\"* or *\"Ground speed vs airspeed\"*)\n"
            "• **ADS-B coverage** (*\"Why are military aircraft missing?\"*)"
        ),
        "citations": [
            {"source": "SKYTRACE Knowledge Base (Local Grounded Mode)", "ref": "No external LLM API key configured"},
        ],
        "confidence": "guidance",
        "limitations": [
            "Running in local citation-backed mode. Connect an LLM + pgvector backend for open-ended document RAG."
        ],
    }
