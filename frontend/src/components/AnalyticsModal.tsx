import { useEffect, useState } from "react";
import { BarChart3, Globe2, Gauge, Plane, ShieldCheck, X } from "lucide-react";
import type { AnalyticsResponse } from "../types/aircraft";
import { CATEGORY_META, getDataSourceBadge } from "../lib/format";
import { getAnalytics } from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";

export default function AnalyticsModal() {
  const activeTab = useSkytraceStore((s) => s.activeTab);
  const setActiveTab = useSkytraceStore((s) => s.setActiveTab);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (activeTab !== "analytics") return;
    setLoading(true);
    getAnalytics()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [activeTab]);

  if (activeTab !== "analytics") return null;

  const maxAltBand = data
    ? Math.max(1, ...Object.values(data.altitude_bands))
    : 1;
  const maxSpdBand = data
    ? Math.max(1, ...Object.values(data.speed_bands))
    : 1;
  const badge = data ? getDataSourceBadge(data.data_source) : null;

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-2.5 pb-[68px] md:p-4 md:pl-16">
      <div className="hud-panel rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-400">
              <BarChart3 size={18} />
            </div>
            <div>
              <h2 className="text-[16px] font-bold tracking-wide text-white">
                Global Airspace Analytics
              </h2>
              <p className="text-[11px] text-slate-400">
                Real-time distribution across active telemetry vectors
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {badge && (
              <span
                className="px-2.5 py-1 rounded-full text-[9.5px] font-bold font-mono-tech"
                style={{ background: badge.bg, color: badge.color }}
              >
                {badge.label}
              </span>
            )}
            <button
              onClick={() => setActiveTab("map")}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto hud-scrollbar space-y-6">
          {loading || !data ? (
            <div className="py-16 text-center text-slate-400 font-mono-tech text-sm">
              Loading airspace analytics...
            </div>
          ) : (
            <>
              {/* Top KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  {
                    label: "TOTAL TRACKED",
                    value: data.total.toLocaleString(),
                    sub: `${data.airborne} airborne · ${data.on_ground} ground`,
                    icon: Plane,
                    color: "#38bdf8",
                  },
                  {
                    label: "AVG ALTITUDE",
                    value: `${data.avg_altitude_ft.toLocaleString()} ft`,
                    sub: `Max ${data.max_altitude_ft.toLocaleString()} ft`,
                    icon: Gauge,
                    color: "#a78bfa",
                  },
                  {
                    label: "AVG SPEED",
                    value: `${data.avg_speed_kt.toLocaleString()} kt`,
                    sub: `${data.countries_count} origin countries`,
                    icon: Globe2,
                    color: "#10b981",
                  },
                  {
                    label: "IDENTIFIED",
                    value: `${((data.confidence.verified || 0) + (data.confidence.category_reported || 0)).toLocaleString()}`,
                    sub: `${data.confidence.verified || 0} verified · ${data.confidence.category_reported || 0} ADS-B cat`,
                    icon: ShieldCheck,
                    color: "#f59e0b",
                  },
                ].map((kpi) => {
                  const Icon = kpi.icon;
                  return (
                    <div
                      key={kpi.label}
                      className="rounded-xl border border-slate-800 bg-slate-900/55 p-4"
                    >
                      <div className="flex items-center justify-between text-slate-500 text-[9.5px] tracking-widest font-semibold">
                        <span>{kpi.label}</span>
                        <Icon size={14} style={{ color: kpi.color }} />
                      </div>
                      <div className="text-[22px] font-bold font-mono-tech text-white mt-2">
                        {kpi.value}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">
                        {kpi.sub}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Charts grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Altitude Distribution */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-4">
                  <h3 className="text-[12px] font-semibold tracking-wider text-slate-200 uppercase mb-4">
                    Altitude Distribution
                  </h3>
                  <div className="space-y-3">
                    {Object.entries(data.altitude_bands).map(([label, val]) => (
                      <div key={label} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-mono-tech">
                          <span className="text-slate-400">{label}</span>
                          <span className="text-sky-300 font-semibold">{val}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300"
                            style={{ width: `${(val / maxAltBand) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Speed Distribution */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-4">
                  <h3 className="text-[12px] font-semibold tracking-wider text-slate-200 uppercase mb-4">
                    Ground Speed Distribution
                  </h3>
                  <div className="space-y-3">
                    {Object.entries(data.speed_bands).map(([label, val]) => (
                      <div key={label} className="space-y-1">
                        <div className="flex justify-between text-[11px] font-mono-tech">
                          <span className="text-slate-400">{label}</span>
                          <span className="text-violet-300 font-semibold">{val}</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400"
                            style={{ width: `${(val / maxSpdBand) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Classification Breakdown */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-4">
                  <h3 className="text-[12px] font-semibold tracking-wider text-slate-200 uppercase mb-4">
                    Aircraft Type Breakdown (ADS-B + Verified)
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5 max-h-56 overflow-y-auto hud-scrollbar pr-1">
                    {Object.entries(data.categories)
                      .sort((a, b) => b[1] - a[1])
                      .map(([key, val]) => {
                        const meta =
                          CATEGORY_META[key as keyof typeof CATEGORY_META] ||
                          CATEGORY_META.unknown;
                        const pct = data.total ? Math.round((val / data.total) * 100) : 0;
                        return (
                          <div
                            key={key}
                            className="rounded-lg border border-slate-800 bg-[#070c14] p-2.5 flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: meta.color }}
                              />
                              <span className="text-[11px] text-slate-300 truncate">
                                {meta.label}
                              </span>
                            </div>
                            <div className="text-right font-mono-tech shrink-0">
                              <div className="text-[12px] font-bold text-white">
                                {val.toLocaleString()}
                              </div>
                              <div className="text-[9px] text-slate-500">
                                {pct}%
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Top Countries */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-4">
                  <h3 className="text-[12px] font-semibold tracking-wider text-slate-200 uppercase mb-4">
                    Top Origin Countries
                  </h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto hud-scrollbar pr-1">
                    {data.top_countries.map((item, idx) => (
                      <div
                        key={item.country}
                        className="flex items-center justify-between text-[11.5px] py-1 border-b border-slate-800/60 last:border-b-0"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-5 text-[10px] font-mono-tech text-slate-500">
                            #{idx + 1}
                          </span>
                          <span className="text-slate-200">{item.country}</span>
                        </div>
                        <span className="font-mono-tech text-sky-300 font-semibold">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
