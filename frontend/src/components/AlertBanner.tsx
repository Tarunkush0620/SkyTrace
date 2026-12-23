import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bell, X } from "lucide-react";
import type { Aircraft } from "../types/aircraft";
import { getEmergencySquawk } from "../lib/eta";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface Props {
  aircraft: Aircraft[];
}

export default function AlertBanner({ aircraft }: Props) {
  const favorites = useSkytraceStore((s) => s.favorites);
  const alertsEnabled = useSkytraceStore((s) => s.alertsEnabled);
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const flyTo = useSkytraceStore((s) => s.flyTo);

  const [dismissed, setDismissed] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const notifiedRef = useRef<Set<string>>(new Set());

  const emergencies = useMemo(() => {
    return aircraft
      .map((ac) => ({ ac, info: getEmergencySquawk(ac.squawk) }))
      .filter((item): item is { ac: Aircraft; info: NonNullable<ReturnType<typeof getEmergencySquawk>> } =>
        Boolean(item.info)
      );
  }, [aircraft]);

  // Optional browser notification watcher for favorited flights (descending < 5,000 ft or landed)
  useEffect(() => {
    if (!alertsEnabled || favorites.length === 0) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

    for (const favIcao of favorites) {
      const ac = aircraft.find((a) => a.icao24 === favIcao);
      if (!ac) continue;
      const label = ac.callsign || ac.metadata?.registration || ac.icao24.toUpperCase();
      const altFt = ac.baro_altitude !== null ? ac.baro_altitude * 3.28084 : null;

      if (ac.on_ground && !notifiedRef.current.has(`${favIcao}:landed`)) {
        notifiedRef.current.add(`${favIcao}:landed`);
        new Notification(`SKYTRACE · ${label} on ground`, {
          body: "Live ADS-B shows this saved aircraft is currently on the ground.",
        });
      } else if (
        !ac.on_ground &&
        altFt !== null &&
        altFt < 5000 &&
        (ac.vertical_rate ?? 0) < -1.5 &&
        !notifiedRef.current.has(`${favIcao}:approach`)
      ) {
        notifiedRef.current.add(`${favIcao}:approach`);
        new Notification(`SKYTRACE · ${label} descending below 5,000 ft`, {
          body: `Current altitude: ${Math.round(altFt).toLocaleString()} ft`,
        });
      }
    }
  }, [aircraft, favorites, alertsEnabled]);

  if (emergencies.length === 0 || dismissed) return null;

  return (
    <div className="fixed top-[54px] md:top-[62px] left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-[94vw]">
      <div className="flex items-center gap-1.5 md:gap-2 rounded-full border border-rose-500/55 bg-[#2a0c16]/94 backdrop-blur-md px-3 md:px-3.5 py-1 md:py-1.5 shadow-xl max-w-full">
        <AlertTriangle size={12} className="text-rose-400 shrink-0 animate-pulse" />
        <button
          onClick={() => setListOpen((v) => !v)}
          className="text-[10px] md:text-[10.5px] font-mono-tech text-rose-100 font-semibold truncate"
        >
          {emergencies.length} alert{emergencies.length > 1 ? "s" : ""} (
          {emergencies
            .slice(0, 2)
            .map((e) => `${e.ac.callsign || e.ac.icao24.toUpperCase()} ${e.info.code}`)
            .join(" · ")}
          )
        </button>
        <button
          onClick={() => setDismissed(true)}
          className="text-rose-300/75 hover:text-white ml-1"
          title="Dismiss alert banner"
        >
          <X size={12} />
        </button>
      </div>

      {listOpen && (
        <div className="hud-panel rounded-xl border-rose-500/40 p-2.5 w-80 max-w-[90vw] space-y-1.5">
          <div className="text-[9.5px] text-slate-400 px-1">
            Standard ATC transponder codes broadcast publicly (does not confirm incident details).
          </div>
          {emergencies.map(({ ac, info }) => (
            <button
              key={ac.icao24}
              onClick={() => {
                setSelectedIcao(ac.icao24);
                if (ac.longitude !== null && ac.latitude !== null) {
                  flyTo([ac.longitude, ac.latitude], 7.4);
                }
                setListOpen(false);
              }}
              className="w-full text-left rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 px-2.5 py-2 flex items-center justify-between gap-2 transition"
            >
              <div className="min-w-0">
                <div className="font-mono-tech text-[11.5px] font-bold text-white truncate">
                  {ac.callsign || ac.icao24.toUpperCase()}
                </div>
                <div className="text-[9.5px] text-rose-200 truncate">{info.label}</div>
              </div>
              <span className="font-mono-tech text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/25 text-rose-200 shrink-0">
                {info.code}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AlertsBellHint() {
  const alertsEnabled = useSkytraceStore((s) => s.alertsEnabled);
  const setAlertsEnabled = useSkytraceStore((s) => s.setAlertsEnabled);

  const toggle = async () => {
    if (alertsEnabled) {
      setAlertsEnabled(false);
      return;
    }
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        const res = await Notification.requestPermission();
        if (res === "granted") setAlertsEnabled(true);
      } catch {
        setAlertsEnabled(false);
      }
      return;
    }
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      setAlertsEnabled(true);
    }
  };

  return (
    <button
      onClick={toggle}
      title={
        alertsEnabled
          ? "Saved-flight approach/landing alerts ON (click to disable)"
          : "Enable browser alerts when saved flights descend below 5,000 ft or land"
      }
      className={`pointer-events-auto hud-panel rounded-xl h-full px-2.5 text-[10.5px] font-bold flex items-center gap-1.5 transition shrink-0 ${
        alertsEnabled
          ? "border-amber-400/50 text-amber-300 bg-amber-500/12"
          : "text-slate-300 hover:text-white"
      }`}
    >
      <Bell size={13} />
    </button>
  );
}
