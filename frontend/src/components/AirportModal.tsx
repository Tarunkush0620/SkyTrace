import { useEffect, useState } from "react";
import {
  CloudSun,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  RefreshCw,
  X,
} from "lucide-react";
import {
  getAirportLive,
  type AirportLiveResponse,
  type AirportNearbyFlight,
} from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";

function riskColors(risk?: string) {
  if (risk === "high") {
    return "bg-rose-500/15 border-rose-500/40 text-rose-300";
  }
  if (risk === "moderate") {
    return "bg-amber-500/15 border-amber-500/40 text-amber-300";
  }
  return "bg-emerald-500/15 border-emerald-500/40 text-emerald-300";
}

export default function AirportModal() {
  const code = useSkytraceStore((s) => s.selectedAirportCode);
  const setSelectedAirportCode = useSkytraceStore((s) => s.setSelectedAirportCode);
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const flyTo = useSkytraceStore((s) => s.flyTo);

  const [data, setData] = useState<AirportLiveResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"arriving" | "departing" | "overflying">("arriving");
  const [showRaw, setShowRaw] = useState(false);

  const load = async (airportCode: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAirportLive(airportCode);
      setData(res);
    } catch {
      setError("Unable to load live airport activity.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!code) {
      setData(null);
      return;
    }
    setShowRaw(false);
    load(code);
  }, [code]);

  if (!code) return null;

  const list: AirportNearbyFlight[] =
    tab === "arriving"
      ? data?.arriving || []
      : tab === "departing"
        ? data?.departing || []
        : data?.overflying || [];

  const selectFlight = (f: AirportNearbyFlight) => {
    setSelectedIcao(f.icao24);
    setSelectedAirportCode(null);
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 pb-[56px] sm:p-4 sm:pb-4 md:pl-16">
      <div className="hud-panel rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 font-mono-tech text-[12px] font-bold">
                {data?.airport.iata || code}
              </span>
              {data?.airport.icao && (
                <span className="text-[11px] font-mono-tech text-slate-400">
                  {data.airport.icao}
                </span>
              )}
              <span className="text-[9.5px] font-mono-tech text-slate-500">
                · 30 NM LIVE
              </span>
            </div>
            <h2 className="text-[16px] font-bold text-white mt-1 truncate">
              {data?.airport.name || `Loading ${code}...`}
            </h2>
            {data?.airport.city && (
              <p className="text-[11px] text-slate-400">
                {data.airport.city}
                {data.airport.country ? `, ${data.airport.country}` : ""}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => load(code)}
              title="Refresh airport board"
              className="p-2 rounded-lg text-slate-400 hover:text-sky-300 hover:bg-slate-800 transition"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
            <button
              onClick={() => setSelectedAirportCode(null)}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto hud-scrollbar space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/12 p-3 text-[11.5px] text-rose-200">
              {error}
            </div>
          )}

          {/* Decoded Plain-English Weather */}
          {data?.weather && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <CloudSun size={15} className="text-sky-400" />
                  <span className="text-[11.5px] font-bold text-white">
                    Live Airport Weather
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${riskColors(
                    data.weather.risk
                  )}`}
                >
                  {data.weather.badge}
                  {data.weather.flt_cat ? ` · ${data.weather.flt_cat}` : ""}
                </span>
              </div>
              <div className="text-[11.5px] text-slate-200">
                {data.weather.summary}
              </div>
              <div className="text-[10.5px] text-slate-400">
                {data.weather.delay_hint}
              </div>
              {data.raw_metar && (
                <div>
                  <button
                    onClick={() => setShowRaw((v) => !v)}
                    className="text-[9.5px] font-mono-tech text-sky-400 hover:text-sky-300"
                  >
                    {showRaw ? "Hide raw METAR" : "Show raw METAR"}
                  </button>
                  {showRaw && (
                    <div className="mt-1.5 rounded-lg bg-[#05090f] border border-slate-800 p-2 text-[10px] font-mono-tech text-slate-300 break-words">
                      {data.raw_metar}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Nearby Traffic Tabs */}
          <div className="flex items-center gap-1.5 bg-[#070c14] p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setTab("arriving")}
              className={`flex-1 py-2 px-2 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1.5 transition ${
                tab === "arriving"
                  ? "bg-sky-500/20 text-sky-200 border border-sky-400/35"
                  : "text-slate-400 hover:text-white border border-transparent"
              }`}
            >
              <PlaneLanding size={13} />
              Arriving ({data?.arriving.length ?? 0})
            </button>
            <button
              onClick={() => setTab("departing")}
              className={`flex-1 py-2 px-2 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1.5 transition ${
                tab === "departing"
                  ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/35"
                  : "text-slate-400 hover:text-white border border-transparent"
              }`}
            >
              <PlaneTakeoff size={13} />
              Departing ({data?.departing.length ?? 0})
            </button>
            <button
              onClick={() => setTab("overflying")}
              className={`flex-1 py-2 px-2 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1.5 transition ${
                tab === "overflying"
                  ? "bg-violet-500/20 text-violet-200 border border-violet-400/35"
                  : "text-slate-400 hover:text-white border border-transparent"
              }`}
            >
              <Plane size={13} />
              Nearby ({data?.overflying.length ?? 0})
            </button>
          </div>

          {/* Flight list */}
          <div className="space-y-1.5">
            {loading && !data ? (
              <div className="text-[11px] font-mono-tech text-slate-400 py-6 text-center">
                Scanning live ADS-B traffic within 30 NM...
              </div>
            ) : list.length === 0 ? (
              <div className="text-[11px] text-slate-500 py-6 text-center">
                No {tab} aircraft currently detected within 30 NM by connected providers.
              </div>
            ) : (
              list.map((f) => (
                <button
                  key={f.icao24}
                  onClick={() => selectFlight(f)}
                  className="w-full text-left rounded-xl border border-slate-800/90 bg-slate-900/40 hover:bg-slate-800/70 hover:border-sky-500/40 px-3.5 py-2.5 flex items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech font-bold text-[12.5px] text-white">
                        {f.callsign}
                      </span>
                      {f.registration && (
                        <span className="text-[10px] font-mono-tech text-slate-400">
                          {f.registration}
                        </span>
                      )}
                      {f.on_ground && (
                        <span className="text-[8.5px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-mono-tech">
                          GND
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {f.operator || f.model || "Live ADS-B traffic"}
                    </div>
                  </div>
                  <div className="text-right font-mono-tech shrink-0">
                    <div className="text-[11px] text-sky-300 font-semibold">
                      {f.on_ground
                        ? "Ground"
                        : f.altitude_ft !== null
                          ? `${f.altitude_ft.toLocaleString()} ft`
                          : "—"}
                    </div>
                    <div className="text-[9.5px] text-slate-500">
                      {f.distance_km} km away
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>

          {data?.airport && (
            <div className="flex items-center justify-between pt-1 text-[9.5px] text-slate-500">
              <span>
                Based on live ADS-B vertical rate & distance · Weather: AviationWeather.gov
              </span>
              <button
                onClick={() => {
                  flyTo([data.airport.lon, data.airport.lat], 9.2);
                  setSelectedAirportCode(null);
                }}
                className="text-sky-400 hover:text-sky-300 font-semibold shrink-0 ml-2"
              >
                Zoom to Airport
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
