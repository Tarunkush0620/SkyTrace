import type {
  AircraftResponse,
  AnalyticsResponse,
  DataMode,
  HealthResponse,
  TrackResponse,
} from "../types/aircraft";

export const API_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export interface AircraftPhoto {
  found: boolean;
  source: "planespotters" | "airport_data" | "local_model" | "none";
  url: string | null;
  thumbnail_url: string | null;
  photographer: string | null;
  label?: string | null;
  link: string | null;
  exact_match: boolean;
}

const photoCache = new Map<string, AircraftPhoto>();

export interface FlightRoute {
  found: boolean;
  callsign?: string;
  airline?: string | null;
  origin?: {
    iata: string;
    icao?: string;
    name?: string;
    city?: string;
    country?: string;
    lat?: number;
    lon?: number;
  };
  destination?: {
    iata: string;
    icao?: string;
    name?: string;
    city?: string;
    country?: string;
    lat?: number;
    lon?: number;
  };
  total_km?: number;
  flown_km?: number;
  remaining_km?: number;
  progress?: number;
}

const routeCache = new Map<string, FlightRoute>();

export async function getAircraftRoute(icao24: string): Promise<FlightRoute> {
  const key = icao24.toLowerCase();
  const cached = routeCache.get(key);
  if (cached) return cached;
  const res = await fetch(
    `${API_URL}/api/aircraft/${encodeURIComponent(key)}/route`
  );
  if (!res.ok) return { found: false };
  const data: FlightRoute = await res.json();
  routeCache.set(key, data);
  return data;
}

export interface DecodedWeather {
  badge: string;
  risk: "low" | "moderate" | "high";
  flt_cat: string | null;
  delay_hint: string;
  wind_text: string;
  visibility_text: string;
  temp_text: string;
  summary: string;
}

export interface RouteWeatherCheck {
  source: string;
  origin: DecodedWeather | null;
  destination: DecodedWeather | null;
  sigmets_near_route: {
    icao?: string;
    fir?: string;
    hazard: string;
    qualifier?: string;
    raw?: string;
  }[];
}

export async function getRouteWeatherCheck(params: {
  lat?: number | null;
  lon?: number | null;
  dlat?: number | null;
  dlon?: number | null;
  origIcao?: string | null;
  destIcao?: string | null;
}): Promise<RouteWeatherCheck | null> {
  const qs = new URLSearchParams();
  if (params.lat != null) qs.set("lat", String(params.lat));
  if (params.lon != null) qs.set("lon", String(params.lon));
  if (params.dlat != null) qs.set("dlat", String(params.dlat));
  if (params.dlon != null) qs.set("dlon", String(params.dlon));
  if (params.origIcao) qs.set("orig_icao", params.origIcao);
  if (params.destIcao) qs.set("dest_icao", params.destIcao);
  try {
    const res = await fetch(`${API_URL}/api/v1/weather/route-check?${qs.toString()}`);
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export interface AirportInfo {
  icao: string;
  iata: string;
  name: string;
  city: string | null;
  country: string | null;
  lat: number;
  lon: number;
  type?: string;
}

export interface AirportNearbyFlight {
  icao24: string;
  callsign: string;
  registration?: string | null;
  operator?: string | null;
  model?: string | null;
  altitude_ft: number | null;
  speed_kt: number | null;
  vertical_rate: number;
  on_ground: boolean;
  distance_km: number;
}

export interface AirportLiveResponse {
  airport: AirportInfo;
  weather: DecodedWeather | null;
  raw_metar: string | null;
  radius_nm: number;
  total_nearby: number;
  departing: AirportNearbyFlight[];
  arriving: AirportNearbyFlight[];
  overflying: AirportNearbyFlight[];
}

let cachedAirports: AirportInfo[] | null = null;

export async function getAirports(): Promise<AirportInfo[]> {
  if (cachedAirports) return cachedAirports;
  const res = await fetch(`${API_URL}/api/airports?limit=1200`);
  if (!res.ok) return [];
  const data = await res.json();
  cachedAirports = data.airports || [];
  return cachedAirports!;
}

export async function getAirportLive(code: string): Promise<AirportLiveResponse> {
  const res = await fetch(
    `${API_URL}/api/airports/${encodeURIComponent(code.trim().toUpperCase())}`
  );
  if (!res.ok) throw new Error("Airport data unavailable");
  return res.json();
}

export async function getAircraftPhoto(icao24: string): Promise<AircraftPhoto> {
  const key = icao24.toLowerCase();
  const cached = photoCache.get(key);
  if (cached) return cached;

  const res = await fetch(
    `${API_URL}/api/aircraft/${encodeURIComponent(key)}/photo`
  );
  if (!res.ok) {
    return {
      found: false,
      source: "none",
      url: null,
      thumbnail_url: null,
      photographer: null,
      link: null,
      exact_match: false,
    };
  }
  const data: AircraftPhoto = await res.json();
  // Resolve backend-relative local model URLs against API_URL
  if (data.url && data.url.startsWith("/")) {
    data.url = `${API_URL}${data.url}`;
  }
  if (data.thumbnail_url && data.thumbnail_url.startsWith("/")) {
    data.thumbnail_url = `${API_URL}${data.thumbnail_url}`;
  }
  photoCache.set(key, data);
  return data;
}

export async function getAircraft(): Promise<AircraftResponse> {
  const res = await fetch(`${API_URL}/api/aircraft`);
  if (!res.ok) throw new Error("Unable to retrieve aircraft");
  return res.json();
}

export async function getHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_URL}/api/health`);
  if (!res.ok) throw new Error("Health check failed");
  return res.json();
}

export async function getAircraftTrack(icao24: string): Promise<TrackResponse> {
  const res = await fetch(
    `${API_URL}/api/aircraft/${encodeURIComponent(icao24)}/track`
  );
  if (!res.ok) throw new Error("Unable to retrieve track");
  return res.json();
}

export async function getAnalytics(): Promise<AnalyticsResponse> {
  const res = await fetch(`${API_URL}/api/analytics`);
  if (!res.ok) throw new Error("Unable to retrieve analytics");
  return res.json();
}

export async function updateDataMode(mode: DataMode): Promise<{
  mode: DataMode;
  data_source: string;
  aircraft_count: number;
  last_error: string | null;
}> {
  const res = await fetch(`${API_URL}/api/config/mode`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  if (!res.ok) throw new Error("Unable to switch data mode");
  return res.json();
}

export async function addFavoriteRemote(icao24: string): Promise<string[]> {
  const res = await fetch(
    `${API_URL}/api/favorites/${encodeURIComponent(icao24)}`,
    { method: "POST" }
  );
  if (!res.ok) throw new Error("Unable to save favorite");
  const data = await res.json();
  return data.favorites || [];
}

export async function removeFavoriteRemote(icao24: string): Promise<string[]> {
  const res = await fetch(
    `${API_URL}/api/favorites/${encodeURIComponent(icao24)}`,
    { method: "DELETE" }
  );
  if (!res.ok) throw new Error("Unable to remove favorite");
  const data = await res.json();
  return data.favorites || [];
}

export function connectAircraftSocket(
  onUpdate: (data: AircraftResponse) => void,
  onStatus?: (connected: boolean) => void
): { close: () => void } {
  let socket: WebSocket | null = null;
  let closedByClient = false;
  let retryTimer: number | null = null;
  let pingTimer: number | null = null;

  const connect = () => {
    if (closedByClient) return;
    const wsUrl = API_URL.replace(/^http/, "ws");
    socket = new WebSocket(`${wsUrl}/ws/aircraft`);

    socket.onopen = () => {
      onStatus?.(true);
      pingTimer = window.setInterval(() => {
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send("ping");
        }
      }, 20000);
    };

    socket.onmessage = (event) => {
      if (event.data === "pong") return;
      try {
        const message = JSON.parse(event.data);
        if (message.type === "aircraft_update") {
          onUpdate(message);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    socket.onclose = () => {
      onStatus?.(false);
      if (pingTimer) clearInterval(pingTimer);
      if (!closedByClient) {
        retryTimer = window.setTimeout(connect, 3500);
      }
    };

    socket.onerror = () => {
      onStatus?.(false);
    };
  };

  connect();

  return {
    close: () => {
      closedByClient = true;
      if (pingTimer) clearInterval(pingTimer);
      if (retryTimer) clearTimeout(retryTimer);
      socket?.close();
    },
  };
}
