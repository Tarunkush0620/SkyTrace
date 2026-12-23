export const AVIATION_TOOLTIPS: Record<string, string> = {
  ALTITUDE:
    "Height above sea level from the aircraft's pressure sensor (FL350 means 35,000 ft).",
  SPEED: "Speed moving across the Earth's surface (knots; 1 kt ≈ 1.85 km/h).",
  HEADING: "Compass direction the aircraft is travelling (0° N, 90° E, 180° S, 270° W).",
  "VERT RATE":
    "How fast the aircraft is climbing (+) or descending (−) in metres per second or ft/min.",
  SQUAWK:
    "4-digit air traffic control radar code. Standard emergency codes: 7700 emergency, 7600 radio loss, 7500 hijack.",
  ICAO24:
    "Unique 6-character hex radio ID permanently assigned to this specific airframe worldwide.",
  "ADS-B CAT":
    "Aircraft size/category broadcast by its own radio (for example Cat 6 Heavy or Cat 8 Helicopter).",
  "CLASS SOURCE":
    "Whether the label comes from a verified registry database or only the aircraft's broadcast category.",
  "POS AGE":
    "Seconds since a ground receiver last picked up a live position broadcast from this aircraft.",
  REGISTRY: "Official or community aircraft registry that supplied the model/registration.",
  FEEDS: "Which free ADS-B networks confirmed this live aircraft position.",
  METAR: "Current live airport weather report updated roughly every 30–60 minutes.",
  TAF: "Official airport weather forecast covering the next 24–30 hours.",
  SIGMET:
    "Severe en-route weather advisory (storms, turbulence, volcanic ash, or icing) issued for pilots.",
};
