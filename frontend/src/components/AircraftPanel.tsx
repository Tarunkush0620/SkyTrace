import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Box,
  Check,
  CloudSun,
  Crosshair,
  ExternalLink,
  Navigation,
  Plane,
  Route,
  Share2,
  ShieldCheck,
  ShieldQuestion,
  Star,
  X,
} from "lucide-react";
import type { Aircraft } from "../types/aircraft";
import {
  getAircraftPhoto,
  getAircraftRoute,
  getRouteWeatherCheck,
  type AircraftPhoto,
  type FlightRoute,
  type RouteWeatherCheck,
} from "../services/aircraft";
import { computeEta, getEmergencySquawk } from "../lib/eta";
import { AVIATION_TOOLTIPS } from "../lib/tooltips";
import InfoTip from "./InfoTip";
import {
  ADS_B_CATEGORY_DESC,
  CATEGORY_META,
  countryToCodeHint,
  formatAltitude,
  formatCoords,
  formatHeading,
  formatSpeed,
  formatVerticalRate,
} from "../lib/format";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface Props {
  aircraft: Aircraft | null;
}

export default function AircraftPanel({ aircraft }: Props) {
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const favorites = useSkytraceStore((s) => s.favorites);
  const toggleFavorite = useSkytraceStore((s) => s.toggleFavorite);
  const showTrail = useSkytraceStore((s) => s.showTrail);
  const setShowTrail = useSkytraceStore((s) => s.setShowTrail);
  const followSelected = useSkytraceStore((s) => s.followSelected);
  const setFollowSelected = useSkytraceStore((s) => s.setFollowSelected);
  const flyTo = useSkytraceStore((s) => s.flyTo);
  const setView3D = useSkytraceStore((s) => s.setView3D);
  const units = useSkytraceStore((s) => s.units);

  const [photo, setPhoto] = useState<AircraftPhoto | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [liveRoute, setLiveRoute] = useState<FlightRoute | null>(null);
  const [routeWx, setRouteWx] = useState<RouteWeatherCheck | null>(null);
  const [copied, setCopied] = useState(false);

  const currentIcao = aircraft?.icao24 ?? null;

  useEffect(() => {
    if (!currentIcao) {
      setPhoto(null);
      setLiveRoute(null);
      setRouteWx(null);
      return;
    }
    let cancelled = false;
    setPhotoLoading(true);
    setPhoto(null);
    setLiveRoute(null);
    setRouteWx(null);
    getAircraftPhoto(currentIcao)
      .then((res) => {
        if (!cancelled) setPhoto(res);
      })
      .catch(() => {
        if (!cancelled) setPhoto(null);
      })
      .finally(() => {
        if (!cancelled) setPhotoLoading(false);
      });
    getAircraftRoute(currentIcao)
      .then((res) => {
        if (cancelled) return;
        if (res.found) {
          setLiveRoute(res);
          getRouteWeatherCheck({
            lat: aircraft?.latitude,
            lon: aircraft?.longitude,
            dlat: res.destination?.lat,
            dlon: res.destination?.lon,
            origIcao: res.origin?.icao,
            destIcao: res.destination?.icao,
          }).then((wx) => {
            if (!cancelled && wx) setRouteWx(wx);
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIcao]);

  if (!aircraft) return null;

  const acType = aircraft.aircraft_type || aircraft.classification || "unknown";
  const meta = CATEGORY_META[acType] || CATEGORY_META.unknown;
  const isFav = favorites.includes(aircraft.icao24);
  const conf = aircraft.classification_confidence || aircraft.confidence;
  const isVerified = conf === "verified";
  const isCategoryReported = conf === "category_reported";
  const sourceLabel =
    aircraft.classification_source === "verified_metadata"
      ? "Verified Metadata"
      : "ADS-B Emitter Cat.";
  const catDesc =
    aircraft.category !== null && aircraft.category !== undefined
      ? `Cat ${aircraft.category} · ${ADS_B_CATEGORY_DESC[aircraft.category] || "Unknown"}`
      : "Not reported";
  const routeOrigin = liveRoute?.origin?.iata || aircraft.metadata?.route_origin;
  const routeDest = liveRoute?.destination?.iata || aircraft.metadata?.route_dest;
  const originName = liveRoute?.origin?.city || aircraft.metadata?.origin_name;
  const destName = liveRoute?.destination?.city || aircraft.metadata?.dest_name;
  const hasRoute = Boolean(routeOrigin) && Boolean(routeDest);
  const progress = Math.max(
    0.04,
    Math.min(0.96, liveRoute?.progress ?? aircraft.metadata?.progress ?? 0.5)
  );

  // Curved flight arc dot position (quadratic bezier)
  const x0 = 16;
  const y0 = 44;
  const cx = 135;
  const cy = -2;
  const x2 = 254;
  const y2 = 44;
  const t = progress;
  const dotX = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x2;
  const dotY = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y2;

  const modelDisplay =
    aircraft.metadata?.typecode && aircraft.metadata?.aircraft_model
      ? `${aircraft.metadata.typecode} · ${aircraft.metadata.aircraft_model}`
      : aircraft.metadata?.aircraft_model ||
        aircraft.metadata?.aircraft_type ||
        "Not in registry";

  const eta = computeEta(liveRoute?.remaining_km, aircraft.velocity, aircraft.on_ground);
  const emergency = getEmergencySquawk(aircraft.squawk);
  const shareSlug = (aircraft.callsign || aircraft.icao24).trim().toUpperCase();
  const shareUrl = `${window.location.origin}${window.location.pathname}?flight=${encodeURIComponent(shareSlug)}`;
  const whatsappText = encodeURIComponent(
    `Track ${shareSlug}${hasRoute ? ` (${routeOrigin} → ${routeDest})` : ""}${eta ? ` · ${eta.etaText}, est. arrival ${eta.arrivalLocal}` : ""} live on SKYTRACE: ${shareUrl}`
  );

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this live tracking link:", shareUrl);
    }
  };

  const riskBadgeClass = (risk: "low" | "moderate" | "high") =>
    risk === "high"
      ? "bg-rose-500/15 border-rose-500/40 text-rose-300"
      : risk === "moderate"
        ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
        : "bg-emerald-500/12 border-emerald-500/35 text-emerald-300";

  const telemetryRows = [
    ["REGISTRATION", aircraft.metadata?.registration || "N/A"],
    ["MODEL / TYPE", modelDisplay],
    ["MANUFACTURER", aircraft.metadata?.manufacturer || "N/A"],
    ["OPERATOR", aircraft.metadata?.operator || aircraft.metadata?.owner || "Unknown operator"],
    ...(aircraft.metadata?.built_year ? [["BUILT", aircraft.metadata.built_year]] : []),
    ["CLASS SOURCE", sourceLabel],
    ["ADS-B CAT", catDesc],
    ...(aircraft.metadata?.source ? [["REGISTRY", aircraft.metadata.source.toUpperCase()]] : []),
    ...(aircraft.sources?.length
      ? [["FEEDS", aircraft.sources.map((s) => s.toUpperCase().replaceAll("_", " ")).join(" + ")]]
      : []),
    ...(aircraft.position_age_seconds !== undefined
      ? [["POS AGE", `${Math.round(aircraft.position_age_seconds)}s ago`]]
      : []),
    ["CALLSIGN", aircraft.callsign || "N/A"],
    ["ALTITUDE", formatAltitude(aircraft.baro_altitude, units)],
    ["SPEED", formatSpeed(aircraft.velocity, units)],
    ["HEADING", formatHeading(aircraft.true_track)],
    ["VERT RATE", formatVerticalRate(aircraft.vertical_rate)],
    ["SQUAWK", aircraft.squawk || "N/A"],
    ["COUNTRY", `${countryToCodeHint(aircraft.origin_country)} · ${aircraft.origin_country}`],
    ["ICAO24", aircraft.icao24.toUpperCase()],
  ];

  return (
    <aside className="fixed left-2 right-2 bottom-[64px] max-h-[66vh] md:max-h-none md:right-auto md:left-[68px] md:top-[66px] md:bottom-8 z-[25] md:z-20 md:w-[324px] hud-panel rounded-2xl flex flex-col overflow-hidden">
      {/* Header identity block */}
      <div className="p-4 border-b border-slate-800/90 flex items-start gap-3 bg-gradient-to-b from-white/[0.03] to-transparent">
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
          style={{
            background: meta.bg,
            border: `1px solid ${meta.border}`,
            color: meta.color,
            boxShadow: `0 0 24px ${meta.bg}, inset 0 1px 0 rgba(255,255,255,0.14)`,
          }}
        >
          <svg
            viewBox="0 0 48 48"
            className="w-7 h-7 drop-shadow-[0_0_6px_rgba(0,0,0,0.6)]"
            fill="currentColor"
            style={{
              transform: `rotate(${aircraft.true_track ?? 0}deg)`,
              transition: "transform 0.6s ease",
            }}
          >
            {acType === "helicopter" ? (
              <>
                <rect x="22" y="25" width="4" height="17" rx="2" />
                <rect x="18" y="39" width="12" height="3" rx="1.5" />
                <ellipse cx="24" cy="18" rx="6.5" ry="9.5" />
                <line x1="9" y1="5" x2="39" y2="31" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
                <line x1="39" y1="5" x2="9" y2="31" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
              </>
            ) : acType === "military" || acType === "high_performance" ? (
              <path d="M24 3 L26.5 14 L32 19 L27 21 L42 33 L41 37 L28 33 L30 43 L26 45 L24 39 L22 45 L18 43 L20 33 L7 37 L6 33 L21 21 L16 19 L21.5 14 Z" />
            ) : acType === "heavy" || acType === "cargo" ? (
              <path d="M24 4 Q27.5 10 27.5 18 L44 29 L44 33 L28 27.5 L27 36 L34 41 L34 44 L24 41 L14 44 L14 41 L21 36 L20 27.5 L4 33 L4 29 L20.5 18 Q20.5 10 24 4 Z" />
            ) : (
              <path d="M24 5 Q26.8 11 26.8 18 L42 29 L42 32.5 L26.8 27 L26 36 L32.5 40.5 L32.5 43.5 L24 40.5 L15.5 43.5 L15.5 40.5 L22 36 L21.2 27 L6 32.5 L6 29 L21.2 18 Q21.2 11 24 5 Z" />
            )}
          </svg>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <h2 className="text-[19px] font-bold tracking-wide font-mono-tech text-white truncate">
              {aircraft.metadata?.registration || aircraft.callsign || aircraft.icao24.toUpperCase()}
            </h2>
            <div className="flex items-center gap-0.5">
              <button
                onClick={handleCopyShare}
                title="Copy shareable tracking link for family"
                className={`p-1.5 rounded-lg transition ${
                  copied
                    ? "text-emerald-300 bg-emerald-500/15"
                    : "text-slate-400 hover:text-sky-300 hover:bg-slate-800/80"
                }`}
              >
                {copied ? <Check size={14} /> : <Share2 size={14} />}
              </button>
              <button
                onClick={() => toggleFavorite(aircraft.icao24)}
                title={isFav ? "Remove favorite" : "Save favorite"}
                className={`p-1.5 rounded-lg transition ${
                  isFav
                    ? "text-amber-400 bg-amber-500/15"
                    : "text-slate-400 hover:text-amber-300 hover:bg-slate-800/80"
                }`}
              >
                <Star size={14} fill={isFav ? "currentColor" : "none"} />
              </button>
              <button
                onClick={() => setSelectedIcao(null)}
                title="Close panel"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <span
              className="px-2 py-0.5 rounded-md text-[9.5px] font-bold tracking-[0.14em] uppercase font-mono-tech"
              style={{
                background: meta.bg,
                border: `1px solid ${meta.border}`,
                color: meta.color,
              }}
            >
              {meta.label}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[9px] font-semibold tracking-wider uppercase flex items-center gap-1 ${
                isVerified
                  ? "bg-emerald-500/12 text-emerald-300 border border-emerald-500/30"
                  : isCategoryReported
                    ? "bg-sky-500/12 text-sky-300 border border-sky-500/30"
                    : "bg-slate-700/40 text-slate-300 border border-slate-600/50"
              }`}
            >
              {isVerified ? (
                <>
                  <ShieldCheck size={10} /> VERIFIED
                </>
              ) : isCategoryReported ? (
                <>
                  <ShieldCheck size={10} /> ADS-B CAT {aircraft.category}
                </>
              ) : (
                <>
                  <ShieldQuestion size={10} /> UNVERIFIED
                </>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto hud-scrollbar">
        {/* Factual Emergency Squawk Alert (never speculative) */}
        {emergency && (
          <div className="mx-4 mt-3.5 rounded-xl border border-rose-500/50 bg-rose-500/14 p-2.5 flex items-start gap-2 text-[10.5px] text-rose-100">
            <AlertTriangle size={14} className="text-rose-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold font-mono-tech">SQUAWK {emergency.code}</span>{" "}
              — {emergency.label} broadcast publicly. Verify with official sources.
            </div>
          </div>
        )}
        {/* Real Live Aircraft Photograph Card */}
        <div className="relative mx-4 mt-4 rounded-xl overflow-hidden border border-slate-700/80 bg-[#070d18] aspect-[16/10] group shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
          {photoLoading && (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800/70 to-slate-900 animate-pulse flex items-center justify-center">
              <Plane size={22} className="text-slate-600" />
            </div>
          )}

          {!photoLoading && photo?.found && photo.url ? (
            <>
              <img
                src={photo.url}
                alt={aircraft.metadata?.registration || aircraft.callsign || aircraft.icao24}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                onError={() => setPhoto(null)}
              />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/75 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
            </>
          ) : !photoLoading ? (
            <div className="absolute inset-0 bg-gradient-to-br from-[#0d192b] via-[#091220] to-[#060a10] flex flex-col items-center justify-center gap-2 px-3 text-center">
              <Plane size={24} style={{ color: meta.color, opacity: 0.65 }} />
              <div className="text-[10px] font-mono-tech text-slate-300 tracking-wider">
                NO EXACT PHOTO FOR {aircraft.metadata?.registration || aircraft.icao24.toUpperCase()}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`https://www.jetphotos.com/photo/keyword/${encodeURIComponent(aircraft.metadata?.registration || aircraft.icao24.toUpperCase())}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2 py-1 rounded-md bg-slate-800/80 border border-slate-700 text-[9px] font-mono-tech text-sky-300 hover:bg-slate-700 transition"
                >
                  JetPhotos ↗
                </a>
                <a
                  href={`https://www.planespotters.net/search?q=${encodeURIComponent(aircraft.metadata?.registration || aircraft.icao24.toUpperCase())}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2 py-1 rounded-md bg-slate-800/80 border border-slate-700 text-[9px] font-mono-tech text-sky-300 hover:bg-slate-700 transition"
                >
                  Planespotters ↗
                </a>
              </div>
            </div>
          ) : null}

          {/* Top overlay badges */}
          <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5 text-[9px] font-mono-tech">
            <div className="flex items-center gap-1">
              <span className="px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-slate-200 border border-white/10">
                {aircraft.region.toUpperCase()}
              </span>
              {photo?.found && photo.exact_match && (
                <span className="px-1.5 py-0.5 rounded-md bg-sky-500/25 backdrop-blur-md text-sky-200 border border-sky-400/35">
                  EXACT REG
                </span>
              )}
            </div>
            <span
              className="px-2 py-0.5 rounded-md font-bold backdrop-blur-md border border-white/10"
              style={{
                background: aircraft.on_ground
                  ? "rgba(245, 158, 11, 0.25)"
                  : "rgba(16, 185, 129, 0.25)",
                color: aircraft.on_ground ? "#fde68a" : "#6ee7b7",
              }}
            >
              {aircraft.on_ground ? "ON GROUND" : "AIRBORNE"}
            </span>
          </div>

          {/* Bottom overlay: photographer attribution + coordinates */}
          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2 text-[9px] font-mono-tech">
            <div className="min-w-0">
              {photo?.found && photo.photographer ? (
                photo.link ? (
                  <a
                    href={photo.link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-slate-200/90 hover:text-sky-300 truncate max-w-[160px]"
                    title="Open photo on Planespotters.net"
                  >
                    © {photo.photographer}
                    <ExternalLink size={8} className="shrink-0" />
                  </a>
                ) : (
                  <span className="text-amber-200/90 truncate block">
                    Ref: {photo.label || photo.photographer}
                  </span>
                )
              ) : null}
            </div>
            <span className="text-sky-300 font-semibold shrink-0">
              {formatCoords(aircraft.latitude, aircraft.longitude)}
            </span>
          </div>
        </div>

        {/* Route Progress Arc (Live via adsbdb.com or Metadata) */}
        {hasRoute && (
          <div className="mx-4 mt-3.5 rounded-xl border border-slate-800 bg-[#0b121e]/90 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[20px] font-bold font-mono-tech text-white leading-none">
                  {routeOrigin}
                </div>
                <div className="text-[10px] text-slate-400 mt-1 truncate max-w-[95px]">
                  {originName}
                </div>
              </div>
              <Plane size={15} className="text-sky-400 rotate-90 shrink-0" />
              <div className="text-right min-w-0">
                <div className="text-[20px] font-bold font-mono-tech text-white leading-none">
                  {routeDest}
                </div>
                <div className="text-[10px] text-slate-400 mt-1 truncate max-w-[95px]">
                  {destName}
                </div>
              </div>
            </div>

            {liveRoute?.airline && (
              <div className="text-center text-[10px] text-slate-300 font-medium mt-1">
                {liveRoute.airline}
              </div>
            )}

            <svg viewBox="0 0 270 54" className="w-full h-12 mt-1 overflow-visible">
              <defs>
                <linearGradient id="routeGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#a78bfa" />
                </linearGradient>
              </defs>
              <path
                d={`M ${x0} ${y0} Q ${cx} ${cy} ${x2} ${y2}`}
                fill="none"
                stroke="#1e293b"
                strokeWidth="2.5"
                strokeDasharray="4 4"
              />
              <path
                d={`M ${x0} ${y0} Q ${cx} ${cy} ${x2} ${y2}`}
                fill="none"
                stroke="url(#routeGrad)"
                strokeWidth="2.8"
                strokeDasharray="280"
                strokeDashoffset={280 * (1 - progress)}
                strokeLinecap="round"
              />
              <circle cx={x0} cy={y0} r="3.5" fill="#38bdf8" />
              <circle cx={x2} cy={y2} r="3.5" fill="#475569" />
              <circle
                cx={dotX}
                cy={dotY}
                r="6.5"
                fill="rgba(56,189,248,0.28)"
                stroke="#7dd3fc"
                strokeWidth="1.5"
              />
              <circle cx={dotX} cy={dotY} r="2.8" fill="#ffffff" />
            </svg>

            <div className="flex items-center justify-between text-[9.5px] font-mono-tech text-slate-400">
              <span>
                {liveRoute?.flown_km !== undefined
                  ? `${liveRoute.flown_km.toLocaleString()} km`
                  : `${Math.round(progress * 100)}%`}
              </span>
              <span>
                {liveRoute?.remaining_km !== undefined
                  ? `${liveRoute.remaining_km.toLocaleString()} km left`
                  : "EN ROUTE"}
              </span>
            </div>

            {/* Live ETA & Estimated Local Arrival */}
            {eta && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold font-mono-tech text-emerald-300">
                    {eta.etaText} · ETA {eta.arrivalLocal}
                  </div>
                  <div className="text-[8.5px] text-slate-500">
                    Estimated from live ADS-B speed (local time)
                  </div>
                </div>
                <a
                  href={`https://wa.me/?text=${whatsappText}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-[9.5px] font-semibold hover:bg-emerald-500/25 shrink-0 transition"
                >
                  WhatsApp
                </a>
              </div>
            )}

            {/* Plain-English Route Weather & SIGMET Check */}
            {routeWx && (routeWx.origin || routeWx.destination || routeWx.sigmets_near_route.length > 0) && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-800/80 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[9.5px] font-semibold text-slate-400">
                  <CloudSun size={11} className="text-sky-400" />
                  Live Airport Weather
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {routeWx.origin && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[9.5px] border font-medium ${riskBadgeClass(
                        routeWx.origin.risk
                      )}`}
                      title={routeWx.origin.delay_hint}
                    >
                      {routeOrigin}: {routeWx.origin.badge}
                    </span>
                  )}
                  {routeWx.destination && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[9.5px] border font-medium ${riskBadgeClass(
                        routeWx.destination.risk
                      )}`}
                      title={routeWx.destination.delay_hint}
                    >
                      {routeDest}: {routeWx.destination.badge}
                    </span>
                  )}
                </div>
                {routeWx.sigmets_near_route.length > 0 && (
                  <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-2 py-1.5 text-[9.5px] text-amber-200 flex items-start gap-1.5">
                    <AlertTriangle size={11} className="shrink-0 mt-0.5 text-amber-400" />
                    <span>
                      SIGMET near route:{" "}
                      <strong>
                        {routeWx.sigmets_near_route
                          .map((s) => s.hazard)
                          .slice(0, 2)
                          .join(", ")}
                      </strong>{" "}
                      (general FIR advisory)
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Precision Monospace Key-Value Readout (with plain-English beginner tooltips) */}
        <div className="p-4 space-y-2.5">
          {telemetryRows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 text-[11.5px] border-b border-slate-800/60 pb-2 last:border-b-0"
            >
              <span className="text-[9.5px] tracking-[0.14em] text-slate-500 font-semibold shrink-0 flex items-center">
                {label}
                {AVIATION_TOOLTIPS[label] && <InfoTip text={AVIATION_TOOLTIPS[label]} />}
              </span>
              <span className="font-mono-tech text-slate-100 text-right truncate font-medium">
                {value}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div className="p-3 border-t border-slate-800/90 bg-[#060b13]/90 grid grid-cols-5 gap-1">
        <button
          onClick={() => setView3D(true)}
          title="Launch 3D Live Chase View"
          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[9px] font-semibold transition border bg-violet-500/18 text-violet-200 border-violet-400/45 hover:bg-violet-500/30"
        >
          <Box size={14} />
          3D View
        </button>

        <button
          onClick={() => setShowTrail(!showTrail)}
          className={`flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[9.5px] font-medium transition border ${
            showTrail
              ? "bg-sky-500/15 text-sky-300 border-sky-400/35"
              : "text-slate-400 border-transparent hover:bg-slate-800/80 hover:text-slate-200"
          }`}
        >
          <Route size={14} />
          Trail
        </button>

        <button
          onClick={() => setFollowSelected(!followSelected)}
          className={`flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[9.5px] font-medium transition border ${
            followSelected
              ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
              : "text-slate-400 border-transparent hover:bg-slate-800/80 hover:text-slate-200"
          }`}
        >
          <Navigation size={14} />
          Follow
        </button>

        <button
          onClick={() => toggleFavorite(aircraft.icao24)}
          className={`flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[9.5px] font-medium transition border ${
            isFav
              ? "bg-amber-500/15 text-amber-300 border-amber-400/35"
              : "text-slate-400 border-transparent hover:bg-slate-800/80 hover:text-slate-200"
          }`}
        >
          <Star size={14} fill={isFav ? "currentColor" : "none"} />
          Save
        </button>

        <button
          onClick={() => {
            if (aircraft.longitude !== null && aircraft.latitude !== null) {
              flyTo([aircraft.longitude, aircraft.latitude], 7.2);
            }
          }}
          className="flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[9.5px] font-medium text-slate-400 border border-transparent hover:bg-slate-800/80 hover:text-sky-300 transition"
        >
          <Crosshair size={14} />
          Center
        </button>
      </div>
    </aside>
  );
}
