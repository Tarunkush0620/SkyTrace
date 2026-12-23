import { useEffect, useMemo, useRef, useState } from "react";
import NavRail from "./components/NavRail";
import TopBar from "./components/TopBar";
import FlightMap from "./components/FlightMap";
import AircraftPanel from "./components/AircraftPanel";
import FlightsDrawer from "./components/FlightsDrawer";
import MilitaryDrawer from "./components/MilitaryDrawer";
import TrackedStrip from "./components/TrackedStrip";
import AnalyticsModal from "./components/AnalyticsModal";
import SettingsModal from "./components/SettingsModal";
import WeatherModal from "./components/WeatherModal";
import BlackBoxModal from "./components/BlackBoxModal";
import SafetyModal from "./components/SafetyModal";
import CopilotModal from "./components/CopilotModal";
import AirportModal from "./components/AirportModal";
import OverheadModal from "./components/OverheadModal";
import AlertBanner from "./components/AlertBanner";
import Plane3DView from "./components/Plane3DView";
import { connectAircraftSocket, getAircraft } from "./services/aircraft";
import { connectMilitaryFeed, getMilitaryAircraft } from "./services/military";
import type { Aircraft } from "./types/aircraft";
import type { MilitaryAircraft } from "./types/military";
import { useSkytraceStore } from "./store/useSkytraceStore";

export default function App() {
  const aircraft = useSkytraceStore((s) => s.aircraft);
  const selectedIcao = useSkytraceStore((s) => s.selectedIcao);
  const search = useSkytraceStore((s) => s.search);
  const categoryFilter = useSkytraceStore((s) => s.categoryFilter);
  const regionFilter = useSkytraceStore((s) => s.regionFilter);
  const airborneOnly = useSkytraceStore((s) => s.airborneOnly);
  const verifiedOnly = useSkytraceStore((s) => s.verifiedOnly);
  const minAltFt = useSkytraceStore((s) => s.minAltFt);
  const cityApproachOnly = useSkytraceStore((s) => s.cityApproachOnly);
  const favorites = useSkytraceStore((s) => s.favorites);
  const militaryMode = useSkytraceStore((s) => s.militaryMode);
  const view3D = useSkytraceStore((s) => s.view3D);
  const setView3D = useSkytraceStore((s) => s.setView3D);
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const flyTo = useSkytraceStore((s) => s.flyTo);
  const setSnapshot = useSkytraceStore((s) => s.setSnapshot);
  const setConnected = useSkytraceStore((s) => s.setConnected);

  const [militaryAircraft, setMilitaryAircraft] = useState<MilitaryAircraft[]>([]);
  const [militaryConnected, setMilitaryConnected] = useState(false);
  const deepLinkDoneRef = useRef(false);

  // Shareable flight link support: /?flight=AIC2335 or /?flight=801640
  useEffect(() => {
    if (deepLinkDoneRef.current || aircraft.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const target = (params.get("flight") || "").trim().toLowerCase();
    if (!target) {
      deepLinkDoneRef.current = true;
      return;
    }
    const found = aircraft.find(
      (a) =>
        a.icao24.toLowerCase() === target ||
        (a.callsign || "").trim().toLowerCase() === target ||
        (a.metadata?.registration || "").trim().toLowerCase() === target
    );
    if (found) {
      deepLinkDoneRef.current = true;
      setSelectedIcao(found.icao24);
      if (found.longitude !== null && found.latitude !== null) {
        flyTo([found.longitude, found.latitude], 7.4);
      }
    }
  }, [aircraft, setSelectedIcao, flyTo]);

  // Global multi-provider feed
  useEffect(() => {
    getAircraft()
      .then((res) => {
        setSnapshot(res);
        setConnected(true);
      })
      .catch(() => setConnected(false));

    const conn = connectAircraftSocket(
      (msg) => {
        setSnapshot(msg);
        setConnected(true);
      },
      (status) => setConnected(status)
    );

    return () => conn.close();
  }, [setSnapshot, setConnected]);

  // Dedicated Military Intelligence feed (ADSB.lol + ADSB.fi /v2/mil)
  useEffect(() => {
    getMilitaryAircraft()
      .then((res) => setMilitaryAircraft(res.aircraft))
      .catch(() => {});

    const conn = connectMilitaryFeed(
      (msg) => setMilitaryAircraft(msg.aircraft),
      (status) => setMilitaryConnected(status)
    );

    return () => conn.close();
  }, []);

  const filteredAircraft = useMemo(() => {
    const q = search.toLowerCase().trim();
    return aircraft.filter((a) => {
      if (categoryFilter === "favorites" && !favorites.includes(a.icao24)) {
        return false;
      }
      if (
        categoryFilter !== "overview" &&
        categoryFilter !== "favorites" &&
        (a.aircraft_type || a.classification) !== categoryFilter
      ) {
        return false;
      }
      if (regionFilter && a.region !== regionFilter) {
        return false;
      }
      if (airborneOnly && a.on_ground) {
        return false;
      }
      if (
        verifiedOnly &&
        (a.classification_confidence || a.confidence) !== "verified"
      ) {
        return false;
      }
      if (cityApproachOnly) {
        if (a.on_ground || a.baro_altitude === null) return false;
        if (a.baro_altitude * 3.28084 > 15000) return false;
      }
      if (minAltFt > 0) {
        if (a.baro_altitude === null) return false;
        if (a.baro_altitude * 3.28084 < minAltFt) return false;
      }
      if (q) {
        const hay = [
          a.callsign,
          a.icao24,
          a.origin_country,
          a.metadata?.operator || "",
          a.metadata?.registration || "",
          a.metadata?.route_origin || "",
          a.metadata?.route_dest || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    aircraft,
    search,
    categoryFilter,
    regionFilter,
    airborneOnly,
    verifiedOnly,
    minAltFt,
    cityApproachOnly,
    favorites,
  ]);

  // Convert dedicated military feed items into the shared Aircraft shape for FlightMap & AircraftPanel
  const militaryMapAircraft: Aircraft[] = useMemo(() => {
    const q = search.toLowerCase().trim();
    return militaryAircraft
      .filter((m) => {
        if (!q) return true;
        return [
          m.callsign,
          m.icao24,
          m.registration || "",
          m.aircraft_model || "",
          m.operator || "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      })
      .map((m) => ({
        icao24: m.icao24,
        callsign: m.callsign,
        origin_country: m.operator || "Military (Provider-Labelled)",
        time_position: m.last_contact,
        last_contact: m.last_contact,
        longitude: m.longitude,
        latitude: m.latitude,
        baro_altitude: m.altitude,
        on_ground: Boolean(m.on_ground),
        velocity: m.velocity,
        true_track: m.heading,
        vertical_rate: m.vertical_rate ?? null,
        squawk: m.squawk ?? null,
        category: null,
        aircraft_type: "military",
        classification_source: "verified_metadata",
        classification_confidence: "verified",
        classification: "military",
        confidence: "verified",
        metadata: {
          registration: m.registration ?? null,
          typecode: m.typecode ?? null,
          manufacturer: m.manufacturer ?? null,
          aircraft_model: m.aircraft_model ?? null,
          operator: m.operator ?? null,
          owner: null,
          aircraft_type: m.aircraft_model ?? null,
          built_year: m.built_year ?? null,
          source: m.classification_source,
          route_origin: null,
          route_dest: null,
          origin_name: null,
          dest_name: null,
          progress: null,
          verified: true,
        },
        region: "Global",
        data_source: "opensky_oauth",
        sources: m.sources,
        position_age_seconds: m.position_age_seconds,
      }));
  }, [militaryAircraft, search]);

  const activeMapAircraft = militaryMode ? militaryMapAircraft : filteredAircraft;

  const selectedAircraft = useMemo(
    () => activeMapAircraft.find((a) => a.icao24 === selectedIcao) ?? null,
    [activeMapAircraft, selectedIcao]
  );

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#060a10] text-slate-100 select-none">
      {/* Full-bleed MapLibre GL JS Map */}
      <div className="absolute inset-0 pl-0 md:pl-14">
        <FlightMap aircraft={activeMapAircraft} />
      </div>

      {/* Slim Left Navigation Rail */}
      <NavRail militaryCount={militaryAircraft.length} />

      {/* Floating Top HUD Bar */}
      <TopBar />

      {/* Left Aircraft Intelligence Drawer */}
      <AircraftPanel aircraft={selectedAircraft} />

      {/* Right Drawer: Global Flights OR Dedicated Military Intelligence */}
      {militaryMode ? (
        <MilitaryDrawer
          aircraft={militaryAircraft}
          connected={militaryConnected}
        />
      ) : (
        <FlightsDrawer
          allAircraft={aircraft}
          filteredAircraft={filteredAircraft}
        />
      )}

      {/* Bottom Highlighted Flights Strip */}
      <TrackedStrip aircraft={militaryMode ? militaryMapAircraft : aircraft} />

      {/* Overlays */}
      <AlertBanner aircraft={aircraft} />
      <AirportModal />
      <OverheadModal aircraft={aircraft} />
      <AnalyticsModal />
      <WeatherModal />
      <BlackBoxModal />
      <SafetyModal />
      <CopilotModal />
      <SettingsModal />

      {/* Fullscreen Three.js 3D Live Chase View */}
      {view3D && selectedAircraft && (
        <Plane3DView
          aircraft={selectedAircraft}
          onClose={() => setView3D(false)}
        />
      )}

      {/* Subtle Attribution / Coverage Footer Pill */}
      <div className="fixed bottom-1.5 right-[338px] z-10 pointer-events-none hidden md:block text-[8px] font-mono-tech tracking-wider text-slate-500/75">
        SKYTRACE © 2026 · COVERAGE SUBJECT TO PROVIDER
      </div>
    </main>
  );
}
