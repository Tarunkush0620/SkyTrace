import { useEffect, useMemo, useState } from "react";
import { Box, MapPin, Navigation, Plane, RefreshCw, X } from "lucide-react";
import type { Aircraft } from "../types/aircraft";
import { getAircraftPhoto, getAircraftRoute, type AircraftPhoto, type FlightRoute } from "../services/aircraft";
import { haversineKm } from "../lib/eta";
import { formatAltitude, formatSpeed } from "../lib/format";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface Props {
  aircraft: Aircraft[];
}

interface EnrichedItem {
  ac: Aircraft;
  distKm: number;
  photo?: AircraftPhoto;
  route?: FlightRoute;
}

export default function OverheadModal({ aircraft }: Props) {
  const open = useSkytraceStore((s) => s.overheadOpen);
  const setOpen = useSkytraceStore((s) => s.setOverheadOpen);
  const userLocation = useSkytraceStore((s) => s.userLocation);
  const setUserLocation = useSkytraceStore((s) => s.setUserLocation);
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const setView3D = useSkytraceStore((s) => s.setView3D);
  const flyTo = useSkytraceStore((s) => s.flyTo);
  const units = useSkytraceStore((s) => s.units);

  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [metaMap, setMetaMap] = useState<
    Record<string, { photo?: AircraftPhoto; route?: FlightRoute }>
  >({});

  const locate = () => {
    if (!navigator.geolocation) {
      setLocError("Your browser does not support GPS location.");
      return;
    }
    setLocLoading(true);
    setLocError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        setUserLocation(coords);
        flyTo(coords, 8.2);
        setLocLoading(false);
      },
      (err) => {
        setLocError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Allow location access in your browser bar to see flights overhead."
            : "Could not determine your location right now."
        );
        setLocLoading(false);
      },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (open && !userLocation && !locLoading) {
      locate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const closest = useMemo<EnrichedItem[]>(() => {
    if (!userLocation) return [];
    const [ulon, ulat] = userLocation;
    const ranked: EnrichedItem[] = [];
    for (const ac of aircraft) {
      if (ac.latitude === null || ac.longitude === null) continue;
      // Fast bbox filter ~3 deg
      if (Math.abs(ac.latitude - ulat) > 3.5 || Math.abs(ac.longitude - ulon) > 4.5) continue;
      const distKm = haversineKm(ulat, ulon, ac.latitude, ac.longitude);
      ranked.push({
        ac,
        distKm,
        photo: metaMap[ac.icao24]?.photo,
        route: metaMap[ac.icao24]?.route,
      });
    }
    ranked.sort((a, b) => a.distKm - b.distKm);
    return ranked.slice(0, 5);
  }, [aircraft, userLocation, metaMap]);

  useEffect(() => {
    if (!open || closest.length === 0) return;
    let cancelled = false;
    closest.forEach(({ ac }) => {
      if (metaMap[ac.icao24]) return;
      Promise.all([getAircraftPhoto(ac.icao24), getAircraftRoute(ac.icao24)])
        .then(([photo, route]) => {
          if (cancelled) return;
          setMetaMap((prev) => ({
            ...prev,
            [ac.icao24]: { photo, route: route.found ? route : undefined },
          }));
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, closest.map((c) => c.ac.icao24).join(",")]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 pb-[56px] sm:p-4 sm:pb-4 md:pl-16">
      <div className="hud-panel rounded-t-2xl sm:rounded-2xl w-full max-w-xl max-h-[84vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300">
              <Navigation size={17} />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-white">
                What's Flying Over Me Right Now?
              </h2>
              <p className="text-[10.5px] text-slate-400">
                5 closest live aircraft detected by free ADS-B receivers near you
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={locate}
              title="Refresh my GPS location"
              className="p-2 rounded-lg text-slate-400 hover:text-emerald-300 hover:bg-slate-800 transition"
            >
              <RefreshCw size={14} className={locLoading ? "animate-spin" : ""} />
            </button>
            <button
              onClick={() => setOpen(false)}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto hud-scrollbar space-y-3">
          {locError && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-[11.5px] text-amber-200 flex items-start gap-2">
              <MapPin size={15} className="shrink-0 mt-0.5" />
              <div>
                <div>{locError}</div>
                <button
                  onClick={locate}
                  className="mt-1.5 text-[10.5px] font-semibold text-sky-300 hover:underline"
                >
                  Try again
                </button>
              </div>
            </div>
          )}

          {locLoading && (
            <div className="py-8 text-center text-[11.5px] font-mono-tech text-slate-400">
              Finding your location and scanning the sky overhead...
            </div>
          )}

          {!locLoading && userLocation && closest.length === 0 && (
            <div className="py-8 text-center text-[11.5px] text-slate-400">
              No live aircraft currently detected within ~350 km of your position.
            </div>
          )}

          {closest.map(({ ac, distKm, photo, route }) => (
            <div
              key={ac.icao24}
              className="rounded-xl border border-slate-800 bg-slate-900/45 hover:border-sky-500/40 p-3 flex items-center gap-3 transition"
            >
              {/* Real Photo Thumbnail */}
              <div className="w-20 h-14 rounded-lg overflow-hidden bg-[#070d18] border border-slate-800 shrink-0 flex items-center justify-center">
                {photo?.found && photo.thumbnail_url ? (
                  <img
                    src={photo.thumbnail_url}
                    alt={ac.callsign || ac.icao24}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Plane size={18} className="text-slate-600" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech font-bold text-[13px] text-white truncate">
                    {ac.callsign || ac.icao24.toUpperCase()}
                  </span>
                  <span className="text-[10px] font-mono-tech font-bold text-emerald-300 shrink-0">
                    {distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`}
                  </span>
                </div>
                <div className="text-[10.5px] text-slate-300 truncate">
                  {route?.airline || ac.metadata?.operator || ac.origin_country}
                  {route?.origin?.iata && route?.destination?.iata
                    ? ` · ${route.origin.iata} → ${route.destination.iata}`
                    : ""}
                </div>
                <div className="flex items-center gap-3 mt-1 text-[10px] font-mono-tech text-slate-400">
                  <span>{formatAltitude(ac.baro_altitude, units)}</span>
                  <span>{formatSpeed(ac.velocity, units)}</span>
                  {ac.metadata?.aircraft_model && (
                    <span className="truncate hidden sm:inline">
                      {ac.metadata.aircraft_model}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1 shrink-0">
                <button
                  onClick={() => {
                    setSelectedIcao(ac.icao24);
                    if (ac.longitude !== null && ac.latitude !== null) {
                      flyTo([ac.longitude, ac.latitude], 7.8);
                    }
                    setOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[10px] font-semibold hover:bg-sky-500/30 transition"
                >
                  Track
                </button>
                <button
                  onClick={() => {
                    setSelectedIcao(ac.icao24);
                    setView3D(true);
                    setOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-violet-500/18 border border-violet-400/35 text-violet-200 text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-violet-500/28 transition"
                >
                  <Box size={10} /> 3D
                </button>
              </div>
            </div>
          ))}

          {userLocation && (
            <div className="text-[9.5px] font-mono-tech text-slate-500 text-center pt-1">
              Your location stays in your browser only · {userLocation[1].toFixed(3)}°N,{" "}
              {userLocation[0].toFixed(3)}°E
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
