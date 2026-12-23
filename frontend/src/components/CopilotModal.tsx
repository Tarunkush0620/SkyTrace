import { useState } from "react";
import { Send, Sparkles, X } from "lucide-react";
import { API_URL } from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  citations?: { source: string; ref: string }[];
  confidence?: string;
}

const PROMPTS = [
  "How many live aircraft right now?",
  "Why is a plane flying in circles?",
  "What does squawk 7700 mean?",
  "Difference between FDR and CVR?",
  "What are METAR, TAF, and SIGMET?",
  "Why are military aircraft missing?",
];

export default function CopilotModal() {
  const activeTab = useSkytraceStore((s) => s.activeTab);
  const setActiveTab = useSkytraceStore((s) => s.setActiveTab);
  const selectedIcao = useSkytraceStore((s) => s.selectedIcao);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      text: "Ask me about live aircraft counts, holding patterns, squawk codes, FDR/CVR black boxes, METAR/TAF/SIGMET weather, or ADS-B coverage limitations.",
      citations: [{ source: "SKYTRACE Grounded Mode", ref: "Citation-backed" }],
      confidence: "guidance",
    },
  ]);

  if (activeTab !== "copilot") return null;

  const sendQuestion = async (q: string) => {
    const clean = q.trim();
    if (!clean || sending) return;
    setMessages((prev) => [...prev, { role: "user", text: clean }]);
    setInput("");
    setSending(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/copilot/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          selected_icao24: selectedIcao,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.answer || "No response available.",
          citations: data.citations,
          confidence: data.confidence,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Unable to reach SKYTRACE Copilot backend." },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-2.5 pb-[68px] md:p-4 md:pl-16">
      <div className="hud-panel rounded-2xl w-full max-w-2xl h-[78vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-400/35 flex items-center justify-center text-violet-300">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-[15.5px] font-bold text-white">
                SKYTRACE Copilot
              </h2>
              <p className="text-[10.5px] text-slate-400">
                Grounded aviation knowledge & live telemetry assistant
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

        {/* Messages */}
        <div className="flex-1 overflow-y-auto hud-scrollbar p-5 space-y-3">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-2xl p-3.5 text-[12px] leading-relaxed whitespace-pre-wrap ${
                m.role === "user"
                  ? "ml-10 bg-sky-500/18 border border-sky-400/35 text-sky-100"
                  : "mr-6 bg-slate-900/65 border border-slate-800 text-slate-200"
              }`}
            >
              <div>{m.text.replace(/\*\*/g, "")}</div>
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-800/80 flex flex-wrap gap-1.5 text-[9.5px] font-mono-tech text-slate-400">
                  {m.citations.map((c, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-[#070c14] border border-slate-700/70"
                    >
                      Source: {c.source}
                    </span>
                  ))}
                  {m.confidence && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                      {m.confidence}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Quick prompts + input */}
        <div className="p-4 border-t border-slate-800 space-y-2.5 bg-[#060b13]/90 shrink-0">
          <div className="flex flex-wrap gap-1.5">
            {PROMPTS.map((p) => (
              <button
                key={p}
                onClick={() => sendQuestion(p)}
                className="px-2.5 py-1 rounded-full text-[10px] bg-slate-900 border border-slate-700/70 text-slate-300 hover:border-violet-400/50 hover:text-white transition"
              >
                {p}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion(input);
            }}
            className="flex items-center gap-2 bg-[#070c14] border border-slate-700 rounded-xl px-3.5 py-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about aviation, weather, black boxes, or live flights..."
              className="flex-1 bg-transparent outline-none text-[12px] text-white placeholder:text-slate-500"
            />
            <button
              type="submit"
              disabled={sending}
              className="p-1.5 rounded-lg bg-violet-500/20 text-violet-300 hover:bg-violet-500/35 disabled:opacity-40 transition"
            >
              <Send size={14} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
