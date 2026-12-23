import { useEffect, useState } from "react";
import { ExternalLink, FileSearch, ShieldCheck, X } from "lucide-react";
import { API_URL } from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface InvestigationRef {
  id: string;
  title: string;
  authority: string;
  region: string;
  status: string;
  occurrence_type: string;
  summary: string;
  source_url: string;
}

interface OfficialSource {
  id: string;
  name: string;
  full_name: string;
  country: string;
  url: string;
  scope: string;
  status: string;
}

interface SafetyRec {
  id: string;
  number: string;
  issuing_authority: string;
  description: string;
  response_status: string;
  source_url: string;
}

export default function SafetyModal() {
  const activeTab = useSkytraceStore((s) => s.activeTab);
  const setActiveTab = useSkytraceStore((s) => s.setActiveTab);

  const [refs, setRefs] = useState<InvestigationRef[]>([]);
  const [sources, setSources] = useState<OfficialSource[]>([]);
  const [recs, setRecs] = useState<SafetyRec[]>([]);
  const [filter, setFilter] = useState("ALL");

  useEffect(() => {
    if (activeTab !== "safety") return;
    fetch(`${API_URL}/api/v1/investigations`)
      .then((r) => r.json())
      .then((d) => {
        setRefs(d.references || []);
        setSources(d.sources || []);
        setRecs(d.recommendations || []);
      })
      .catch(() => {});
  }, [activeTab]);

  if (activeTab !== "safety") return null;

  const shown =
    filter === "ALL" ? refs : refs.filter((r) => r.status === filter);

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-2.5 pb-[68px] md:p-4 md:pl-16">
      <div className="hud-panel rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-400">
              <FileSearch size={18} />
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-white">
                Aviation Safety & Investigation Intelligence
              </h2>
              <p className="text-[11px] text-slate-400">
                Official public investigation authorities & safety recommendations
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
          {/* Status filter */}
          <div className="flex flex-wrap items-center gap-2">
            {["ALL", "FINAL REPORT", "PRELIMINARY", "ONGOING"].map((st) => (
              <button
                key={st}
                onClick={() => setFilter(st)}
                className={`px-3 py-1 rounded-full text-[10px] font-mono-tech font-semibold border transition ${
                  filter === st
                    ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                    : "bg-slate-900/50 border-slate-800 text-slate-400 hover:text-white"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Investigation Archives */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {shown.map((item) => (
              <a
                key={item.id}
                href={item.source_url}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-slate-800 bg-slate-900/45 p-4 hover:border-emerald-400/45 transition group flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[9px] font-mono-tech px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-300 border border-emerald-500/25">
                      {item.status}
                    </span>
                    <span className="text-[9.5px] font-mono-tech text-slate-500">
                      {item.authority} · {item.region}
                    </span>
                  </div>
                  <h3 className="text-[13px] font-bold text-white group-hover:text-emerald-300 transition flex items-center gap-1.5">
                    {item.title}
                    <ExternalLink size={12} className="shrink-0 opacity-60" />
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {item.summary}
                  </p>
                </div>
                <div className="text-[9.5px] font-mono-tech text-slate-500">
                  {item.occurrence_type}
                </div>
              </a>
            ))}
          </div>

          {/* Safety Recommendation Tracker */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/45 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[12px] font-bold text-white">
              <ShieldCheck size={15} className="text-sky-400" />
              Safety Recommendation Tracker
            </div>
            <div className="space-y-2">
              {recs.map((rec) => (
                <div
                  key={rec.id}
                  className="rounded-lg bg-[#070c14] border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="text-[10px] font-mono-tech text-sky-300 font-bold">
                      {rec.number} · {rec.issuing_authority}
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {rec.description}
                    </p>
                  </div>
                  <span className="text-[9.5px] font-mono-tech px-2 py-1 rounded bg-sky-500/12 text-sky-300 border border-sky-500/25 shrink-0">
                    {rec.response_status}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Official Authorities Directory */}
          <div>
            <h3 className="text-[10px] font-semibold tracking-widest uppercase text-slate-500 mb-2">
              Official Investigation Authorities & Voluntary Programs
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {sources.map((src) => (
                <a
                  key={src.id}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-[#070c14] border border-slate-800 p-2.5 hover:border-sky-400/40 transition"
                >
                  <div className="text-[11.5px] font-bold text-white flex items-center justify-between">
                    {src.name}
                    <ExternalLink size={10} className="text-slate-500" />
                  </div>
                  <div className="text-[9.5px] text-slate-500 mt-0.5">
                    {src.country}
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
