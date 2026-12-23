import type {
  AircraftCategory,
  DataSource,
  MapStyleId,
  RegionPreset,
  UnitSystem,
} from "../types/aircraft";

export const CATEGORY_META: Record<
  AircraftCategory,
  { label: string; color: string; bg: string; border: string }
> = {
  // Verified operator categories
  commercial: {
    label: "Commercial",
    color: "#22d3ee",
    bg: "rgba(34, 211, 238, 0.14)",
    border: "rgba(34, 211, 238, 0.45)",
  },
  cargo: {
    label: "Cargo",
    color: "#f59e0b",
    bg: "rgba(245, 158, 11, 0.14)",
    border: "rgba(245, 158, 11, 0.45)",
  },
  private: {
    label: "Private",
    color: "#a78bfa",
    bg: "rgba(167, 139, 250, 0.14)",
    border: "rgba(167, 139, 250, 0.45)",
  },
  military: {
    label: "Military",
    color: "#f43f5e",
    bg: "rgba(244, 63, 94, 0.15)",
    border: "rgba(244, 63, 94, 0.5)",
  },
  // OpenSky ADS-B emitter categories (extended=1)
  heavy: {
    label: "Heavy",
    color: "#fb923c",
    bg: "rgba(251, 146, 60, 0.14)",
    border: "rgba(251, 146, 60, 0.45)",
  },
  large: {
    label: "Large",
    color: "#38bdf8",
    bg: "rgba(56, 189, 248, 0.14)",
    border: "rgba(56, 189, 248, 0.45)",
  },
  small: {
    label: "Small",
    color: "#60a5fa",
    bg: "rgba(96, 165, 250, 0.14)",
    border: "rgba(96, 165, 250, 0.42)",
  },
  light: {
    label: "Light",
    color: "#2dd4bf",
    bg: "rgba(45, 212, 191, 0.14)",
    border: "rgba(45, 212, 191, 0.42)",
  },
  high_performance: {
    label: "High Perf",
    color: "#f472b6",
    bg: "rgba(244, 114, 182, 0.14)",
    border: "rgba(244, 114, 182, 0.45)",
  },
  helicopter: {
    label: "Helicopter",
    color: "#10b981",
    bg: "rgba(16, 185, 129, 0.14)",
    border: "rgba(16, 185, 129, 0.45)",
  },
  glider: {
    label: "Glider",
    color: "#a3e635",
    bg: "rgba(163, 230, 53, 0.14)",
    border: "rgba(163, 230, 53, 0.42)",
  },
  lighter_than_air: {
    label: "Balloon",
    color: "#c084fc",
    bg: "rgba(192, 132, 252, 0.14)",
    border: "rgba(192, 132, 252, 0.42)",
  },
  parachutist: {
    label: "Parachutist",
    color: "#fbbf24",
    bg: "rgba(251, 191, 36, 0.14)",
    border: "rgba(251, 191, 36, 0.4)",
  },
  ultralight: {
    label: "Ultralight",
    color: "#34d399",
    bg: "rgba(52, 211, 153, 0.14)",
    border: "rgba(52, 211, 153, 0.4)",
  },
  uav: {
    label: "UAV",
    color: "#e879f9",
    bg: "rgba(232, 121, 249, 0.15)",
    border: "rgba(232, 121, 249, 0.45)",
  },
  space: {
    label: "Space",
    color: "#818cf8",
    bg: "rgba(129, 140, 248, 0.16)",
    border: "rgba(129, 140, 248, 0.5)",
  },
  surface_emergency: {
    label: "Emergency Veh",
    color: "#ef4444",
    bg: "rgba(239, 68, 68, 0.16)",
    border: "rgba(239, 68, 68, 0.45)",
  },
  surface_service: {
    label: "Service Veh",
    color: "#facc15",
    bg: "rgba(250, 204, 21, 0.14)",
    border: "rgba(250, 204, 21, 0.4)",
  },
  obstacle: {
    label: "Obstacle",
    color: "#64748b",
    bg: "rgba(100, 116, 139, 0.14)",
    border: "rgba(100, 116, 139, 0.4)",
  },
  unknown: {
    label: "Unknown",
    color: "#7dd3fc",
    bg: "rgba(125, 211, 252, 0.14)",
    border: "rgba(125, 211, 252, 0.38)",
  },
};

export const ADS_B_CATEGORY_DESC: Record<number, string> = {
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
};

export const REGION_PRESETS: RegionPreset[] = [
  { id: "India", label: "India", center: [78.8, 21.8], zoom: 4.4 },
  { id: "Europe", label: "Europe", center: [10.5, 49.5], zoom: 3.9 },
  { id: "N. America", label: "N. America", center: [-96.5, 39.0], zoom: 3.3 },
  { id: "Asia", label: "Asia", center: [104.0, 26.0], zoom: 3.2 },
  { id: "Africa", label: "Africa", center: [22.0, 4.0], zoom: 2.9 },
  { id: "Oceania", label: "Oceania", center: [143.0, -29.0], zoom: 3.6 },
  { id: "S. America", label: "S. America", center: [-61.0, -19.0], zoom: 3.0 },
  { id: "Global", label: "Global View", center: [35.0, 20.0], zoom: 1.7 },
];

export const MAP_STYLES: Record<MapStyleId, { label: string; url: string }> = {
  dark: {
    label: "Dark Tactical",
    url: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
  },
  voyager: {
    label: "Voyager",
    url: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
  },
  positron: {
    label: "Positron Light",
    url: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  },
  demo: {
    label: "Minimal Vector",
    url: "https://demotiles.maplibre.org/style.json",
  },
};

export function formatAltitude(
  meters: number | null,
  units: UnitSystem
): string {
  if (meters === null || Number.isNaN(meters)) return "N/A";
  if (units === "metric") {
    return `${Math.round(meters).toLocaleString()} m`;
  }
  return `${Math.round(meters * 3.28084).toLocaleString()} ft`;
}

export function formatSpeed(mps: number | null, units: UnitSystem): string {
  if (mps === null || Number.isNaN(mps)) return "N/A";
  if (units === "metric") {
    return `${Math.round(mps * 3.6).toLocaleString()} km/h`;
  }
  return `${Math.round(mps * 1.94384).toLocaleString()} kt`;
}

export function formatVerticalRate(mps: number | null): string {
  if (mps === null || Number.isNaN(mps)) return "N/A";
  const sign = mps > 0 ? "+" : "";
  return `${sign}${mps.toFixed(1)} m/s`;
}

export function formatHeading(deg: number | null): string {
  if (deg === null || Number.isNaN(deg)) return "N/A";
  return `${Math.round(deg).toString().padStart(3, "0")}°`;
}

export function formatCoords(
  lat: number | null,
  lon: number | null
): string {
  if (lat === null || lon === null) return "N/A";
  const latDir = lat >= 0 ? "N" : "S";
  const lonDir = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}°${latDir}, ${Math.abs(lon).toFixed(4)}°${lonDir}`;
}

export function getDataSourceBadge(source: DataSource): {
  label: string;
  sublabel: string;
  color: string;
  bg: string;
} {
  switch (source) {
    case "opensky_oauth":
      return {
        label: "LIVE OPENSKY",
        sublabel: "OAuth2 authenticated",
        color: "#22c55e",
        bg: "rgba(34, 197, 94, 0.14)",
      };
    case "opensky_public":
      return {
        label: "PUBLIC OPENSKY",
        sublabel: "Anonymous rate-limited",
        color: "#38bdf8",
        bg: "rgba(56, 189, 248, 0.14)",
      };
    case "simulated":
      return {
        label: "SIMULATION",
        sublabel: "Demo radar feed",
        color: "#f59e0b",
        bg: "rgba(245, 158, 11, 0.14)",
      };
    default:
      return {
        label: "CONNECTING",
        sublabel: "Initializing feed",
        color: "#94a3b8",
        bg: "rgba(148, 163, 184, 0.14)",
      };
  }
}

export function countryToCodeHint(country: string): string {
  const map: Record<string, string> = {
    India: "IN",
    "United States": "US",
    "United Kingdom": "GB",
    Germany: "DE",
    France: "FR",
    "United Arab Emirates": "AE",
    Qatar: "QA",
    Singapore: "SG",
    Japan: "JP",
    "South Korea": "KR",
    "Hong Kong": "HK",
    Australia: "AU",
    Switzerland: "CH",
    Netherlands: "NL",
    Ireland: "IE",
    Turkey: "TR",
    Brazil: "BR",
    Chile: "CL",
    Egypt: "EG",
    Ethiopia: "ET",
    "South Africa": "ZA",
    China: "CN",
    Canada: "CA",
    Spain: "ES",
    Italy: "IT",
  };
  return map[country] || country.slice(0, 2).toUpperCase();
}
