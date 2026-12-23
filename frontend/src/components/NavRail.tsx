import {
  Activity,
  BarChart3,
  CloudSun,
  FileSearch,
  Globe,
  ListFilter,
  Radar,
  Settings,
  ShieldAlert,
  Sparkles,
  Star,
} from "lucide-react";
import { useSkytraceStore, type ActiveNavTab } from "../store/useSkytraceStore";

interface Props {
  militaryCount?: number;
}

export default function NavRail({ militaryCount = 0 }: Props) {
  const activeTab = useSkytraceStore((s) => s.activeTab);
  const setActiveTab = useSkytraceStore((s) => s.setActiveTab);
  const showFlightsDrawer = useSkytraceStore((s) => s.showFlightsDrawer);
  const setShowFlightsDrawer = useSkytraceStore((s) => s.setShowFlightsDrawer);
  const militaryMode = useSkytraceStore((s) => s.militaryMode);
  const setMilitaryMode = useSkytraceStore((s) => s.setMilitaryMode);
  const setCategoryFilter = useSkytraceStore((s) => s.setCategoryFilter);
  const favoritesCount = useSkytraceStore((s) => s.favorites.length);

  const items: {
    id: ActiveNavTab;
    label: string;
    icon: typeof Radar;
    badge?: number;
  }[] = [
    { id: "map", label: "Live Map", icon: Globe },
    { id: "flights", label: "Flights & Filters", icon: ListFilter },
    { id: "favorites", label: "Favorites", icon: Star, badge: favoritesCount },
    { id: "weather", label: "Weather Centre (Live)", icon: CloudSun },
    { id: "blackbox", label: "Live Flight Trace Recorder", icon: Activity },
    { id: "safety", label: "Safety & Investigations", icon: FileSearch },
    { id: "copilot", label: "SKYTRACE Copilot", icon: Sparkles },
    { id: "analytics", label: "Analytics", icon: BarChart3 },
  ];

  const handleClick = (id: ActiveNavTab) => {
    if (id === "flights") {
      setMilitaryMode(false);
      setShowFlightsDrawer(!showFlightsDrawer);
      setActiveTab("map");
      return;
    }
    if (id === "favorites") {
      setMilitaryMode(false);
      setCategoryFilter("favorites");
      setShowFlightsDrawer(true);
      setActiveTab("map");
      return;
    }
    if (id === "map") {
      setMilitaryMode(false);
      setActiveTab("map");
      return;
    }
    setActiveTab(activeTab === id ? "map" : id);
  };

  return (
    <aside className="fixed z-30 left-0 right-0 bottom-0 h-[56px] px-2 flex flex-row items-center justify-between gap-1 bg-[#060b13]/96 backdrop-blur-xl border-t border-slate-800/90 md:top-0 md:right-auto md:w-14 md:h-auto md:flex-col md:justify-start md:px-0 md:py-3 md:border-t-0 md:border-r md:border-slate-800/80 select-none">
      {/* Brand mark */}
      <button
        onClick={() => {
          setMilitaryMode(false);
          setActiveTab("map");
          setCategoryFilter("overview");
        }}
        title="SKYTRACE Live Radar"
        className="hidden md:flex w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/25 to-cyan-500/10 border border-sky-400/45 items-center justify-center text-sky-300 hover:scale-105 hover:border-sky-300/70 transition mb-3 shadow-[0_0_24px_rgba(56,189,248,0.28)] shrink-0"
      >
        <Radar size={20} strokeWidth={2.2} />
      </button>

      {/* Main actions (horizontal dock on mobile, vertical rail on desktop) */}
      <nav className="flex flex-row md:flex-col items-center justify-around md:justify-start gap-1 md:gap-1.5 flex-1 overflow-x-auto md:overflow-x-hidden md:overflow-y-auto hud-scrollbar py-0.5 md:py-1 w-full px-0.5 md:px-1">
        {items.slice(0, 3).map((item) => {
          const Icon = item.icon;
          const isActive =
            item.id === "flights"
              ? !militaryMode && showFlightsDrawer && activeTab === "map"
              : item.id === "map"
                ? !militaryMode && activeTab === "map"
                : activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleClick(item.id)}
              title={item.label}
              className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                isActive
                  ? "bg-sky-500/22 text-sky-200 border border-sky-400/50 shadow-[0_0_16px_rgba(56,189,248,0.24)]"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/80 border border-transparent"
              }`}
            >
              {isActive && (
                <span className="hidden md:block absolute -left-1.5 top-2 bottom-2 w-[3px] rounded-r-full bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
              )}
              <Icon size={17} strokeWidth={isActive ? 2.2 : 1.85} />
              {item.badge !== undefined && item.badge > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[15px] h-3.5 px-1 rounded-full bg-amber-500 text-[#060a10] text-[8.5px] font-bold flex items-center justify-center font-mono-tech ring-2 ring-[#060b13]">
                  {item.badge > 9 ? "9+" : item.badge}
                </span>
              )}
            </button>
          );
        })}

        {/* Dedicated Military Intelligence Mode Toggle */}
        <button
          onClick={() => setMilitaryMode(!militaryMode)}
          title="Military Intelligence Layer (ADSB.lol + ADSB.fi)"
          className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${
            militaryMode
              ? "bg-rose-500/25 text-rose-200 border border-rose-400/55 shadow-[0_0_20px_rgba(244,63,94,0.34)]"
              : "text-rose-400/85 hover:text-rose-200 hover:bg-rose-500/14 border border-transparent"
          }`}
        >
          {militaryMode && (
            <span className="hidden md:block absolute -left-1.5 top-2 bottom-2 w-[3px] rounded-r-full bg-rose-400 shadow-[0_0_10px_#fb7185]" />
          )}
          <ShieldAlert size={17} strokeWidth={militaryMode ? 2.2 : 1.9} />
          {militaryCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-3.5 px-1 rounded-full bg-rose-500 text-white text-[8px] font-bold flex items-center justify-center font-mono-tech ring-2 ring-[#060b13]">
              {militaryCount > 99 ? "99+" : militaryCount}
            </span>
          )}
        </button>

        <div className="w-px h-5 md:w-6 md:h-px bg-slate-800/90 mx-0.5 md:mx-0 md:my-1.5 shrink-0" />

        {/* Ecosystem Pillars */}
        {items.slice(3).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleClick(item.id)}
              title={item.label}
              className={`relative w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                isActive
                  ? "bg-sky-500/22 text-sky-200 border border-sky-400/45 shadow-[0_0_14px_rgba(56,189,248,0.2)]"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/80 border border-transparent"
              }`}
            >
              {isActive && (
                <span className="hidden md:block absolute -left-1.5 top-2 bottom-2 w-[3px] rounded-r-full bg-sky-400 shadow-[0_0_10px_#38bdf8]" />
              )}
              <Icon size={17} strokeWidth={isActive ? 2.2 : 1.85} />
            </button>
          );
        })}
      </nav>

      {/* Bottom Settings */}
      <button
        onClick={() => handleClick("settings")}
        title="Settings & Providers"
        className={`w-9 h-9 rounded-xl flex items-center justify-center transition md:mt-1 shrink-0 ${
          activeTab === "settings"
            ? "bg-sky-500/20 text-sky-300 border border-sky-400/40"
            : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 border border-transparent"
        }`}
      >
        <Settings size={17} />
      </button>
    </aside>
  );
}
