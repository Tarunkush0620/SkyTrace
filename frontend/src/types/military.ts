export interface MilitaryAircraft {
  icao24: string;
  callsign: string;
  registration?: string | null;
  typecode?: string | null;
  aircraft_model?: string | null;
  manufacturer?: string | null;
  operator?: string | null;
  built_year?: string | null;
  registry_source?: string | null;
  latitude: number;
  longitude: number;
  altitude: number | null;
  baro_altitude?: number | null;
  velocity: number | null;
  heading: number | null;
  true_track?: number | null;
  vertical_rate?: number | null;
  squawk?: string | null;
  on_ground: boolean | null;
  last_contact: number;
  classification: "military";
  classification_source: string;
  classification_confidence: string;
  sources: string[];
  position_age_seconds: number;
}

export interface MilitaryResponse {
  count: number;
  timestamp: number;
  aircraft: MilitaryAircraft[];
}

export interface MilitaryProviderHealth {
  providers: Record<
    string,
    {
      status: string;
      records?: number;
      interval_seconds?: number;
      last_success?: number;
      last_error?: string | null;
    }
  >;
  counts: Record<string, number>;
  unique_total: number;
  multi_source_confirmed: number;
  max_age_seconds: number;
}
