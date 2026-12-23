export type AircraftCategory =
  | "commercial"
  | "cargo"
  | "private"
  | "military"
  | "helicopter"
  | "heavy"
  | "large"
  | "small"
  | "light"
  | "high_performance"
  | "glider"
  | "lighter_than_air"
  | "parachutist"
  | "ultralight"
  | "uav"
  | "space"
  | "surface_emergency"
  | "surface_service"
  | "obstacle"
  | "unknown";

export type ClassificationSource = "verified_metadata" | "adsb_category";

export type ClassificationConfidence =
  | "verified"
  | "category_reported"
  | "unverified";

export type DataSource =
  | "opensky_oauth"
  | "opensky_public"
  | "simulated"
  | "initializing";

export type DataMode = "auto" | "opensky" | "simulation";

export type UnitSystem = "aviation" | "metric";

export type MapStyleId = "dark" | "voyager" | "positron" | "demo";

export interface AircraftMetadata {
  registration: string | null;
  typecode?: string | null;
  manufacturer: string | null;
  aircraft_model: string | null;
  operator: string | null;
  owner?: string | null;
  aircraft_type: string | null;
  built_year?: string | null;
  source?: string | null;
  route_origin: string | null;
  route_dest: string | null;
  origin_name: string | null;
  dest_name: string | null;
  progress: number | null;
  verified: boolean;
}

export interface TrailPoint {
  lat: number;
  lon: number;
  alt: number | null;
  ts: number;
}

export interface Aircraft {
  icao24: string;
  callsign: string;
  origin_country: string;
  time_position: number | null;
  last_contact: number | null;
  longitude: number | null;
  latitude: number | null;
  baro_altitude: number | null;
  on_ground: boolean;
  velocity: number | null;
  true_track: number | null;
  vertical_rate: number | null;
  squawk: string | null;
  category: number | null;
  aircraft_type: AircraftCategory;
  classification_source: ClassificationSource;
  classification_confidence: ClassificationConfidence;
  // Backward-compatible aliases
  classification: AircraftCategory;
  confidence: ClassificationConfidence;
  metadata: AircraftMetadata;
  region: string;
  data_source: DataSource;
  source?: string;
  sources?: string[];
  position_age_seconds?: number;
  registration?: string | null;
  aircraft_model?: string | null;
}

export interface AircraftResponse {
  type?: string;
  count: number;
  timestamp: number | null;
  data_source: DataSource;
  mode: DataMode;
  last_error?: string | null;
  aircraft: Aircraft[];
}

export interface TrackResponse {
  icao24: string;
  source: string;
  point_count: number;
  points: TrailPoint[];
  geojson: {
    type: "Feature";
    properties: Record<string, unknown>;
    geometry: {
      type: "LineString";
      coordinates: [number, number][];
    };
  };
}

export interface HealthResponse {
  status: string;
  aircraft_count: number;
  last_update: number | null;
  data_source: DataSource;
  mode: DataMode;
  opensky_oauth_configured: boolean;
  supabase_configured: boolean;
  connected_ws_clients: number;
  metadata_db?: {
    loaded: boolean;
    aircraft_count: number;
    icao_types_count: number;
    airports_count: number;
  };
  last_error: string | null;
}

export interface AnalyticsResponse {
  timestamp: number | null;
  data_source: DataSource;
  total: number;
  airborne: number;
  on_ground: number;
  countries_count: number;
  avg_altitude_ft: number;
  max_altitude_ft: number;
  avg_speed_kt: number;
  categories: Record<string, number>;
  classification_sources?: Record<string, number>;
  confidence: Record<string, number>;
  altitude_bands: Record<string, number>;
  speed_bands: Record<string, number>;
  regions: Record<string, number>;
  top_countries: { country: string; count: number }[];
}

export interface RegionPreset {
  id: string;
  label: string;
  center: [number, number];
  zoom: number;
}
