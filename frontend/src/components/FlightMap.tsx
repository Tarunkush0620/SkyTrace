import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { Compass, Layers, LocateFixed, Minus, Plus } from "lucide-react";
import type { Aircraft, MapStyleId } from "../types/aircraft";
import {
  CATEGORY_META,
  MAP_STYLES,
  formatAltitude,
  formatSpeed,
} from "../lib/format";
import {
  ALTITUDE_COLORS,
  getAltitudeColor,
  registerAircraftIcons,
} from "../lib/mapIcons";
import { getAircraftTrack, getAirports, type AirportInfo } from "../services/aircraft";
import { useSkytraceStore } from "../store/useSkytraceStore";

// Required for MapLibre GL JS v6 with Vite so tile/GeoJSON workers resolve properly
maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface Props {
  aircraft: Aircraft[];
}

function resolveSpriteId(ac: Aircraft): string {
  const acType = ac.aircraft_type || ac.classification;
  if (ac.classification_source === "verified_metadata" && acType !== "unknown") {
    return `ac-${acType}`;
  }
  // Show distinct silhouettes for special ADS-B emitter categories (extended=1)
  if (
    acType === "helicopter" ||
    acType === "uav" ||
    acType === "glider" ||
    acType === "lighter_than_air" ||
    acType === "high_performance" ||
    acType === "space"
  ) {
    return `ac-${acType}`;
  }
  if (ac.on_ground || ac.baro_altitude === null || ac.baro_altitude < 915) {
    return "ac-alt-gnd";
  }
  const ft = ac.baro_altitude * 3.28084;
  if (ft < 15000) return "ac-alt-low";
  if (ft < 28000) return "ac-alt-mid";
  if (ft < 36000) return "ac-alt-high";
  return "ac-alt-super";
}

function projectPosition(
  lat: number,
  lon: number,
  velocityMps: number | null,
  headingDeg: number | null,
  elapsedSec: number
): [number, number] {
  if (!velocityMps || velocityMps < 8 || headingDeg === null || elapsedSec <= 0) {
    return [lon, lat];
  }
  // Cap extrapolation to 120s so planes never overshoot if a poll delays
  const dt = Math.min(120, elapsedSec);
  const distM = velocityMps * dt;
  const earthR = 6371000;
  const brng = (headingDeg * Math.PI) / 180;
  const lat1 = (lat * Math.PI) / 180;
  const lon1 = (lon * Math.PI) / 180;
  const ang = distM / earthR;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(ang) +
      Math.cos(lat1) * Math.sin(ang) * Math.cos(brng)
  );
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(ang) * Math.cos(lat1),
      Math.cos(ang) - Math.sin(lat1) * Math.sin(lat2)
    );
  return [(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI];
}

export default function FlightMap({ aircraft }: Props) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const aircraftRef = useRef<Aircraft[]>(aircraft);
  const snapshotTimeRef = useRef<number>(Date.now());
  const loadedStyleRef = useRef<MapStyleId>("dark");
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);

  const selectedIcao = useSkytraceStore((s) => s.selectedIcao);
  const setSelectedIcao = useSkytraceStore((s) => s.setSelectedIcao);
  const showTrail = useSkytraceStore((s) => s.showTrail);
  const showFlightsDrawer = useSkytraceStore((s) => s.showFlightsDrawer);
  const followSelected = useSkytraceStore((s) => s.followSelected);
  const flyTarget = useSkytraceStore((s) => s.flyTarget);
  const mapStyle = useSkytraceStore((s) => s.mapStyle);
  const setMapStyle = useSkytraceStore((s) => s.setMapStyle);
  const setSelectedAirportCode = useSkytraceStore((s) => s.setSelectedAirportCode);
  const userLocation = useSkytraceStore((s) => s.userLocation);
  const units = useSkytraceStore((s) => s.units);

  const unitsRef = useRef(units);
  const selectedIcaoRef = useRef(selectedIcao);
  const airportsRef = useRef<AirportInfo[]>([]);
  const userLocRef = useRef<[number, number] | null>(userLocation);

  useEffect(() => {
    unitsRef.current = units;
  }, [units]);

  useEffect(() => {
    selectedIcaoRef.current = selectedIcao;
  }, [selectedIcao]);

  useEffect(() => {
    userLocRef.current = userLocation;
    const map = mapRef.current;
    const src = map?.getSource("user-location") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: "FeatureCollection",
      features: userLocation
        ? [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: userLocation },
              properties: {},
            },
          ]
        : [],
    });
  }, [userLocation]);

  useEffect(() => {
    getAirports()
      .then((list) => {
        airportsRef.current = list;
        const map = mapRef.current;
        const src = map?.getSource("airports") as maplibregl.GeoJSONSource | undefined;
        if (src) {
          src.setData({
            type: "FeatureCollection",
            features: list.map((ap) => ({
              type: "Feature" as const,
              geometry: { type: "Point" as const, coordinates: [ap.lon, ap.lat] },
              properties: { icao: ap.icao, iata: ap.iata, name: ap.name },
            })),
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    aircraftRef.current = aircraft;
    snapshotTimeRef.current = Date.now();
  }, [aircraft]);

  const setupLayers = (map: maplibregl.Map) => {
    registerAircraftIcons(map);

    if (!map.getSource("flight-trail")) {
      map.addSource("flight-trail", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
    }

    if (!map.getSource("aircraft")) {
      map.addSource("aircraft", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
    }

    if (!map.getSource("selected-ring")) {
      map.addSource("selected-ring", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
    }

    if (!map.getSource("airports")) {
      map.addSource("airports", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: airportsRef.current.map((ap) => ({
            type: "Feature" as const,
            geometry: { type: "Point" as const, coordinates: [ap.lon, ap.lat] },
            properties: { icao: ap.icao, iata: ap.iata, name: ap.name },
          })),
        },
      });
    }

    if (!map.getSource("user-location")) {
      map.addSource("user-location", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: userLocRef.current
            ? [
                {
                  type: "Feature",
                  geometry: { type: "Point", coordinates: userLocRef.current },
                  properties: {},
                },
              ]
            : [],
        },
      });
    }

    if (!map.getLayer("airport-dots")) {
      map.addLayer({
        id: "airport-dots",
        type: "circle",
        source: "airports",
        minzoom: 3.4,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 3.4, 2.5, 6, 4.2, 10, 5.5],
          "circle-color": "rgba(34, 211, 238, 0.25)",
          "circle-stroke-color": "#22d3ee",
          "circle-stroke-width": 1.3,
        },
      });
    }

    if (!map.getLayer("airport-labels")) {
      map.addLayer({
        id: "airport-labels",
        type: "symbol",
        source: "airports",
        minzoom: 4.5,
        layout: {
          "text-field": ["get", "iata"],
          "text-font": ["Open Sans Regular", "Noto Sans Regular"],
          "text-size": 9.5,
          "text-offset": [0, 0.9],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": "#67e8f9",
          "text-halo-color": "#05090f",
          "text-halo-width": 1.4,
          "text-opacity": 0.85,
        },
      });
    }

    if (!map.getLayer("user-location-ring")) {
      map.addLayer({
        id: "user-location-ring",
        type: "circle",
        source: "user-location",
        paint: {
          "circle-radius": 12,
          "circle-color": "rgba(16, 185, 129, 0.22)",
          "circle-stroke-color": "#34d399",
          "circle-stroke-width": 2,
        },
      });
    }

    if (!map.getLayer("user-location-dot")) {
      map.addLayer({
        id: "user-location-dot",
        type: "circle",
        source: "user-location",
        paint: {
          "circle-radius": 4.5,
          "circle-color": "#10b981",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.5,
        },
      });
    }

    if (!map.getLayer("flight-trail-glow")) {
      map.addLayer({
        id: "flight-trail-glow",
        type: "line",
        source: "flight-trail",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#38bdf8",
          "line-width": 8,
          "line-opacity": 0.24,
          "line-blur": 4,
        },
      });
    }

    if (!map.getLayer("flight-trail-line")) {
      map.addLayer({
        id: "flight-trail-line",
        type: "line",
        source: "flight-trail",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#bae6fd",
          "line-width": 2.4,
          "line-opacity": 0.95,
          "line-dasharray": [2.2, 1.4],
        },
      });
    }

    if (!map.getLayer("selected-aircraft-halo")) {
      map.addLayer({
        id: "selected-aircraft-halo",
        type: "circle",
        source: "selected-ring",
        paint: {
          "circle-radius": 22,
          "circle-color": "rgba(56, 189, 248, 0.16)",
          "circle-stroke-color": "#7dd3fc",
          "circle-stroke-width": 2,
          "circle-stroke-opacity": 0.95,
        },
      });
    }

    if (!map.getLayer("aircraft-symbols")) {
      map.addLayer({
        id: "aircraft-symbols",
        type: "symbol",
        source: "aircraft",
        layout: {
          "icon-image": ["get", "sprite"],
          // Zoom-adaptive sleek scaling so Europe / US hubs stay crisp & readable
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1,
            0.28,
            2.5,
            0.36,
            4,
            0.52,
            6,
            0.74,
            8.5,
            0.96,
            12,
            1.24,
          ],
          "icon-rotate": ["coalesce", ["get", "heading"], 0],
          "icon-rotation-alignment": "map",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
        paint: {
          "icon-opacity": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1.5,
            0.78,
            4,
            0.92,
            6,
            1.0,
          ],
        },
      });
    }

    if (!map.getLayer("aircraft-labels")) {
      map.addLayer({
        id: "aircraft-labels",
        type: "symbol",
        source: "aircraft",
        minzoom: 5.5,
        layout: {
          "text-field": ["coalesce", ["get", "callsign"], ["get", "icao24"]],
          "text-font": ["Open Sans Regular", "Noto Sans Regular"],
          "text-size": 10,
          "text-offset": [0, 1.85],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": "#e2e8f0",
          "text-halo-color": "#05090f",
          "text-halo-width": 1.6,
          "text-opacity": 0.9,
        },
      });
    }
  };

  const syncAircraftSource = (map: maplibregl.Map) => {
    const src = map.getSource("aircraft") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const elapsedSec = Math.max(0, (Date.now() - snapshotTimeRef.current) / 1000);
    let selCoords: [number, number] | null = null;

    const features = aircraftRef.current
      .filter((a) => a.longitude !== null && a.latitude !== null)
      .map((a) => {
        const coords: [number, number] = a.on_ground
          ? [a.longitude!, a.latitude!]
          : projectPosition(
              a.latitude!,
              a.longitude!,
              a.velocity,
              a.true_track ?? null,
              elapsedSec
            );
        if (selectedIcaoRef.current && a.icao24 === selectedIcaoRef.current) {
          selCoords = coords;
        }
        return {
          type: "Feature" as const,
          geometry: {
            type: "Point" as const,
            coordinates: coords,
          },
          properties: {
            icao24: a.icao24,
            callsign: a.callsign || a.icao24.toUpperCase(),
            heading: a.true_track ?? 0,
            sprite: resolveSpriteId(a),
          },
        };
      });

    src.setData({ type: "FeatureCollection", features });

    const ringSrc = map.getSource("selected-ring") as maplibregl.GeoJSONSource | undefined;
    if (ringSrc) {
      ringSrc.setData({
        type: "FeatureCollection",
        features: selCoords
          ? [
              {
                type: "Feature",
                geometry: { type: "Point", coordinates: selCoords },
                properties: {},
              },
            ]
          : [],
      });
    }
  };

  useEffect(() => {
    if (!mapContainer.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLES[mapStyle].url,
      center: [62.0, 26.5],
      zoom: 2.9,
      minZoom: 1.2,
      maxZoom: 16,
      attributionControl: { compact: true },
    });

    loadedStyleRef.current = mapStyle;

    popupRef.current = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 14,
    });

    const onStyleLoad = () => {
      setupLayers(map);
      syncAircraftSource(map);
    };

    map.on("error", (err) => {
      console.warn("[SKYTRACE MapLibre]", err.error?.message || err);
    });

    map.on("style.load", onStyleLoad);
    map.on("load", () => {
      setupLayers(map);
      syncAircraftSource(map);
    });

    map.on("click", "aircraft-symbols", (e: maplibregl.MapLayerMouseEvent) => {
      const feat = e.features?.[0];
      const icao = feat?.properties?.icao24;
      if (icao) setSelectedIcao(String(icao));
    });

    map.on("click", "airport-dots", (e: maplibregl.MapLayerMouseEvent) => {
      const feat = e.features?.[0];
      const icao = feat?.properties?.icao;
      if (icao) setSelectedAirportCode(String(icao));
    });

    map.on("mouseenter", "airport-dots", (e: maplibregl.MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = "pointer";
      const feat = e.features?.[0];
      if (!feat || feat.geometry.type !== "Point") return;
      const [lon, lat] = feat.geometry.coordinates as [number, number];
      popupRef.current
        ?.setLngLat([lon, lat])
        .setHTML(
          `<div style="line-height:1.3;">
            <strong style="color:#67e8f9;">${feat.properties?.iata || ""}</strong>
            <span style="color:#94a3b8;font-size:10px;"> · ${feat.properties?.icao || ""}</span>
            <div style="color:#e2e8f0;font-size:10px;margin-top:2px;">${feat.properties?.name || "Airport"}</div>
            <div style="color:#64748b;font-size:9px;margin-top:2px;">Click for live departures, arrivals & weather</div>
          </div>`
        )
        .addTo(map);
    });

    map.on("mouseleave", "airport-dots", () => {
      map.getCanvas().style.cursor = "";
      popupRef.current?.remove();
    });

    map.on("mouseenter", "aircraft-symbols", (e: maplibregl.MapLayerMouseEvent) => {
      map.getCanvas().style.cursor = "pointer";
      const feat = e.features?.[0];
      if (!feat) return;
      const icao = String(feat.properties?.icao24 || "");
      const ac = aircraftRef.current.find((item) => item.icao24 === icao);
      if (!ac || ac.longitude === null || ac.latitude === null) return;

      const acType = ac.aircraft_type || ac.classification || "unknown";
      const typeMeta = CATEGORY_META[acType] || CATEGORY_META.unknown;
      const dotColor =
        ac.classification_source === "verified_metadata" ||
        acType === "helicopter" ||
        acType === "uav" ||
        acType === "glider" ||
        acType === "high_performance"
          ? typeMeta.color
          : getAltitudeColor(ac.baro_altitude, ac.on_ground);
      const label =
        acType !== "unknown"
          ? typeMeta.label.toUpperCase()
          : ac.on_ground
            ? "GROUND"
            : "UNVERIFIED";
      const routeLine =
        ac.metadata?.route_origin && ac.metadata?.route_dest
          ? `<div style="color:#94a3b8;font-size:10px;margin-top:2px;">${ac.metadata.route_origin} → ${ac.metadata.route_dest}</div>`
          : ac.metadata?.operator
            ? `<div style="color:#94a3b8;font-size:10px;margin-top:2px;">${ac.metadata.operator}</div>`
            : "";

      popupRef.current
        ?.setLngLat([ac.longitude, ac.latitude])
        .setHTML(
          `<div style="line-height:1.35;">
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="display:inline-block;width:7px;height:7px;border-radius:99px;background:${dotColor};"></span>
              <strong style="color:#f8fafc;">${ac.callsign || ac.icao24.toUpperCase()}</strong>
              <span style="color:#64748b;font-size:9px;">${label}</span>
            </div>
            <div style="color:#bae6fd;font-size:10px;margin-top:2px;">
              ${formatAltitude(ac.baro_altitude, unitsRef.current)} · ${formatSpeed(ac.velocity, unitsRef.current)}
            </div>
            ${routeLine}
          </div>`
        )
        .addTo(map);
    });

    map.on("mouseleave", "aircraft-symbols", () => {
      map.getCanvas().style.cursor = "";
      popupRef.current?.remove();
    });

    map.on("click", (e: maplibregl.MapMouseEvent) => {
      const features = map.queryRenderedFeatures(e.point, {
        layers: map.getLayer("aircraft-symbols") ? ["aircraft-symbols"] : [],
      });
      if (features.length === 0) popupRef.current?.remove();
    });

    mapRef.current = map;

    return () => {
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || loadedStyleRef.current === mapStyle) return;
    loadedStyleRef.current = mapStyle;
    map.setStyle(MAP_STYLES[mapStyle].url);
  }, [mapStyle]);

  // Smooth FR24-style dead-reckoning gliding every 1.5s between server polls
  useEffect(() => {
    const timer = window.setInterval(() => {
      const map = mapRef.current;
      if (!map || !map.getSource("aircraft") || aircraftRef.current.length === 0) return;
      syncAircraftSource(map);
    }, 1500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource("aircraft")) return;
    syncAircraftSource(map);

    if (followSelected && selectedIcao) {
      const ac = aircraft.find((a) => a.icao24 === selectedIcao);
      if (ac && ac.longitude !== null && ac.latitude !== null) {
        map.easeTo({ center: [ac.longitude, ac.latitude], duration: 900 });
      }
    }
  }, [aircraft, selectedIcao, followSelected]);

  useEffect(() => {
    const map = mapRef.current;
    const clearTrail = () => {
      const src = map?.getSource("flight-trail") as maplibregl.GeoJSONSource | undefined;
      src?.setData({ type: "FeatureCollection", features: [] });
    };

    if (!map || !selectedIcao || !showTrail) {
      clearTrail();
      return;
    }

    let cancelled = false;
    const loadTrail = async () => {
      try {
        const track = await getAircraftTrack(selectedIcao);
        if (cancelled) return;
        const m = mapRef.current;
        if (!m || !m.getSource("flight-trail")) return;
        const src = m.getSource("flight-trail") as maplibregl.GeoJSONSource | undefined;
        if (!src) return;
        if (track.geojson.geometry.coordinates.length >= 2) {
          src.setData({ type: "FeatureCollection", features: [track.geojson] });
        } else {
          clearTrail();
        }
      } catch {
        clearTrail();
      }
    };

    loadTrail();
    const timer = window.setInterval(loadTrail, 6000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [selectedIcao, showTrail, mapStyle]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    map.flyTo({
      center: flyTarget.center,
      zoom: flyTarget.zoom,
      duration: 1200,
      essential: true,
    });
  }, [flyTarget]);

  const legendItems = [
    { label: "GND", color: ALTITUDE_COLORS.gnd },
    { label: "3k–15k", color: ALTITUDE_COLORS.low },
    { label: "15k–28k", color: ALTITUDE_COLORS.mid },
    { label: "28k–36k", color: ALTITUDE_COLORS.high },
    { label: "FL360+", color: ALTITUDE_COLORS.super },
  ];

  return (
    <div className="relative w-full h-full">
      <div ref={mapContainer} className="w-full h-full" />

      {/* Subtle tactical edge vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 62%, rgba(3, 6, 12, 0.56) 100%)",
        }}
      />

      {/* Compact Altitude Radar Legend */}
      <div
        className={`fixed bottom-1.5 z-10 pointer-events-none hidden sm:flex items-center gap-2.5 hud-panel rounded-full px-3 py-1 transition-all duration-300 ${
          selectedIcao ? "left-[404px]" : "left-[68px]"
        }`}
      >
        <span className="text-[8px] font-mono-tech tracking-widest text-slate-500 uppercase">
          ALT
        </span>
        {legendItems.map((item) => (
          <div key={item.label} className="flex items-center gap-1">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            <span className="text-[8.5px] font-mono-tech text-slate-300">
              {item.label}
            </span>
          </div>
        ))}
      </div>

      {/* Floating Map Controls — top-right sky corner on mobile, shifts left of Flights Drawer on desktop */}
      <div
        className={`fixed z-20 flex flex-col items-end gap-2 transition-all duration-300 top-[92px] right-2.5 md:top-auto md:bottom-8 ${
          showFlightsDrawer ? "md:right-[336px]" : "md:right-3"
        }`}
      >
        {styleMenuOpen && (
          <div className="hud-panel rounded-xl p-1.5 flex flex-col gap-1 min-w-[148px]">
            {(Object.keys(MAP_STYLES) as MapStyleId[]).map((id) => (
              <button
                key={id}
                onClick={() => {
                  setMapStyle(id);
                  setStyleMenuOpen(false);
                }}
                className={`text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition ${
                  mapStyle === id
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/35"
                    : "text-slate-300 hover:bg-slate-800/80 border border-transparent"
                }`}
              >
                {MAP_STYLES[id].label}
              </button>
            ))}
          </div>
        )}

        <div className="hud-panel rounded-xl p-1 flex flex-col gap-0.5">
          <button
            onClick={() => setStyleMenuOpen((v) => !v)}
            title="Switch Map Style"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-sky-300 hover:bg-slate-800/80 transition"
          >
            <Layers size={14} />
          </button>
          <button
            onClick={() =>
              mapRef.current?.flyTo({ center: [78.8, 21.8], zoom: 4.5, duration: 900 })
            }
            title="Center on India"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-sky-300 hover:bg-slate-800/80 transition"
          >
            <LocateFixed size={14} />
          </button>
          <button
            onClick={() => mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 600 })}
            title="Reset North"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-sky-300 hover:bg-slate-800/80 transition"
          >
            <Compass size={14} />
          </button>
          <div className="h-px bg-slate-800 mx-1 my-0.5" />
          <button
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            title="Zoom In"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/80 transition"
          >
            <Plus size={14} />
          </button>
          <button
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            title="Zoom Out"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800/80 transition"
          >
            <Minus size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
