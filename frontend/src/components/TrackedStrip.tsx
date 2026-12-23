import { useEffect, useState } from "react";
import { Plane } from "lucide-react";
import type { Aircraft } from "../types/aircraft";
import { CATEGORY_META, formatAltitude } from "../lib/format";
import { getAltitudeColor } from "../lib/mapIcons";
import { getAircraftPhoto } from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface Props {
  aircraft: Aircraft[];
}

function TrackedCard({
  ac,
  isFav,
  isSelected,
  onSelect,
}: {
  ac: Aircraft;
  isFav: boolean;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const units = useSkytraceStore((s) => s.units);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAircraftPhoto(ac.icao24)
      .then((res) => {
        if (!cancelled && res.found && (res.thumbnail_url || res.url)) {
          setThumbUrl(res.thumbnail_url || res.url);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ac.icao24]);

  const isSim = ac.data_source === "simulated";
  const acType = ac.aircraft_type || ac.classification || "unknown";
  const accentColor =
    ac.classification_source === "verified_metadata" && acType !== "unknown"
      ? (CATEGORY_META[acType] || CATEGORY_META.unknown).color
      : getAltitudeColor(ac.baro_altitude, ac.on_ground);

  return (
    <button
      onClick={onSelect}
      className={`pointer-events-auto hud-card rounded-2xl overflow-hidden min-w-0 flex-1 max-w-[265px] text-left transition-all duration-200 hover:border-sky-400/55 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_rgba(0,0,0,0.6),0_0_18px_rgba(56,189,248,0.14)] flex flex-col ${
        isSelected
          ? "border-sky-400/75 bg-[#0c1b2e]/95 shadow-[0_0_26px_rgba(56,189,248,0.22)]"
          : ""
      }`}
    >
      {/* Real Aircraft Photo Thumbnail Header */}
      <div className="flex items-stretch gap-2.5 p-2.5">
        <div className="w-[82px] h-[54px] rounded-lg overflow-hidden bg-slate-900 border border-slate-700/70 shrink-0 relative flex items-center justify-center">
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={ac.callsign || ac.icao24}
              className="w-full h-full object-cover"
              onError={() => setThumbUrl(null)}
            />
          ) : (
            <Plane size={16} style={{ color: accentColor, opacity: 0.75 }} />
          )}
        </div>

        <div className="min-w-0 flex-1 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[12px] font-bold font-mono-tech text-white truncate">
              {ac.callsign || ac.icao24.toUpperCase()}
            </span>
            <span className="text-[9.5px] font-mono-tech font-semibold text-sky-300 shrink-0">
              {formatAltitude(ac.baro_altitude, units)}
            </span>
          </div>

          <div className="text-[9px] text-slate-400 truncate">
            {ac.metadata?.operator || ac.origin_country}
          </div>

          <div className="flex items-center justify-between text-[9px] font-mono-tech">
            <span className="text-slate-300 truncate">
              {ac.metadata?.registration || ac.icao24.toUpperCase()}
              {ac.metadata?.typecode ? ` · ${ac.metadata.typecode}` : ""}
            </span>
            <span
              className="flex items-center gap-1 font-semibold shrink-0 ml-1"
              style={{ color: isSim ? "#fbbf24" : "#34d399" }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full animate-radar-pulse"
                style={{ backgroundColor: isSim ? "#fbbf24" : "#34d399" }}
              />
              {isFav ? "Saved" : isSim ? "Sim" : "Live"}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}

export default function TrackedStrip({ aircraft }: Props) {
  const favorites = useSkytraceStore((s) => s.favorites);
  const selectedIcao = useSkytraceStore((s) => s.selectedIcao);
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const showFlightsDrawer = useSkytraceStore((s) => s.showFlightsDrawer);
  const flyTo = useSkytraceStore((s) => s.flyTo);

  if (aircraft.length === 0) return null;

  const highlighted: Aircraft[] = [];
  const seen = new Set<string>();
  const add = (item: Aircraft) => {
    if (highlighted.length >= 3 || seen.has(item.icao24)) return;
    seen.add(item.icao24);
    highlighted.push(item);
  };

  for (const a of aircraft) {
    if (favorites.includes(a.icao24)) add(a);
    if (highlighted.length >= 3) break;
  }
  if (highlighted.length < 3) {
    for (const a of aircraft) {
      if (a.metadata?.registration && !a.on_ground && a.callsign) add(a);
      if (highlighted.length >= 3) break;
    }
  }
  if (highlighted.length < 3) {
    for (const a of aircraft) {
      if (!a.on_ground && a.callsign && a.baro_altitude && a.baro_altitude > 8000) add(a);
      if (highlighted.length >= 3) break;
    }
  }
  if (highlighted.length < 3) {
    for (const a of aircraft) {
      add(a);
      if (highlighted.length >= 3) break;
    }
  }

  return (
    <div
      className={`fixed bottom-8 z-10 hidden lg:flex items-stretch gap-2.5 transition-all duration-300 pointer-events-none ${
        selectedIcao ? "left-[404px]" : "left-[68px]"
      } ${showFlightsDrawer ? "right-[392px]" : "right-[64px]"}`}
    >
      {highlighted.map((ac) => (
        <TrackedCard
          key={ac.icao24}
          ac={ac}
          isFav={favorites.includes(ac.icao24)}
          isSelected={ac.icao24 === selectedIcao}
          onSelect={() => {
            setSelectedIcao(ac.icao24);
            if (ac.longitude !== null && ac.latitude !== null) {
              flyTo([ac.longitude, ac.latitude], 5.8);
            }
          }}
        />
      ))}
    </div>
  );
}
