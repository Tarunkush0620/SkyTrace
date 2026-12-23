import { useEffect, useState } from "react";
import { Database, Radio, ShieldAlert, Sliders, X } from "lucide-react";
import type { DataMode, HealthResponse, MapStyleId } from "../types/aircraft";
import { MAP_STYLES, getDataSourceBadge } from "../lib/format";
import { getHealth, updateDataMode } from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";
import ProviderStatus from "./ProviderStatus";

export default function SettingsModal() {
  const activeTab = useSkytraceStore((s) => s.activeTab);
  const setActiveTab = useSkytraceStore((s) => s.setActiveTab);
  const units = useSkytraceStore((s) => s.units);
  const setUnits = useSkytraceStore((s) => s.setUnits);
  const mapStyle = useSkytraceStore((s) => s.mapStyle);
  const setMapStyle = useSkytraceStore((s) => s.setMapStyle);
  const dataMode = useSkytraceStore((s) => s.dataMode);
  const dataSource = useSkytraceStore((s) => s.dataSource);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    if (activeTab !== "settings") return;
    getHealth().then(setHealth).catch(console.error);
  }, [activeTab, dataSource]);

  if (activeTab !== "settings") return null;

  const badge = getDataSourceBadge(health?.data_source || dataSource);

  const handleModeChange = async (mode: DataMode) => {
    setSwitching(true);
    try {
      await updateDataMode(mode);
      const fresh = await getHealth();
      setHealth(fresh);
    } catch (err) {
      console.error(err);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-2.5 pb-[68px] md:p-4 md:pl-16">
      <div className="hud-panel rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-400">
              <Sliders size={18} />
            </div>
            <div>
              <h2 className="text-[16px] font-bold tracking-wide text-white">
                System & Data Source Settings
              </h2>
              <p className="text-[11px] text-slate-400">
                Configure telemetry mode, units, map tiles, and credentials
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab("map")}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X size={17} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto hud-scrollbar space-y-5">
          {/* Live Telemetry Health */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
                <Radio size={14} className="text-sky-400" /> Backend Status
              </div>
              <span
                className="px-2.5 py-0.5 rounded-full text-[9.5px] font-bold font-mono-tech"
                style={{ background: badge.bg, color: badge.color }}
              >
                {badge.label}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-[11px] font-mono-tech">
              <div className="bg-[#070c14] rounded-lg p-2.5 border border-slate-800/80">
                <div className="text-[9px] text-slate-500">OPENSKY OAUTH2</div>
                <div
                  className={
                    health?.opensky_oauth_configured
                      ? "text-emerald-400 font-semibold mt-0.5"
                      : "text-amber-400 font-semibold mt-0.5"
                  }
                >
                  {health?.opensky_oauth_configured ? "CONFIGURED" : "NOT SET"}
                </div>
              </div>
              <div className="bg-[#070c14] rounded-lg p-2.5 border border-slate-800/80">
                <div className="text-[9px] text-slate-500">SUPABASE DB</div>
                <div
                  className={
                    health?.supabase_configured
                      ? "text-emerald-400 font-semibold mt-0.5"
                      : "text-slate-400 font-semibold mt-0.5"
                  }
                >
                  {health?.supabase_configured ? "CONNECTED" : "OPTIONAL / LOCAL"}
                </div>
              </div>
              <div className="bg-[#070c14] rounded-lg p-2.5 border border-slate-800/80">
                <div className="text-[9px] text-slate-500">ACTIVE AIRCRAFT</div>
                <div className="text-sky-300 font-semibold mt-0.5">
                  {health?.aircraft_count ?? 0}
                </div>
              </div>
              <div className="bg-[#070c14] rounded-lg p-2.5 border border-slate-800/80">
                <div className="text-[9px] text-slate-500">WS CLIENTS</div>
                <div className="text-slate-200 font-semibold mt-0.5">
                  {health?.connected_ws_clients ?? 0}
                </div>
              </div>
            </div>

            {health?.last_error && (
              <div className="text-[10.5px] font-mono-tech text-amber-300/90 bg-amber-500/10 border border-amber-500/25 rounded-lg p-2.5">
                Last OpenSky note: {health.last_error}
              </div>
            )}
          </div>

          {/* Multi-Provider Live Aggregation Status */}
          <ProviderStatus />

          {/* Data Mode Switcher */}
          <div>
            <label className="text-[10px] tracking-widest uppercase text-slate-400 font-semibold block mb-2">
              Telemetry Feed Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "auto", title: "Auto", desc: "OpenSky + fallback" },
                  { id: "opensky", title: "OpenSky Only", desc: "Live REST feed" },
                  { id: "simulation", title: "Simulation", desc: "Smooth radar demo" },
                ] as { id: DataMode; title: string; desc: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  disabled={switching}
                  onClick={() => handleModeChange(m.id)}
                  className={`p-3 rounded-xl border text-left transition ${
                    (health?.mode || dataMode) === m.id
                      ? "bg-sky-500/18 border-sky-400/50 text-white"
                      : "bg-slate-900/50 border-slate-800 text-slate-400 hover:text-white"
                  }`}
                >
                  <div className="text-[12px] font-semibold">{m.title}</div>
                  <div className="text-[9.5px] text-slate-500 mt-0.5">
                    {m.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Units & Map Style */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] tracking-widest uppercase text-slate-400 font-semibold block mb-2">
                Display Units
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setUnits("aviation")}
                  className={`py-2 px-3 rounded-xl border text-[11.5px] font-medium transition ${
                    units === "aviation"
                      ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                      : "bg-slate-900/50 border-slate-800 text-slate-400"
                  }`}
                >
                  Aviation (ft / kt)
                </button>
                <button
                  onClick={() => setUnits("metric")}
                  className={`py-2 px-3 rounded-xl border text-[11.5px] font-medium transition ${
                    units === "metric"
                      ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                      : "bg-slate-900/50 border-slate-800 text-slate-400"
                  }`}
                >
                  Metric (m / km/h)
                </button>
              </div>
            </div>

            <div>
              <label className="text-[10px] tracking-widest uppercase text-slate-400 font-semibold block mb-2">
                Map Style
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(MAP_STYLES) as MapStyleId[]).map((id) => (
                  <button
                    key={id}
                    onClick={() => setMapStyle(id)}
                    className={`py-1.5 px-2.5 rounded-lg border text-[10.5px] font-medium transition ${
                      mapStyle === id
                        ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                        : "bg-slate-900/50 border-slate-800 text-slate-400"
                    }`}
                  >
                    {MAP_STYLES[id].label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* OpenSky OAuth2 Setup Notice */}
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-4 flex gap-3">
            <ShieldAlert size={18} className="text-amber-400 shrink-0 mt-0.5" />
            <div className="text-[11px] leading-relaxed text-slate-300 space-y-1.5">
              <div className="font-semibold text-amber-300">
                OpenSky OAuth2 Authentication Required
              </div>
              <p>
                OpenSky Network no longer supports username/password Basic auth.
                Log into your OpenSky account → <strong>API Client</strong> to
                create an OAuth2 client, then set{" "}
                <code className="text-sky-300 bg-slate-900 px-1.5 py-0.5 rounded">
                  OPENSKY_CLIENT_ID
                </code>{" "}
                and{" "}
                <code className="text-sky-300 bg-slate-900 px-1.5 py-0.5 rounded">
                  OPENSKY_CLIENT_SECRET
                </code>{" "}
                in <code className="text-slate-200">backend/.env</code>.
              </p>
              <p className="text-slate-400 text-[10px]">
                Coverage note: Military and private aircraft may be blocked or
                not transmitting public ADS-B. Missing metadata is explicitly
                marked as UNVERIFIED rather than guessed.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-3.5 flex items-start gap-2.5 text-[10.5px] text-slate-400">
            <Database size={14} className="text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div>
                <strong className="text-slate-200">Local Intelligence DB:</strong>{" "}
                {health?.metadata_db?.loaded ? (
                  <span className="text-emerald-400 font-mono-tech">
                    {health.metadata_db.aircraft_count.toLocaleString()} aircraft ·{" "}
                    {health.metadata_db.icao_types_count.toLocaleString()} ICAO types ·{" "}
                    {health.metadata_db.airports_count.toLocaleString()} airports
                  </span>
                ) : (
                  <span className="text-amber-400">Not loaded</span>
                )}
              </div>
              <div>
                Supabase schema ready at{" "}
                <code className="text-slate-200">backend/supabase_schema.sql</code>{" "}
                when you want cloud persistence.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
