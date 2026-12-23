import {
  Building2,
  Gauge,
  Globe2,
  LocateFixed,
  Package,
  Plane,
  PlaneLanding,
  Radio,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AlertsBellHint } from "./AlertBanner";
import { useSkytraceStore } from "../store/useSkytraceStore";

export default function TopBar() {
  const aircraft = useSkytraceStore((s) => s.aircraft);
  const search = useSkytraceStore((s) => s.search);
  const setSearch = useSkytraceStore((s) => s.setSearch);
  const showFlightsDrawer = useSkytraceStore((s) => s.showFlightsDrawer);
  const setShowFlightsDrawer = useSkytraceStore((s) => s.setShowFlightsDrawer);
  const setOverheadOpen = useSkytraceStore((s) => s.setOverheadOpen);
  const cityApproachOnly = useSkytraceStore((s) => s.cityApproachOnly);
  const setCityApproachOnly = useSkytraceStore((s) => s.setCityApproachOnly);
  const units = useSkytraceStore((s) => s.units);

  const airborne = aircraft.filter((a) => !a.on_ground).length;
  const onGround = aircraft.length - airborne;
  const military = aircraft.filter((a) => (a.aircraft_type || a.classification) === "military").length;
  const cargo = aircraft.filter((a) => (a.aircraft_type || a.classification) === "cargo").length;
  const heavy = aircraft.filter((a) => (a.aircraft_type || a.classification) === "heavy").length;
  const heli = aircraft.filter((a) => (a.aircraft_type || a.classification) === "helicopter").length;
  const countries = new Set(aircraft.map((a) => a.origin_country)).size;

  const altSamples = aircraft.filter(
    (a) => !a.on_ground && a.baro_altitude !== null && a.baro_altitude > 0
  );
  const avgAltMeters = altSamples.length
    ? altSamples.reduce((acc, a) => acc + (a.baro_altitude ?? 0), 0) /
      altSamples.length
    : 0;
  const avgAltDisplay =
    units === "metric"
      ? `${(avgAltMeters / 1000).toFixed(1)} km`
      : `FL${Math.round((avgAltMeters * 3.28084) / 100)}`;

  return (
    <header className="fixed top-2.5 left-2.5 right-2.5 md:top-3 md:left-[68px] md:right-3 z-20 flex items-center gap-1.5 md:gap-2 pointer-events-none h-[42px] md:h-[44px]">
      {/* Brand + Search */}
      <div className="pointer-events-auto hud-panel rounded-xl h-full px-3 md:px-3.5 flex items-center gap-2 md:gap-2.5 min-w-0 flex-1 md:max-w-[380px]">
        <div className="hidden sm:flex items-center pr-2.5 border-r border-slate-700/70 shrink-0">
          <span className="font-extrabold tracking-[0.22em] text-[11.5px] bg-gradient-to-r from-sky-300 to-cyan-200 bg-clip-text text-transparent">
            SKYTRACE
          </span>
        </div>
        <Search size={14} className="text-sky-400/80 shrink-0" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Callsign, reg, ICAO..."
          className="w-full bg-transparent border-0 outline-none text-[12px] text-slate-100 placeholder:text-slate-500 font-mono-tech"
        />
        {search && (
          <button
            onClick={() => setSearch("")}
            className="text-slate-400 hover:text-white shrink-0"
            aria-label="Clear search"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Filters toggle pill */}
      <button
        onClick={() => setShowFlightsDrawer(!showFlightsDrawer)}
        className={`pointer-events-auto hud-panel rounded-xl h-full px-3 text-[10.5px] font-bold tracking-[0.12em] flex items-center gap-1.5 transition shrink-0 ${
          showFlightsDrawer
            ? "border-sky-400/50 text-sky-300 bg-sky-500/10"
            : "text-slate-300 hover:text-white"
        }`}
      >
        <SlidersHorizontal size={13} />
        <span className="hidden sm:inline">FILTERS</span>
      </button>

      {/* One-tap "What's Flying Over Me?" GPS button */}
      <button
        onClick={() => setOverheadOpen(true)}
        title="Show 5 closest flights over my GPS location right now"
        className="pointer-events-auto hud-panel rounded-xl h-full px-2.5 sm:px-3 text-[10.5px] font-bold tracking-[0.1em] flex items-center gap-1.5 text-emerald-300 hover:bg-emerald-500/15 border-emerald-500/35 transition shrink-0"
      >
        <LocateFixed size={13} />
        <span className="hidden md:inline">OVER ME</span>
      </button>

      {/* Quick filter for low-altitude planes (great for crisp 3D buildings view!) */}
      <button
        onClick={() => setCityApproachOnly(!cityApproachOnly)}
        title="Show airborne flights below 15,000 ft (ideal for viewing real 3D buildings in 3D View)"
        className={`pointer-events-auto hidden lg:flex hud-panel rounded-xl h-full px-2.5 text-[10px] font-bold tracking-[0.1em] items-center gap-1.5 transition shrink-0 ${
          cityApproachOnly
            ? "border-violet-400/55 text-violet-200 bg-violet-500/18"
            : "text-slate-300 hover:text-violet-200"
        }`}
      >
        <Building2 size={13} />
        <span>LOW / 3D</span>
      </button>

      {/* Browser alerts bell for saved flights */}
      <AlertsBellHint />

      {/* Inline Global Telemetry Counters */}
      <div className="pointer-events-auto hidden xl:flex hud-panel rounded-xl h-full px-3.5 items-center gap-4 shrink-0">
        <div className="flex items-center gap-1.5">
          <Plane size={13} className="text-sky-400" />
          <div className="leading-none">
            <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
              Tracked
            </div>
            <div className="text-[12px] font-bold font-mono-tech text-slate-100 mt-0.5">
              {aircraft.length.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="w-px h-5 bg-slate-800" />

        <div className="flex items-center gap-1.5">
          <Radio size={13} className="text-emerald-400" />
          <div className="leading-none">
            <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
              Airborne
            </div>
            <div className="text-[12px] font-bold font-mono-tech text-emerald-300 mt-0.5">
              {airborne.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="w-px h-5 bg-slate-800" />

        <div className="flex items-center gap-1.5">
          <PlaneLanding size={13} className="text-amber-400" />
          <div className="leading-none">
            <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
              Ground
            </div>
            <div className="text-[12px] font-bold font-mono-tech text-slate-200 mt-0.5">
              {onGround.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="w-px h-5 bg-slate-800" />

        <div className="flex items-center gap-1.5">
          <Gauge size={13} className="text-violet-400" />
          <div className="leading-none">
            <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
              Avg Alt
            </div>
            <div className="text-[12px] font-bold font-mono-tech text-slate-100 mt-0.5">
              {avgAltDisplay}
            </div>
          </div>
        </div>

        <div className="w-px h-5 bg-slate-800" />

        <div className="flex items-center gap-1.5">
          <Globe2 size={13} className="text-cyan-400" />
          <div className="leading-none">
            <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
              Countries
            </div>
            <div className="text-[12px] font-bold font-mono-tech text-slate-100 mt-0.5">
              {countries.toLocaleString()}
            </div>
          </div>
        </div>

        {(cargo > 0 || military > 0 || heavy > 0 || heli > 0) && (
          <>
            <div className="w-px h-5 bg-slate-800" />
            {heavy > 0 && (
              <div className="flex items-center gap-1.5">
                <Plane size={13} className="text-orange-400" />
                <div className="leading-none">
                  <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
                    Heavy
                  </div>
                  <div className="text-[12px] font-bold font-mono-tech text-orange-300 mt-0.5">
                    {heavy.toLocaleString()}
                  </div>
                </div>
              </div>
            )}
            {heli > 0 && (
              <div className="flex items-center gap-1.5">
                <Radio size={13} className="text-emerald-400" />
                <div className="leading-none">
                  <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
                    Heli
                  </div>
                  <div className="text-[12px] font-bold font-mono-tech text-emerald-300 mt-0.5">
                    {heli.toLocaleString()}
                  </div>
                </div>
              </div>
            )}
            {cargo > 0 && (
              <div className="flex items-center gap-1.5">
                <Package size={13} className="text-amber-400" />
                <div className="leading-none">
                  <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
                    Cargo
                  </div>
                  <div className="text-[12px] font-bold font-mono-tech text-amber-300 mt-0.5">
                    {cargo}
                  </div>
                </div>
              </div>
            )}
            {military > 0 && (
              <div className="flex items-center gap-1.5">
                <ShieldAlert size={13} className="text-rose-400" />
                <div className="leading-none">
                  <div className="text-[7.5px] tracking-[0.14em] text-slate-500 uppercase">
                    Mil
                  </div>
                  <div className="text-[12px] font-bold font-mono-tech text-rose-300 mt-0.5">
                    {military}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </header>
  );
}
