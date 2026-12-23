import { useEffect, useState } from "react";
import { Layers, Radio } from "lucide-react";
import { API_URL } from "../services/aircraft";

interface ProviderInfo {
  status: string;
  aircraft?: number;
  interval_seconds?: number;
  last_success?: number;
  last_error?: string | null;
}

interface ProvidersResponse {
  providers: Record<string, ProviderInfo>;
  raw_total: number;
  unique_merged: number;
  duplicates_removed: number;
  multi_source_confirmed: number;
  region?: { lat: number; lon: number; radius_nm: number };
}

const PROVIDER_LABELS: Record<string, { label: string; scope: string; color: string }> = {
  opensky: { label: "OpenSky Network", scope: "Global", color: "#38bdf8" },
  adsblol_military: { label: "ADSB.lol Military", scope: "Global Mil", color: "#f43f5e" },
  adsblol_region: { label: "ADSB.lol Regional", scope: "250 NM", color: "#f59e0b" },
  adsbfi_region: { label: "ADSB.fi Regional", scope: "250 NM", color: "#10b981" },
  simulation: { label: "Simulation Feed", scope: "Demo", color: "#a78bfa" },
};

export default function ProviderStatus() {
  const [data, setData] = useState<ProvidersResponse | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`${API_URL}/api/providers`);
        if (res.ok) setData(await res.json());
      } catch {
        // Keep previous state
      }
    };
    load();
    const timer = window.setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);

  if (!data) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-3.5 text-[11px] font-mono-tech text-slate-400">
        Loading provider status...
      </div>
    );
  }

  const entries = Object.entries(data.providers || {});

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
          <Layers size={14} className="text-sky-400" />
          Multi-Provider Aggregator
        </div>
        <span className="text-[10px] font-mono-tech text-emerald-400 font-semibold">
          {data.unique_merged.toLocaleString()} unique
        </span>
      </div>

      {/* Deduplication KPI row */}
      <div className="grid grid-cols-3 gap-2 text-[10px] font-mono-tech">
        <div className="rounded-lg bg-[#070c14] border border-slate-800/80 px-2.5 py-2">
          <div className="text-[8.5px] text-slate-500">RAW TOTAL</div>
          <div className="text-slate-100 font-bold mt-0.5">
            {data.raw_total.toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg bg-[#070c14] border border-slate-800/80 px-2.5 py-2">
          <div className="text-[8.5px] text-slate-500">DEDUPLICATED</div>
          <div className="text-amber-300 font-bold mt-0.5">
            -{data.duplicates_removed.toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg bg-[#070c14] border border-slate-800/80 px-2.5 py-2">
          <div className="text-[8.5px] text-slate-500">MULTI-SOURCE</div>
          <div className="text-sky-300 font-bold mt-0.5">
            {data.multi_source_confirmed.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Individual providers */}
      <div className="divide-y divide-slate-800/70">
        {entries.map(([key, info]) => {
          const meta = PROVIDER_LABELS[key] || {
            label: key.replaceAll("_", " "),
            scope: "Feed",
            color: "#94a3b8",
          };
          const online = info.status === "online";
          return (
            <div
              key={key}
              className="py-2 flex items-center justify-between gap-2 text-[11px]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: online ? "#22c55e" : "#ef4444",
                  }}
                />
                <div className="min-w-0">
                  <div className="text-slate-200 font-medium truncate">
                    {meta.label}
                  </div>
                  <div className="text-[9px] font-mono-tech text-slate-500 flex items-center gap-1.5">
                    <span>{meta.scope}</span>
                    {info.interval_seconds && (
                      <span>· every {info.interval_seconds}s</span>
                    )}
                    {info.last_error && (
                      <span className="text-rose-400 truncate max-w-[140px]">
                        · {info.last_error}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="text-right font-mono-tech shrink-0">
                <span
                  className="font-bold"
                  style={{ color: online ? meta.color : "#f87171" }}
                >
                  {online ? `${(info.aircraft ?? 0).toLocaleString()}` : "Offline"}
                </span>
              </div>
            </div>
          );
        })}
        {entries.length === 0 && (
          <div className="py-3 text-[10.5px] font-mono-tech text-slate-500 flex items-center gap-2">
            <Radio size={12} className="animate-pulse text-sky-400" />
            Polling upstream providers...
          </div>
        )}
      </div>
    </section>
  );
}
