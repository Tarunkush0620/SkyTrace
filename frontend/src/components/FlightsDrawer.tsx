import { useState } from "react";
import { ChevronRight, Plane, Star, X } from "lucide-react";
import type { Aircraft, AircraftCategory } from "../types/aircraft";
import {
  CATEGORY_META,
  REGION_PRESETS,
  formatAltitude,
} from "../lib/format";
import { getAltitudeColor } from "../lib/mapIcons";
import {
  useSkytraceStore,
  type CategoryFilter,
} from "../store/useSkytraceStore";

interface Props {
  allAircraft: Aircraft[];
  filteredAircraft: Aircraft[];
}

const VERIFIED_PILLS: { id: CategoryFilter; label: string; dot?: string }[] = [
  { id: "favorites", label: "Favorites" },
  { id: "overview", label: "Overview" },
  { id: "commercial", label: "Commercial", dot: CATEGORY_META.commercial.color },
  { id: "cargo", label: "Cargo", dot: CATEGORY_META.cargo.color },
  { id: "private", label: "Private", dot: CATEGORY_META.private.color },
  { id: "military", label: "Military", dot: CATEGORY_META.military.color },
];

const ADSB_PILLS: { id: AircraftCategory; label: string; dot: string }[] = [
  { id: "heavy", label: "Heavy", dot: CATEGORY_META.heavy.color },
  { id: "large", label: "Large", dot: CATEGORY_META.large.color },
  { id: "small", label: "Small", dot: CATEGORY_META.small.color },
  { id: "light", label: "Light", dot: CATEGORY_META.light.color },
  { id: "helicopter", label: "Helicopter", dot: CATEGORY_META.helicopter.color },
  { id: "high_performance", label: "High Perf", dot: CATEGORY_META.high_performance.color },
  { id: "glider", label: "Glider", dot: CATEGORY_META.glider.color },
  { id: "uav", label: "UAV", dot: CATEGORY_META.uav.color },
  { id: "unknown", label: "Unknown", dot: CATEGORY_META.unknown.color },
];

export default function FlightsDrawer({ allAircraft, filteredAircraft }: Props) {
  const [drawerTab, setDrawerTab] = useState<"overview" | "list">("overview");
  const showFlightsDrawer = useSkytraceStore((s) => s.showFlightsDrawer);
  const setShowFlightsDrawer = useSkytraceStore((s) => s.setShowFlightsDrawer);
  const categoryFilter = useSkytraceStore((s) => s.categoryFilter);
  const setCategoryFilter = useSkytraceStore((s) => s.setCategoryFilter);
  const regionFilter = useSkytraceStore((s) => s.regionFilter);
  const setRegionFilter = useSkytraceStore((s) => s.setRegionFilter);
  const selectedIcao = useSkytraceStore((s) => s.selectedIcao);
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const flyTo = useSkytraceStore((s) => s.flyTo);
  const units = useSkytraceStore((s) => s.units);
  const verifiedOnly = useSkytraceStore((s) => s.verifiedOnly);
  const setVerifiedOnly = useSkytraceStore((s) => s.setVerifiedOnly);
  const resetFilters = useSkytraceStore((s) => s.resetFilters);

  if (!showFlightsDrawer) return null;

  const total = allAircraft.length || 1;
  const typeCounts: Record<string, number> = {};
  const regionCounts: Record<string, number> = {};
  let adsbReportedCount = 0;
  let verifiedCount = 0;

  for (const a of allAircraft) {
    const t = a.aircraft_type || a.classification || "unknown";
    typeCounts[t] = (typeCounts[t] || 0) + 1;
    regionCounts[a.region] = (regionCounts[a.region] || 0) + 1;
    const conf = a.classification_confidence || a.confidence;
    if (conf === "verified") verifiedCount += 1;
    else if (conf === "category_reported") adsbReportedCount += 1;
  }

  // Show top active aircraft types sorted by count descending
  const breakdownKeys = (Object.keys(CATEGORY_META) as AircraftCategory[])
    .filter((k) => (typeCounts[k] || 0) > 0 || k === "commercial" || k === "military")
    .sort((a, b) => (typeCounts[b] || 0) - (typeCounts[a] || 0))
    .slice(0, 8);

  return (
    <aside className="fixed left-2 right-2 bottom-[64px] max-h-[64vh] md:max-h-none md:left-auto md:right-3 md:top-[66px] md:bottom-8 z-[25] md:z-20 md:w-[312px] hud-panel rounded-2xl flex flex-col overflow-hidden">
      {/* Header + Segmented View Tabs */}
      <div className="px-3.5 py-2.5 border-b border-slate-800/90 flex items-center justify-between gap-2 shrink-0 bg-gradient-to-b from-white/[0.025] to-transparent">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
            <Plane size={13} strokeWidth={2.2} />
          </div>
          <h3 className="text-[13px] font-bold tracking-wide text-white">
            Flights
          </h3>
        </div>

        <div className="flex items-center gap-1 bg-slate-900/80 border border-slate-800 rounded-lg p-0.5">
          <button
            onClick={() => setDrawerTab("overview")}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
              drawerTab === "overview"
                ? "bg-sky-500/20 text-sky-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => setDrawerTab("list")}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
              drawerTab === "list"
                ? "bg-sky-500/20 text-sky-300"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Live List
          </button>
        </div>

        <button
          onClick={() => setShowFlightsDrawer(false)}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition"
          aria-label="Close flights panel"
        >
          <X size={14} />
        </button>
      </div>

      {drawerTab === "overview" ? (
        <div className="flex-1 overflow-y-auto hud-scrollbar">
          {/* Operator / Verified Filter Pills */}
          <div className="px-3.5 pt-2.5 pb-2 border-b border-slate-800/70 space-y-1.5">
            <div className="text-[8px] tracking-[0.16em] text-slate-500 font-semibold uppercase">
              Operator Intelligence (Verified)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {VERIFIED_PILLS.map((pill) => {
                const active = categoryFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    onClick={() => setCategoryFilter(pill.id)}
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-medium flex items-center gap-1 border transition ${
                      active
                        ? "bg-sky-500/20 text-sky-200 border-sky-400/50"
                        : "bg-slate-900/60 text-slate-400 border-slate-700/60 hover:text-slate-200 hover:border-slate-600"
                    }`}
                  >
                    {pill.id === "favorites" && (
                      <Star size={9} className="text-amber-400" />
                    )}
                    {pill.dot && (
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: pill.dot }}
                      />
                    )}
                    {pill.label}
                  </button>
                );
              })}
            </div>

            <div className="text-[8px] tracking-[0.16em] text-slate-500 font-semibold uppercase pt-1">
              ADS-B Emitter Categories (extended=1)
            </div>
            <div className="flex flex-wrap gap-1">
              {ADSB_PILLS.map((pill) => {
                const active = categoryFilter === pill.id;
                const count = typeCounts[pill.id] || 0;
                return (
                  <button
                    key={pill.id}
                    onClick={() =>
                      setCategoryFilter(active ? "overview" : pill.id)
                    }
                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-medium flex items-center gap-1 border transition ${
                      active
                        ? "bg-sky-500/20 text-sky-200 border-sky-400/50"
                        : count > 0
                          ? "bg-slate-900/60 text-slate-300 border-slate-700/60 hover:text-white"
                          : "bg-slate-900/30 text-slate-600 border-slate-800/70"
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: pill.dot,
                        opacity: count > 0 ? 1 : 0.35,
                      }}
                    />
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Identification Breakdown */}
          <div className="px-3.5 py-2.5 border-b border-slate-800/70">
            <div className="flex items-center justify-between text-[10px] font-mono-tech mb-1.5">
              <span className="text-slate-200 font-semibold">
                {filteredAircraft.length.toLocaleString()} shown
                <span className="text-slate-500 font-normal">
                  {" "}
                  / {allAircraft.length.toLocaleString()}
                </span>
              </span>
              <label className="flex items-center gap-1 text-[9.5px] text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="accent-sky-400 rounded"
                />
                Verified only
              </label>
            </div>

            <div className="flex items-center gap-2 text-[9px] font-mono-tech text-slate-400 mb-2">
              <span className="text-emerald-400">{verifiedCount} verified</span>
              <span>·</span>
              <span className="text-sky-400">
                {adsbReportedCount.toLocaleString()} ADS-B cat
              </span>
            </div>

            <div className="space-y-1.5">
              {breakdownKeys.map((cat) => {
                const count = typeCounts[cat] || 0;
                const pct = Math.min(100, (count / total) * 100);
                const meta = CATEGORY_META[cat];
                return (
                  <button
                    key={cat}
                    onClick={() =>
                      setCategoryFilter(categoryFilter === cat ? "overview" : cat)
                    }
                    className="w-full flex items-center gap-2 group text-left"
                  >
                    <span className="w-[74px] text-[10px] text-slate-400 group-hover:text-white transition flex items-center gap-0.5 truncate">
                      {meta.label}
                      <ChevronRight size={9} className="opacity-40 shrink-0" />
                    </span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(pct, count > 0 ? 2.5 : 0)}%`,
                          backgroundColor: meta.color,
                          boxShadow: `0 0 8px ${meta.color}66`,
                        }}
                      />
                    </div>
                    <span className="w-9 text-right text-[10px] font-mono-tech text-slate-200">
                      {count.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* By Region Quick-Jump Grid */}
          <div className="px-3.5 py-2.5 border-b border-slate-800/70">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[8.5px] tracking-[0.16em] text-slate-500 font-semibold uppercase">
                By Region (Click to Fly)
              </span>
              {(regionFilter || categoryFilter !== "overview") && (
                <button
                  onClick={resetFilters}
                  className="text-[9.5px] text-sky-400 hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {REGION_PRESETS.map((r) => {
                const count =
                  r.id === "Global" ? allAircraft.length : regionCounts[r.id] || 0;
                const isSelected = regionFilter === r.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => {
                      flyTo(r.center, r.zoom);
                      setRegionFilter(r.id === "Global" ? null : r.id);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-[10.5px] transition ${
                      isSelected
                        ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                        : "bg-slate-900/55 border-slate-800/90 text-slate-300 hover:border-sky-500/35 hover:text-white"
                    }`}
                  >
                    <span className="truncate">{r.label}</span>
                    <span className="font-mono-tech text-[10px] text-sky-400 font-semibold">
                      {count.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Preview of Live Aircraft */}
          <div className="px-3 py-2">
            <div className="flex items-center justify-between px-0.5 mb-1.5">
              <span className="text-[8.5px] tracking-[0.16em] text-slate-500 font-semibold uppercase">
                Top Active ({filteredAircraft.length.toLocaleString()})
              </span>
              <button
                onClick={() => setDrawerTab("list")}
                className="text-[9.5px] text-sky-400 hover:text-sky-300 font-medium"
              >
                View all →
              </button>
            </div>
            <div className="space-y-1">
              {filteredAircraft.slice(0, 6).map((ac) => {
                const dot = getAltitudeColor(ac.baro_altitude, ac.on_ground);
                const active = ac.icao24 === selectedIcao;
                const acType = ac.aircraft_type || ac.classification || "unknown";
                return (
                  <button
                    key={ac.icao24}
                    onClick={() => {
                      setSelectedIcao(ac.icao24);
                      if (ac.longitude !== null && ac.latitude !== null) {
                        flyTo([ac.longitude, ac.latitude], 5.8);
                      }
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                      active
                        ? "bg-sky-500/18 border-sky-400/45"
                        : "bg-slate-900/40 border-transparent hover:bg-slate-800/60 hover:border-slate-700/60"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: dot }}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold font-mono-tech text-slate-100 truncate">
                          {ac.callsign || ac.icao24.toUpperCase()}
                        </div>
                        <div className="text-[9px] text-slate-500 truncate">
                          {CATEGORY_META[acType]?.label || "Unknown"} ·{" "}
                          {ac.origin_country}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono-tech">
                      <div className="text-[10px] text-sky-300">
                        {formatAltitude(ac.baro_altitude, units)}
                      </div>
                      <div className="text-[8.5px] text-slate-500">
                        {ac.icao24.toUpperCase()}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Full Scrollable Live Aircraft List Tab */
        <div className="flex-1 overflow-y-auto hud-scrollbar px-3 py-2.5 space-y-1">
          <div className="flex items-center justify-between px-1 pb-1.5 text-[9.5px] font-mono-tech text-slate-500">
            <span>
              SHOWING {Math.min(filteredAircraft.length, 80)} OF{" "}
              {filteredAircraft.length.toLocaleString()}
            </span>
            {regionFilter && (
              <span className="text-sky-400 font-semibold">{regionFilter}</span>
            )}
          </div>
          {filteredAircraft.slice(0, 80).map((ac) => {
            const dot = getAltitudeColor(ac.baro_altitude, ac.on_ground);
            const active = ac.icao24 === selectedIcao;
            const acType = ac.aircraft_type || ac.classification || "unknown";
            return (
              <button
                key={ac.icao24}
                onClick={() => {
                  setSelectedIcao(ac.icao24);
                  if (ac.longitude !== null && ac.latitude !== null) {
                    flyTo([ac.longitude, ac.latitude], 6.0);
                  }
                }}
                className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                  active
                    ? "bg-sky-500/18 border-sky-400/45"
                    : "bg-slate-900/45 border-transparent hover:bg-slate-800/65 hover:border-slate-700/60"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: dot }}
                  />
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-bold font-mono-tech text-slate-100 truncate">
                      {ac.callsign || ac.icao24.toUpperCase()}
                    </div>
                    <div className="text-[9.5px] text-slate-500 truncate">
                      {CATEGORY_META[acType]?.label || "Unknown"} ·{" "}
                      {ac.metadata?.operator || ac.origin_country}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono-tech">
                  <div className="text-[10.5px] text-sky-300">
                    {formatAltitude(ac.baro_altitude, units)}
                  </div>
                  <div className="text-[9px] text-slate-500">
                    {ac.true_track !== null ? `${Math.round(ac.true_track)}°` : "—"}
                  </div>
                </div>
              </button>
            );
          })}
          {filteredAircraft.length === 0 && (
            <div className="text-center py-10 text-[11px] text-slate-500">
              No aircraft match current filters.
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
