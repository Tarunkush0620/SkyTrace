import { useEffect, useState } from "react";
import { AlertTriangle, CloudSun, Search, Wind, X } from "lucide-react";
import { API_URL, type DecodedWeather } from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface MetarItem {
  icaoId?: string;
  rawOb?: string;
  temp?: number;
  dewp?: number;
  wdir?: number | string;
  wspd?: number;
  visib?: number | string;
  altim?: number;
  fltCat?: string;
  name?: string;
  reportTime?: string;
}

interface TafItem {
  icaoId?: string;
  rawTAF?: string;
  issueTime?: string;
}

interface SigmetItem {
  icaoId?: string;
  firName?: string;
  hazard?: string;
  qualifier?: string;
  rawSigmet?: string;
  validTimeFrom?: number;
  validTimeTo?: number;
}

const HUBS = [
  { code: "VIDP", name: "Delhi" },
  { code: "VABB", name: "Mumbai" },
  { code: "VOBL", name: "Bengaluru" },
  { code: "VOMM", name: "Chennai" },
  { code: "OMDB", name: "Dubai" },
  { code: "EGLL", name: "London" },
  { code: "KJFK", name: "New York" },
];

export default function WeatherModal() {
  const activeTab = useSkytraceStore((s) => s.activeTab);
  const setActiveTab = useSkytraceStore((s) => s.setActiveTab);

  const [icao, setIcao] = useState("VIDP");
  const [query, setQuery] = useState("VIDP");
  const [metar, setMetar] = useState<MetarItem | null>(null);
  const [decoded, setDecoded] = useState<DecodedWeather | null>(null);
  const [taf, setTaf] = useState<TafItem | null>(null);
  const [sigmets, setSigmets] = useState<SigmetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAirport = async (code: string) => {
    const clean = code.trim().toUpperCase();
    if (clean.length !== 4) return;
    setIcao(clean);
    setQuery(clean);
    setLoading(true);
    setError(null);
    try {
      const [mRes, tRes] = await Promise.all([
        fetch(`${API_URL}/api/v1/weather/metar/${clean}`),
        fetch(`${API_URL}/api/v1/weather/taf/${clean}`),
      ]);
      if (!mRes.ok) throw new Error("Weather API error");
      const mData = await mRes.json();
      const tData = tRes.ok ? await tRes.json() : { forecasts: [] };
      setMetar(mData.observations?.[0] ?? null);
      setDecoded(mData.decoded ?? null);
      setTaf(tData.forecasts?.[0] ?? null);
    } catch {
      setError("Could not reach AviationWeather.gov right now.");
      setMetar(null);
      setDecoded(null);
      setTaf(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab !== "weather") return;
    loadAirport(icao);
    fetch(`${API_URL}/api/v1/weather/sigmets`)
      .then((r) => r.json())
      .then((d) => setSigmets((d.sigmets || []).slice(0, 12)))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  if (activeTab !== "weather") return null;

  const fltCatColor = (cat?: string) => {
    switch (cat) {
      case "VFR":
        return "#22c55e";
      case "MVFR":
        return "#38bdf8";
      case "IFR":
        return "#f43f5e";
      case "LIFR":
        return "#e879f9";
      default:
        return "#94a3b8";
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-2.5 pb-[68px] md:p-4 md:pl-16">
      <div className="hud-panel rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-400">
              <CloudSun size={18} />
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-white">
                Weather & Safety Centre
              </h2>
              <p className="text-[11px] text-slate-400">
                Live METAR, TAF & SIGMET advisories from AviationWeather.gov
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
          {/* Search + Hub quick pills */}
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadAirport(query);
              }}
              className="flex items-center gap-2 bg-[#070c14] border border-slate-700 rounded-xl px-3 py-1.5 w-44"
            >
              <Search size={14} className="text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value.toUpperCase().slice(0, 4))}
                placeholder="ICAO (e.g. VIDP)"
                className="bg-transparent outline-none text-[12px] font-mono-tech text-white w-full uppercase"
              />
            </form>
            {HUBS.map((h) => (
              <button
                key={h.code}
                onClick={() => loadAirport(h.code)}
                className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-mono-tech border transition ${
                  icao === h.code
                    ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                    : "bg-slate-900/50 border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                {h.code} · {h.name}
              </button>
            ))}
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-300 p-3 text-[11.5px] font-mono-tech">
              {error}
            </div>
          )}

          {/* METAR Card */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wind size={15} className="text-sky-400" />
                <span className="text-[12.5px] font-bold text-white">
                  {icao} Current METAR {metar?.name ? `— ${metar.name}` : ""}
                </span>
              </div>
              {metar?.fltCat && (
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono-tech"
                  style={{
                    background: `${fltCatColor(metar.fltCat)}22`,
                    color: fltCatColor(metar.fltCat),
                    border: `1px solid ${fltCatColor(metar.fltCat)}55`,
                  }}
                >
                  {metar.fltCat}
                </span>
              )}
            </div>

            {loading ? (
              <div className="text-[11px] font-mono-tech text-slate-400">
                Fetching official METAR & TAF...
              </div>
            ) : metar ? (
              <>
                {decoded && (
                  <div
                    className={`rounded-xl border p-3 space-y-1 ${
                      decoded.risk === "high"
                        ? "bg-rose-500/12 border-rose-500/35 text-rose-100"
                        : decoded.risk === "moderate"
                          ? "bg-amber-500/12 border-amber-500/35 text-amber-100"
                          : "bg-emerald-500/10 border-emerald-500/30 text-emerald-100"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px] font-bold">
                      <span>{decoded.badge}</span>
                      <span className="text-[9.5px] font-mono-tech uppercase opacity-85">
                        {decoded.risk} delay risk
                      </span>
                    </div>
                    <div className="text-[11px] opacity-90">{decoded.summary}</div>
                    <div className="text-[10.5px] opacity-75">{decoded.delay_hint}</div>
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px] font-mono-tech">
                  <div className="bg-[#070c14] rounded-lg p-2.5 border border-slate-800/80">
                    <div className="text-[9px] text-slate-500">TEMP / DEWPT</div>
                    <div className="text-white font-semibold mt-0.5">
                      {metar.temp ?? "—"}°C / {metar.dewp ?? "—"}°C
                    </div>
                  </div>
                  <div className="bg-[#070c14] rounded-lg p-2.5 border border-slate-800/80">
                    <div className="text-[9px] text-slate-500">WIND</div>
                    <div className="text-sky-300 font-semibold mt-0.5">
                      {metar.wdir ?? "—"}° @ {metar.wspd ?? "—"} kt
                    </div>
                  </div>
                  <div className="bg-[#070c14] rounded-lg p-2.5 border border-slate-800/80">
                    <div className="text-[9px] text-slate-500">VISIBILITY</div>
                    <div className="text-emerald-300 font-semibold mt-0.5">
                      {metar.visib ?? "—"} SM
                    </div>
                  </div>
                  <div className="bg-[#070c14] rounded-lg p-2.5 border border-slate-800/80">
                    <div className="text-[9px] text-slate-500">ALTIMETER</div>
                    <div className="text-violet-300 font-semibold mt-0.5">
                      {metar.altim ?? "—"} hPa
                    </div>
                  </div>
                </div>
                <div className="rounded-lg bg-[#05090f] border border-slate-800 p-2.5 text-[11px] font-mono-tech text-slate-300 break-words">
                  {metar.rawOb}
                </div>
              </>
            ) : (
              <div className="text-[11px] text-slate-500">
                No METAR returned for {icao}.
              </div>
            )}
          </div>

          {/* TAF Forecast */}
          {taf?.rawTAF && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-4 space-y-2">
              <div className="text-[11.5px] font-bold text-slate-200 uppercase tracking-wider">
                Terminal Aerodrome Forecast (TAF)
              </div>
              <div className="rounded-lg bg-[#05090f] border border-slate-800 p-3 text-[11px] font-mono-tech text-sky-200/90 whitespace-pre-wrap leading-relaxed">
                {taf.rawTAF}
              </div>
            </div>
          )}

          {/* Global SIGMET Advisories */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[12px] font-bold text-white">
                <AlertTriangle size={14} className="text-amber-400" />
                Active Worldwide SIGMET Advisories
              </div>
              <span className="text-[10px] font-mono-tech text-slate-400">
                Showing {sigmets.length} · Issuer: Official FIRs
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {sigmets.map((s, idx) => (
                <div
                  key={`${s.icaoId}-${idx}`}
                  className="rounded-lg bg-[#070c14] border border-slate-800 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-[10.5px] font-mono-tech">
                    <span className="text-amber-300 font-bold">
                      {s.hazard || "ADVISORY"} {s.qualifier ? `· ${s.qualifier}` : ""}
                    </span>
                    <span className="text-slate-400">{s.icaoId}</span>
                  </div>
                  <div className="text-[9.5px] text-slate-500 truncate">
                    {s.firName || "Flight Information Region"}
                  </div>
                  <div className="text-[9.5px] font-mono-tech text-slate-300 line-clamp-2">
                    {s.rawSigmet}
                  </div>
                </div>
              ))}
              {sigmets.length === 0 && (
                <div className="text-[11px] text-slate-500 col-span-2">
                  Loading global SIGMET advisories...
                </div>
              )}
            </div>
            <p className="text-[9.5px] text-slate-500 pt-1">
              Source: AviationWeather.gov Data API. An advisory near a route does not imply a specific flight is affected or in danger.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
