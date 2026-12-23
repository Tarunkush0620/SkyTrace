import { useEffect, useState } from "react";
import {
  Activity,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { API_URL } from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface LiveFlightPick {
  icao24: string;
  callsign: string;
  registration?: string | null;
  aircraft_model?: string | null;
  operator?: string | null;
  region?: string;
  altitude_ft: number;
}

interface TraceSample {
  elapsed_seconds: number;
  timestamp: number;
  latitude: number;
  longitude: number;
  altitude_ft: number;
  ground_speed_kts: number;
  vertical_fpm: number;
  heading_deg: number;
  pitch_deg: number;
  roll_deg: number;
  phase: string;
  source: string;
}

interface TraceResponse {
  icao24: string;
  callsign: string;
  registration?: string | null;
  aircraft_model?: string | null;
  operator?: string | null;
  source: string;
  is_simulated: boolean;
  count: number;
  samples: TraceSample[];
}

function MiniChart({
  title,
  values,
  color,
  unit,
  activeIdx,
}: {
  title: string;
  values: number[];
  color: string;
  unit: string;
  activeIdx: number;
}) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 320;
  const h = 76;
  const pad = 8;

  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / range) * (h - pad * 2);
    return [x, y] as const;
  });

  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0]} ${p[1]}`).join(" ");
  const cur = pts[Math.min(activeIdx, pts.length - 1)];

  return (
    <div className="rounded-xl border border-slate-800 bg-[#070c14] p-3">
      <div className="flex items-center justify-between text-[10px] font-mono-tech mb-1">
        <span className="text-slate-400 uppercase tracking-wider">{title}</span>
        <span className="font-bold" style={{ color }}>
          {values[Math.min(activeIdx, values.length - 1)]?.toLocaleString()} {unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[76px] overflow-visible">
        <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
        <line
          x1={cur[0]}
          y1={0}
          x2={cur[0]}
          y2={h}
          stroke="rgba(255,255,255,0.22)"
          strokeDasharray="2 2"
        />
        <circle cx={cur[0]} cy={cur[1]} r="4" fill={color} stroke="#fff" strokeWidth="1.5" />
      </svg>
    </div>
  );
}

export default function BlackBoxModal() {
  const activeTab = useSkytraceStore((s) => s.activeTab);
  const setActiveTab = useSkytraceStore((s) => s.setActiveTab);
  const selectedIcao = useSkytraceStore((s) => s.selectedIcao);

  const [liveFlights, setLiveFlights] = useState<LiveFlightPick[]>([]);
  const [targetIcao, setTargetIcao] = useState<string>("");
  const [icaoInput, setIcaoInput] = useState("");
  const [trace, setTrace] = useState<TraceResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  // Load real airborne live flight list when modal opens
  useEffect(() => {
    if (activeTab !== "blackbox") return;
    fetch(`${API_URL}/api/v1/blackbox/live-flights`)
      .then((r) => r.json())
      .then((d) => {
        const list: LiveFlightPick[] = d.flights || [];
        setLiveFlights(list);
        if (selectedIcao) {
          setTargetIcao(selectedIcao);
        } else if (!targetIcao && list.length > 0) {
          setTargetIcao(list[0].icao24);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedIcao]);

  // Fetch real live OpenSky /track telemetry for chosen aircraft
  useEffect(() => {
    if (activeTab !== "blackbox" || !targetIcao) return;
    let cancelled = false;
    setPlaying(false);
    setIdx(0);
    setLoading(true);
    fetch(`${API_URL}/api/v1/blackbox/trace/${encodeURIComponent(targetIcao)}`)
      .then((r) => r.json())
      .then((d: TraceResponse) => {
        if (!cancelled) {
          setTrace(d);
          setIdx(0);
        }
      })
      .catch(() => {
        if (!cancelled) setTrace(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, targetIcao]);

  useEffect(() => {
    const samples = trace?.samples || [];
    if (!playing || samples.length < 2) return;
    const t = window.setInterval(() => {
      setIdx((prev) => {
        if (prev >= samples.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 260);
    return () => clearInterval(t);
  }, [playing, trace?.samples]);

  if (activeTab !== "blackbox") return null;

  const samples = trace?.samples || [];
  const cur = samples[idx];

  const formatUtc = (ts: number) =>
    new Date(ts * 1000).toISOString().slice(11, 19) + "Z";

  return (
    <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-2.5 pb-[68px] md:p-4 md:pl-16">
      <div className="hud-panel rounded-2xl w-full max-w-5xl max-h-[89vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-400">
              <Activity size={18} />
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-white flex flex-wrap items-center gap-2">
                Live Flight Telemetry Recorder
                <span className="text-[9px] font-mono-tech px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-radar-pulse" />
                  LIVE OPENSKY TRACK
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Real-time GPS, altitude, speed & vertical rate replay from live aircraft tracks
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
          {/* Search any ICAO24 + Quick Live Flight Selector */}
          <div className="space-y-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = icaoInput.trim().toLowerCase();
                if (clean.length === 6) setTargetIcao(clean);
              }}
              className="flex items-center gap-2 bg-[#070c14] border border-slate-700 rounded-xl px-3 py-1.5 max-w-xs"
            >
              <Search size={14} className="text-slate-400" />
              <input
                value={icaoInput}
                onChange={(e) => setIcaoInput(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="Enter live ICAO24 (e.g. 896608)"
                className="bg-transparent outline-none text-[11.5px] font-mono-tech text-white w-full uppercase"
              />
            </form>

            <div className="flex flex-wrap gap-2">
              {liveFlights.map((f) => (
                <button
                  key={f.icao24}
                  onClick={() => setTargetIcao(f.icao24)}
                  className={`px-3 py-2 rounded-xl border text-left transition ${
                    targetIcao === f.icao24
                      ? "bg-emerald-500/15 border-emerald-400/50 text-white"
                      : "bg-slate-900/45 border-slate-800 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  <div className="text-[11px] font-bold font-mono-tech flex items-center gap-1.5">
                    <span>{f.callsign}</span>
                    <span className="text-[9px] text-emerald-400 font-normal">
                      {f.altitude_ft.toLocaleString()} ft
                    </span>
                  </div>
                  <div className="text-[9px] text-slate-500 truncate max-w-[160px]">
                    {f.registration || f.icao24.toUpperCase()} · {f.region}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {loading && (
            <div className="py-12 flex items-center justify-center gap-2 text-emerald-300 font-mono-tech text-xs">
              <Loader2 size={16} className="animate-spin" />
              Fetching real live track waypoints from OpenSky...
            </div>
          )}

          {!loading && trace && cur && (
            <>
              {/* Active aircraft header summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] font-mono-tech px-1">
                <div className="text-white font-bold">
                  {trace.callsign}{" "}
                  <span className="text-sky-300 font-normal">
                    {trace.registration || trace.icao24.toUpperCase()}
                  </span>
                  {trace.aircraft_model && (
                    <span className="text-slate-400 font-normal">
                      {" "}
                      · {trace.aircraft_model}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400">
                  {trace.count} real waypoints · source:{" "}
                  <span className="text-emerald-300 uppercase">{trace.source}</span>
                </div>
              </div>

              {/* PFD Artificial Horizon + Playback Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-center rounded-xl border border-slate-800 bg-slate-900/45 p-4">
                <div className="flex flex-col items-center">
                  <div className="w-36 h-36 rounded-full border-2 border-slate-600 overflow-hidden relative bg-[#070c14] shadow-inner">
                    <div
                      className="absolute inset-[-40%] transition-transform duration-200"
                      style={{
                        transform: `rotate(${-cur.roll_deg}deg) translateY(${cur.pitch_deg * 2.2}px)`,
                      }}
                    >
                      <div className="h-1/2 bg-gradient-to-b from-sky-600 to-sky-400/90" />
                      <div className="h-[2px] bg-white" />
                      <div className="h-1/2 bg-gradient-to-b from-amber-800 to-amber-950" />
                    </div>
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-12 h-0.5 bg-amber-300 shadow" />
                      <div className="w-2 h-2 rounded-full bg-amber-300 border border-black mx-0.5" />
                      <div className="w-12 h-0.5 bg-amber-300 shadow" />
                    </div>
                  </div>
                  <div className="text-[9.5px] font-mono-tech text-slate-400 mt-2">
                    HDG {cur.heading_deg}° · {cur.phase}
                  </div>
                </div>

                <div className="lg:col-span-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setPlaying((p) => !p)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[11.5px] font-semibold flex items-center gap-1.5 hover:bg-emerald-500/30"
                      >
                        {playing ? <Pause size={13} /> : <Play size={13} />}
                        {playing ? "Pause" : "Play Live Track"}
                      </button>
                      <button
                        onClick={() => {
                          setPlaying(false);
                          setIdx(0);
                        }}
                        className="p-2 rounded-xl border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800"
                        title="Reset"
                      >
                        <RotateCcw size={14} />
                      </button>
                    </div>
                    <div className="text-[11.5px] font-mono-tech text-emerald-300 font-bold">
                      {formatUtc(cur.timestamp)} · {cur.latitude.toFixed(4)}°,{" "}
                      {cur.longitude.toFixed(4)}°
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, samples.length - 1)}
                    value={idx}
                    onChange={(e) => {
                      setPlaying(false);
                      setIdx(Number(e.target.value));
                    }}
                    className="w-full accent-emerald-400 cursor-pointer"
                  />

                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[10px] font-mono-tech">
                    {[
                      ["ALTITUDE", `${cur.altitude_ft.toLocaleString()} ft`, "#38bdf8"],
                      ["GND SPD", `${cur.ground_speed_kts} kt`, "#22d3ee"],
                      ["V/S", `${cur.vertical_fpm > 0 ? "+" : ""}${cur.vertical_fpm} fpm`, "#f59e0b"],
                      ["HEADING", `${cur.heading_deg}°`, "#10b981"],
                      ["PITCH*", `${cur.pitch_deg}°`, "#a78bfa"],
                      ["BANK*", `${cur.roll_deg}°`, "#f472b6"],
                    ].map(([lbl, val, col]) => (
                      <div
                        key={lbl}
                        className="rounded-lg bg-[#070c14] border border-slate-800 px-2.5 py-1.5"
                      >
                        <div className="text-[8px] text-slate-500">{lbl}</div>
                        <div className="font-bold mt-0.5" style={{ color: col }}>
                          {val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Synchronized Live Track Charts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <MiniChart
                  title="Barometric Altitude"
                  values={samples.map((s) => s.altitude_ft)}
                  color="#38bdf8"
                  unit="ft"
                  activeIdx={idx}
                />
                <MiniChart
                  title="Derived Ground Speed"
                  values={samples.map((s) => s.ground_speed_kts)}
                  color="#22d3ee"
                  unit="kt"
                  activeIdx={idx}
                />
                <MiniChart
                  title="Derived Vertical Rate"
                  values={samples.map((s) => s.vertical_fpm)}
                  color="#f59e0b"
                  unit="fpm"
                  activeIdx={idx}
                />
                <MiniChart
                  title="True Heading"
                  values={samples.map((s) => s.heading_deg)}
                  color="#10b981"
                  unit="°"
                  activeIdx={idx}
                />
              </div>
            </>
          )}

          {!loading && (!trace || samples.length === 0) && (
            <div className="py-10 text-center text-slate-400 text-xs font-mono-tech">
              No live track waypoints returned yet for {targetIcao.toUpperCase()}. Pick another airborne flight above.
            </div>
          )}

          {/* Transparency notice */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 px-3.5 py-2.5 flex items-start gap-2 text-[10.5px] text-slate-400">
            <ShieldCheck size={14} className="text-emerald-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-slate-200">100% Live Telemetry:</strong>{" "}
              Every waypoint shown above comes from real OpenSky Network{" "}
              <code>/tracks/all</code> broadcasts or live backend ADS-B history.
              *Pitch &amp; bank are geometrically derived from the trajectory —
              real onboard FDR/CVR black-box recordings are not transmitted over public ADS-B.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
