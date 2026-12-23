import { create } from "zustand";
import type {
  Aircraft,
  AircraftCategory,
  DataMode,
  DataSource,
  MapStyleId,
  UnitSystem,
} from "../types/aircraft";

export type CategoryFilter = "overview" | "favorites" | AircraftCategory;
export type ActiveNavTab =
  | "map"
  | "flights"
  | "analytics"
  | "favorites"
  | "weather"
  | "blackbox"
  | "safety"
  | "copilot"
  | "settings";

const FAV_STORAGE_KEY = "skytrace_favorites_v1";
const PREFS_STORAGE_KEY = "skytrace_prefs_v1";

interface LocalPrefs {
  units?: UnitSystem;
  mapStyle?: MapStyleId;
  alertsEnabled?: boolean;
}

function loadLocalPrefs(): LocalPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalPrefs(prefs: LocalPrefs) {
  try {
    const current = loadLocalPrefs();
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify({ ...current, ...prefs }));
  } catch {
    // Ignore storage quota errors
  }
}

const initialPrefs = loadLocalPrefs();

function loadLocalFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalFavorites(favs: string[]) {
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(favs));
  } catch {
    // Ignore storage quota errors
  }
}

interface FlyTarget {
  center: [number, number];
  zoom: number;
  nonce: number;
}

interface SkytraceState {
  aircraft: Aircraft[];
  lastUpdate: number | null;
  dataSource: DataSource;
  dataMode: DataMode;
  lastError: string | null;
  connected: boolean;

  selectedIcao: string | null;
  search: string;
  categoryFilter: CategoryFilter;
  regionFilter: string | null;
  airborneOnly: boolean;
  verifiedOnly: boolean;
  minAltFt: number;

  showFlightsDrawer: boolean;
  militaryMode: boolean;
  view3D: boolean;
  showTrail: boolean;
  followSelected: boolean;
  activeTab: ActiveNavTab;
  units: UnitSystem;
  mapStyle: MapStyleId;
  favorites: string[];
  flyTarget: FlyTarget | null;
  selectedAirportCode: string | null;
  overheadOpen: boolean;
  userLocation: [number, number] | null; // [lon, lat]
  cityApproachOnly: boolean;
  alertsEnabled: boolean;

  setSnapshot: (payload: {
    aircraft: Aircraft[];
    timestamp: number | null;
    data_source: DataSource;
    mode: DataMode;
    last_error?: string | null;
  }) => void;
  setConnected: (connected: boolean) => void;
  setSelectedIcao: (icao: string | null) => void;
  setSearch: (q: string) => void;
  setCategoryFilter: (f: CategoryFilter) => void;
  setRegionFilter: (region: string | null) => void;
  setAirborneOnly: (val: boolean) => void;
  setVerifiedOnly: (val: boolean) => void;
  setMinAltFt: (val: number) => void;
  setShowFlightsDrawer: (open: boolean) => void;
  setMilitaryMode: (on: boolean) => void;
  setView3D: (open: boolean) => void;
  setShowTrail: (show: boolean) => void;
  setFollowSelected: (follow: boolean) => void;
  setActiveTab: (tab: ActiveNavTab) => void;
  setUnits: (units: UnitSystem) => void;
  setMapStyle: (style: MapStyleId) => void;
  toggleFavorite: (icao: string) => void;
  flyTo: (center: [number, number], zoom: number) => void;
  setSelectedAirportCode: (code: string | null) => void;
  setOverheadOpen: (open: boolean) => void;
  setUserLocation: (coords: [number, number] | null) => void;
  setCityApproachOnly: (val: boolean) => void;
  setAlertsEnabled: (val: boolean) => void;
  resetFilters: () => void;
}

export const useSkytraceStore = create<SkytraceState>((set) => ({
  aircraft: [],
  lastUpdate: null,
  dataSource: "initializing",
  dataMode: "auto",
  lastError: null,
  connected: false,

  selectedIcao: null,
  search: "",
  categoryFilter: "overview",
  regionFilter: null,
  airborneOnly: false,
  verifiedOnly: false,
  minAltFt: 0,

  showFlightsDrawer:
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  militaryMode: false,
  view3D: false,
  showTrail: true,
  followSelected: false,
  activeTab: "map",
  units: initialPrefs.units || "aviation",
  mapStyle: initialPrefs.mapStyle || "dark",
  favorites: loadLocalFavorites(),
  flyTarget: null,
  selectedAirportCode: null,
  overheadOpen: false,
  userLocation: null,
  cityApproachOnly: false,
  alertsEnabled: Boolean(initialPrefs.alertsEnabled),

  setSnapshot: (payload) =>
    set({
      aircraft: payload.aircraft ?? [],
      lastUpdate: payload.timestamp ?? null,
      dataSource: payload.data_source ?? "initializing",
      dataMode: payload.mode ?? "auto",
      lastError: payload.last_error ?? null,
    }),

  setConnected: (connected) => set({ connected }),

  setSelectedIcao: (selectedIcao) =>
    set((s) => ({
      selectedIcao,
      followSelected: selectedIcao === s.selectedIcao ? s.followSelected : false,
      // On mobile screens, close the flights drawer automatically when selecting a flight so sheets never overlap
      showFlightsDrawer:
        selectedIcao && typeof window !== "undefined" && window.innerWidth < 768
          ? false
          : s.showFlightsDrawer,
    })),

  setSearch: (search) => set({ search }),
  setCategoryFilter: (categoryFilter) => set({ categoryFilter }),
  setRegionFilter: (regionFilter) => set({ regionFilter }),
  setAirborneOnly: (airborneOnly) => set({ airborneOnly }),
  setVerifiedOnly: (verifiedOnly) => set({ verifiedOnly }),
  setMinAltFt: (minAltFt) => set({ minAltFt }),
  setShowFlightsDrawer: (showFlightsDrawer) =>
    set((s) => ({
      showFlightsDrawer,
      // On mobile screens, dismiss selected flight sheet when opening the flights drawer
      selectedIcao:
        showFlightsDrawer && typeof window !== "undefined" && window.innerWidth < 768
          ? null
          : s.selectedIcao,
    })),
  setMilitaryMode: (militaryMode) =>
    set({ militaryMode, activeTab: "map", selectedIcao: null, view3D: false }),
  setView3D: (view3D) => set({ view3D }),
  setShowTrail: (showTrail) => set({ showTrail }),
  setFollowSelected: (followSelected) => set({ followSelected }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setUnits: (units) => {
    saveLocalPrefs({ units });
    set({ units });
  },
  setMapStyle: (mapStyle) => {
    saveLocalPrefs({ mapStyle });
    set({ mapStyle });
  },
  setSelectedAirportCode: (selectedAirportCode) => set({ selectedAirportCode }),
  setOverheadOpen: (overheadOpen) => set({ overheadOpen }),
  setUserLocation: (userLocation) => set({ userLocation }),
  setCityApproachOnly: (cityApproachOnly) => set({ cityApproachOnly }),
  setAlertsEnabled: (alertsEnabled) => {
    saveLocalPrefs({ alertsEnabled });
    set({ alertsEnabled });
  },

  toggleFavorite: (icao) =>
    set((s) => {
      const key = icao.toLowerCase();
      const exists = s.favorites.includes(key);
      const next = exists
        ? s.favorites.filter((f) => f !== key)
        : [key, ...s.favorites];
      saveLocalFavorites(next);
      return { favorites: next };
    }),

  flyTo: (center, zoom) =>
    set({
      flyTarget: { center, zoom, nonce: Date.now() + Math.random() },
    }),

  resetFilters: () =>
    set({
      search: "",
      categoryFilter: "overview",
      regionFilter: null,
      airborneOnly: false,
      verifiedOnly: false,
      minAltFt: 0,
      cityApproachOnly: false,
    }),
}));
