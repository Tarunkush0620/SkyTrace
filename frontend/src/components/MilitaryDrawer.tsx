import { useEffect, useState } from "react";
import { ShieldAlert, X } from "lucide-react";
import type {
  MilitaryAircraft,
  MilitaryProviderHealth,
} from "../types/military";
import { getMilitaryProviders } from "../services/military";
import { formatAltitude } from "../lib/format";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface Props {
  aircraft: MilitaryAircraft[];
  connected: boolean;
}

export default function MilitaryDrawer({ aircraft, connected }: Props) {
  const setMilitaryMode = useSkytraceStore((s) => s.setMilitaryMode);
  const selectedIcao = useSkytraceStore((s) => s.selectedIcao);
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const flyTo = useSkytraceStore((s) => s.flyTo);
  const units = useSkytraceStore((s) => s.units);

  const [health, setHealth] = useState<MilitaryProviderHealth | null>(null);

  useEffect(() => {
    const load = () => {
      getMilitaryProviders().then(setHealth).catch(() => {});
    };
    load();
    const timer = window.setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);

  const airborne = aircraft.filter((a) => !a.on_ground).length;
  const multiSource = aircraft.filter((a) => a.sources.length > 1).length;
  const altSamples = aircraft.filter((a) => a.altitude !== null && !a.on_ground);
  const avgAltFt = altSamples.length
    ? Math.round(
        (altSamples.reduce((s, a) => s + (a.altitude ?? 0), 0) /
          altSamples.length) *
          3.28084
      )
    : 0;

  return (
    <aside className="fixed left-2 right-2 bottom-[64px] max-h-[64vh] md:max-h-none md:left-auto md:right-3 md:top-[66px] md:bottom-8 z-[25] md:z-20 md:w-[320px] hud-panel rounded-2xl flex flex-col overflow-hidden border-rose-500/30">
      {/* Header */}
      <div className="px-4 py-3 border-b border-rose-500/20 bg-rose-950/20 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-rose-500/18 border border-rose-400/40 flex items-center justify-center text-rose-400">
            <ShieldAlert size={15} />
          </div>
          <div>
            <h3 className="text-[13px] font-bold tracking-wide text-white leading-none">
              Military Intelligence
            </h3>
            <span className="text-[8.5px] font-mono-tech text-rose-300/80 uppercase tracking-widest">
              {connected ? "Live Dedicated Feed" : "Connecting..."}
            </span>
          </div>
        </div>
        <button
          onClick={() => setMilitaryMode(false)}
          title="Return to Global Map"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition"
        >
          <X size={14} />
        </button>
      </div>

      {/* Overview KPIs */}
      <div className="px-3.5 py-3 border-b border-slate-800/70 grid grid-cols-2 gap-2 shrink-0">
        <div className="rounded-xl bg-rose-500/8 border border-rose-500/20 p-2.5">
          <div className="text-[8px] font-mono-tech tracking-widest text-rose-300/70 uppercase">
            Reported Mil
          </div>
          <div className="text-[20px] font-bold font-mono-tech text-white mt-0.5 leading-none">
            {aircraft.length}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">
            {airborne} airborne
          </div>
        </div>
        <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-2.5">
          <div className="text-[8px] font-mono-tech tracking-widest text-slate-500 uppercase">
            Multi-Source
          </div>
          <div className="text-[20px] font-bold font-mono-tech text-sky-300 mt-0.5 leading-none">
            {multiSource}
          </div>
          <div className="text-[9px] text-slate-400 mt-1">
            Avg FL{Math.round(avgAltFt / 100)}
          </div>
        </div>
      </div>

      {/* Provider Health */}
      <div className="px-3.5 py-2.5 border-b border-slate-800/70 shrink-0">
        <div className="text-[8px] tracking-[0.16em] text-slate-500 font-semibold uppercase mb-1.5">
          Dedicated Provider Status
        </div>
        <div className="space-y-1">
          {Object.entries(health?.providers || {}).map(([name, info]) => {
            const online = info.status === "online";
            return (
              <div
                key={name}
                className="flex items-center justify-between text-[10.5px] font-mono-tech py-1 px-2 rounded-lg bg-[#070c14] border border-slate-800/80"
              >
                <span className="flex items-center gap-2 text-slate-200 uppercase">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor: online ? "#22c55e" : "#ef4444",
                    }}
                  />
                  {name}
                </span>
                <span className={online ? "text-rose-300 font-semibold" : "text-slate-500"}>
                  {online ? `${info.records ?? 0} rec` : "Offline"}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Live Military Feed List */}
      <div className="flex-1 overflow-y-auto hud-scrollbar px-3 py-2 space-y-1">
        <div className="px-1 mb-1 text-[8px] tracking-[0.16em] text-slate-500 font-semibold uppercase">
          Provider-Labelled Feed (Freshest First)
        </div>
        {aircraft.map((ac) => {
          const active = ac.icao24 === selectedIcao;
          return (
            <button
              key={ac.icao24}
              onClick={() => {
                setSelectedIcao(ac.icao24);
                flyTo([ac.longitude, ac.latitude], 5.6);
              }}
              className={`w-full px-2.5 py-2 rounded-xl border text-left transition ${
                active
                  ? "bg-rose-500/18 border-rose-400/50"
                  : "bg-slate-900/45 border-transparent hover:bg-slate-800/65 hover:border-rose-500/30"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                  <span className="text-[11.5px] font-bold font-mono-tech text-white truncate">
                    {ac.callsign || ac.registration || ac.icao24.toUpperCase()}
                  </span>
                </div>
                <span className="text-[10px] font-mono-tech text-rose-300 shrink-0">
                  {formatAltitude(ac.altitude, units)}
                </span>
              </div>
              <div className="text-[9.5px] text-slate-400 truncate mt-0.5 pl-4">
                {ac.aircraft_model || ac.typecode || "Military aircraft"}
                {ac.registration ? ` · ${ac.registration}` : ""}
              </div>
              <div className="flex items-center justify-between gap-2 mt-1 pl-4 text-[8.5px] font-mono-tech">
                <div className="flex items-center gap-1 flex-wrap">
                  {ac.sources.map((src) => (
                    <span
                      key={src}
                      className="px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-300/90 border border-rose-500/20 uppercase"
                    >
                      {src}
                    </span>
                  ))}
                </div>
                <span className="text-slate-500 shrink-0">
                  {ac.position_age_seconds.toFixed(0)}s ago
                </span>
              </div>
            </button>
          );
        })}
        {aircraft.length === 0 && (
          <div className="py-10 text-center text-[11px] text-slate-500 font-mono-tech">
            Waiting for military feed...
          </div>
        )}
      </div>

      {/* Required ODbL 1.0 & ADSB.fi Attribution */}
      <div className="px-3.5 py-2 border-t border-slate-800/80 bg-[#060a10]/95 text-[8.5px] leading-relaxed text-slate-500 shrink-0">
        Data provided by{" "}
        <a
          href="https://www.adsb.lol/docs/open-data/api"
          target="_blank"
          rel="noreferrer"
          className="text-slate-400 underline hover:text-sky-300"
        >
          ADSB.lol
        </a>{" "}
        (ODbL 1.0) &{" "}
        <a
          href="https://github.com/adsbfi/opendata"
          target="_blank"
          rel="noreferrer"
          className="text-slate-400 underline hover:text-sky-300"
        >
          ADSB.fi
        </a>{" "}
        (non-commercial). Provider-labelled only.
      </div>
    </aside>
  );
}
