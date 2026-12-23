import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Box, Building2, Globe, Moon, X } from "lucide-react";
import type { Aircraft } from "../types/aircraft";
import { API_URL } from "../services/aircraft";
import {
  CATEGORY_META,
  formatAltitude,
  formatCoords,
  formatHeading,
  formatSpeed,
  formatVerticalRate,
} from "../lib/format";
import { useSkytraceStore } from "../store/useSkytraceStore";

interface Props {
  aircraft: Aircraft;
  onClose: () => void;
}

type CamPreset = "chase" | "side" | "top" | "wing";
type GroundTheme = "dark" | "satellite";

interface Livery {
  name: string;
  body: string;
  belly: string;
  tail: string;
  tailAccent: string;
  engine: string;
  winglet: string;
  stripe: string;
  titleColor: string;
}

const AIRLINE_LIVERIES: Record<string, Livery> = {
  TKJ: { name: "TURKISH", body: "#f8fafc", belly: "#e2e8f0", tail: "#c8102e", tailAccent: "#ffffff", engine: "#f8fafc", winglet: "#c8102e", stripe: "#c8102e", titleColor: "#0f172a" },
  THY: { name: "TURKISH", body: "#f8fafc", belly: "#e2e8f0", tail: "#c8102e", tailAccent: "#ffffff", engine: "#f8fafc", winglet: "#c8102e", stripe: "#c8102e", titleColor: "#0f172a" },
  ELY: { name: "EL AL", body: "#f8fafc", belly: "#e2e8f0", tail: "#ffffff", tailAccent: "#0038a8", engine: "#f8fafc", winglet: "#0038a8", stripe: "#0038a8", titleColor: "#0038a8" },
  IGO: { name: "IndiGo", body: "#f8fafc", belly: "#e2e8f0", tail: "#1b2c8c", tailAccent: "#4f7df3", engine: "#1b2c8c", winglet: "#1b2c8c", stripe: "#1b2c8c", titleColor: "#1b2c8c" },
  AIC: { name: "AIR INDIA", body: "#faf7f2", belly: "#9e1b32", tail: "#7e1237", tailAccent: "#f59e0b", engine: "#9e1b32", winglet: "#7e1237", stripe: "#f59e0b", titleColor: "#9e1b32" },
  AXB: { name: "EXPRESS", body: "#f8fafc", belly: "#1e3a8a", tail: "#ea580c", tailAccent: "#facc15", engine: "#ea580c", winglet: "#ea580c", stripe: "#1e3a8a", titleColor: "#ea580c" },
  SEJ: { name: "SpiceJet", body: "#f8fafc", belly: "#dc2626", tail: "#dc2626", tailAccent: "#facc15", engine: "#dc2626", winglet: "#dc2626", stripe: "#facc15", titleColor: "#dc2626" },
  AKJ: { name: "Akasa Air", body: "#f8fafc", belly: "#581c87", tail: "#f97316", tailAccent: "#581c87", engine: "#f97316", winglet: "#f97316", stripe: "#581c87", titleColor: "#f97316" },
  UAE: { name: "Emirates", body: "#faf8f4", belly: "#e2e8f0", tail: "#c8102e", tailAccent: "#16a34a", engine: "#f8fafc", winglet: "#c8102e", stripe: "#ca8a04", titleColor: "#b45309" },
  ETD: { name: "ETIHAD", body: "#f4efe6", belly: "#d6cfc2", tail: "#7c5c38", tailAccent: "#d4af37", engine: "#7c5c38", winglet: "#7c5c38", stripe: "#d4af37", titleColor: "#7c5c38" },
  FDB: { name: "flydubai", body: "#f8fafc", belly: "#0284c7", tail: "#0284c7", tailAccent: "#f97316", engine: "#0284c7", winglet: "#f97316", stripe: "#f97316", titleColor: "#0284c7" },
  QTR: { name: "QATAR", body: "#e8ecef", belly: "#cfd6dc", tail: "#5c0632", tailAccent: "#d4d8dd", engine: "#5c0632", winglet: "#5c0632", stripe: "#5c0632", titleColor: "#5c0632" },
  SIA: { name: "SINGAPORE", body: "#f8fafc", belly: "#e2e8f0", tail: "#002664", tailAccent: "#f5a623", engine: "#002664", winglet: "#002664", stripe: "#f5a623", titleColor: "#002664" },
  BAW: { name: "BRITISH AIRWAYS", body: "#f8fafc", belly: "#0b2265", tail: "#0b2265", tailAccent: "#e31837", engine: "#0b2265", winglet: "#e31837", stripe: "#e31837", titleColor: "#0b2265" },
  DLH: { name: "Lufthansa", body: "#f8fafc", belly: "#e2e8f0", tail: "#05164d", tailAccent: "#f9b000", engine: "#05164d", winglet: "#05164d", stripe: "#f9b000", titleColor: "#05164d" },
  AFR: { name: "AIR FRANCE", body: "#f8fafc", belly: "#e2e8f0", tail: "#002157", tailAccent: "#ff0000", engine: "#f8fafc", winglet: "#ff0000", stripe: "#ff0000", titleColor: "#002157" },
  KLM: { name: "KLM", body: "#f8fafc", belly: "#e2e8f0", tail: "#00a1de", tailAccent: "#003087", engine: "#00a1de", winglet: "#00a1de", stripe: "#003087", titleColor: "#00a1de" },
  AAL: { name: "American", body: "#dde3ea", belly: "#cbd5e1", tail: "#1d4ed8", tailAccent: "#dc2626", engine: "#cbd5e1", winglet: "#dc2626", stripe: "#dc2626", titleColor: "#1e3a8a" },
  DAL: { name: "DELTA", body: "#f8fafc", belly: "#0b1f4d", tail: "#c8102e", tailAccent: "#0b1f4d", engine: "#0b1f4d", winglet: "#c8102e", stripe: "#c8102e", titleColor: "#0b1f4d" },
  UAL: { name: "UNITED", body: "#f8fafc", belly: "#cbd5e1", tail: "#1d4ed8", tailAccent: "#38bdf8", engine: "#1e40af", winglet: "#1d4ed8", stripe: "#0284c7", titleColor: "#1e3a8a" },
  SWA: { name: "Southwest", body: "#1e40af", belly: "#1e3a8a", tail: "#f59e0b", tailAccent: "#dc2626", engine: "#1e40af", winglet: "#dc2626", stripe: "#f59e0b", titleColor: "#facc15" },
  FDX: { name: "FedEx", body: "#f8fafc", belly: "#e2e8f0", tail: "#4d148c", tailAccent: "#ff6600", engine: "#4d148c", winglet: "#ff6600", stripe: "#ff6600", titleColor: "#4d148c" },
  UPS: { name: "UPS", body: "#f8fafc", belly: "#351c15", tail: "#351c15", tailAccent: "#ffb500", engine: "#351c15", winglet: "#ffb500", stripe: "#ffb500", titleColor: "#351c15" },
  RYR: { name: "RYANAIR", body: "#f8fafc", belly: "#073590", tail: "#073590", tailAccent: "#f1c933", engine: "#073590", winglet: "#f1c933", stripe: "#f1c933", titleColor: "#073590" },
  EZY: { name: "easyJet", body: "#f8fafc", belly: "#e2e8f0", tail: "#ff6600", tailAccent: "#ffffff", engine: "#ff6600", winglet: "#ff6600", stripe: "#ff6600", titleColor: "#ff6600" },
  QFA: { name: "QANTAS", body: "#f8fafc", belly: "#e2e8f0", tail: "#e40000", tailAccent: "#ffffff", engine: "#f8fafc", winglet: "#e40000", stripe: "#e40000", titleColor: "#e40000" },
  PGT: { name: "PEGASUS", body: "#f8fafc", belly: "#e2e8f0", tail: "#facc15", tailAccent: "#1e293b", engine: "#facc15", winglet: "#facc15", stripe: "#e11d48", titleColor: "#1e293b" },
  MNB: { name: "MNG AIR", body: "#f8fafc", belly: "#0f172a", tail: "#ea580c", tailAccent: "#facc15", engine: "#0f172a", winglet: "#ea580c", stripe: "#ea580c", titleColor: "#ea580c" },
};

function resolveLivery(ac: Aircraft): Livery {
  const acType = ac.aircraft_type || ac.classification || "unknown";
  if (acType === "military") {
    return {
      name: "",
      body: "#64748b",
      belly: "#475569",
      tail: "#475569",
      tailAccent: "#e11d48",
      engine: "#334155",
      winglet: "#e11d48",
      stripe: "#e11d48",
      titleColor: "#f8fafc",
    };
  }
  const prefix = (ac.callsign || "").trim().toUpperCase().slice(0, 3);
  if (prefix in AIRLINE_LIVERIES) return AIRLINE_LIVERIES[prefix];

  const op = (ac.metadata?.operator || "").toUpperCase();
  if (op.includes("TURKISH")) return AIRLINE_LIVERIES.TKJ;
  if (op.includes("EL AL")) return AIRLINE_LIVERIES.ELY;
  if (op.includes("INDIGO")) return AIRLINE_LIVERIES.IGO;
  if (op.includes("AIR INDIA EXPRESS")) return AIRLINE_LIVERIES.AXB;
  if (op.includes("AIR INDIA")) return AIRLINE_LIVERIES.AIC;
  if (op.includes("EMIRATES")) return AIRLINE_LIVERIES.UAE;
  if (op.includes("QATAR")) return AIRLINE_LIVERIES.QTR;
  if (op.includes("ETIHAD")) return AIRLINE_LIVERIES.ETD;
  if (op.includes("UNITED")) return AIRLINE_LIVERIES.UAL;
  if (op.includes("AMERICAN")) return AIRLINE_LIVERIES.AAL;
  if (op.includes("DELTA")) return AIRLINE_LIVERIES.DAL;
  if (op.includes("SOUTHWEST")) return AIRLINE_LIVERIES.SWA;
  if (op.includes("BRITISH")) return AIRLINE_LIVERIES.BAW;
  if (op.includes("LUFTHANSA")) return AIRLINE_LIVERIES.DLH;
  if (op.includes("FEDEX")) return AIRLINE_LIVERIES.FDX;
  if (op.includes("UPS")) return AIRLINE_LIVERIES.UPS;
  if (op.includes("RYANAIR")) return AIRLINE_LIVERIES.RYR;
  if (op.includes("EASYJET")) return AIRLINE_LIVERIES.EZY;
  if (op.includes("FLYDUBAI")) return AIRLINE_LIVERIES.FDB;
  if (op.includes("SPICEJET")) return AIRLINE_LIVERIES.SEJ;
  if (op.includes("AKASA")) return AIRLINE_LIVERIES.AKJ;

  return {
    name: ac.callsign ? ac.callsign.slice(0, 3) : "",
    body: "#f8fafc",
    belly: "#dce3ed",
    tail: "#0369a1",
    tailAccent: "#38bdf8",
    engine: "#e2e8f0",
    winglet: "#0284c7",
    stripe: "#0284c7",
    titleColor: "#0369a1",
  };
}

function latLonToTileXY(lat: number, lon: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const x = ((lon + 180) / 360) * n;
  const latRad = (clampedLat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y, n };
}

const TERRAIN_GRID = 5;
const TERRAIN_TILE_PX = 256;
const PLANE_SIZE = 180;

function metersPerWorldSpan(lat: number, zoom: number): number {
  const circum = 40075016.686;
  const tileMeters = (circum * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  return tileMeters * TERRAIN_GRID;
}

function buildMapTileTexture(
  lat: number,
  lon: number,
  zoom: number,
  theme: GroundTheme,
  grid = TERRAIN_GRID
): THREE.CanvasTexture {
  const tilePx = TERRAIN_TILE_PX;
  const canvas = document.createElement("canvas");
  canvas.width = grid * tilePx;
  canvas.height = grid * tilePx;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = theme === "satellite" ? "#4e6d85" : "#070c14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const { x: fx, y: fy, n } = latLonToTileXY(lat, lon, zoom);
  const cx = Math.floor(fx);
  const cy = Math.floor(fy);
  const fracX = fx - cx;
  const fracY = fy - cy;
  const half = Math.floor(grid / 2);

  // Offset draw so aircraft's exact (lat, lon) lands precisely at texture center (0.5, 0.5)!
  const shiftX = (0.5 - fracX) * tilePx;
  const shiftY = (0.5 - fracY) * tilePx;

  for (let dy = -half - 1; dy <= half + 1; dy++) {
    for (let dx = -half - 1; dx <= half + 1; dx++) {
      const tx = (((cx + dx) % n) + n) % n;
      const ty = cy + dy;
      if (ty < 0 || ty >= n) continue;

      const img = new Image();
      img.crossOrigin = "anonymous";
      const url =
        theme === "satellite"
          ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${tx}`
          : `https://a.basemaps.cartocdn.com/dark_all/${zoom}/${tx}/${ty}.png`;

      // Round coordinates & overdraw by +2px so zero hairline seams ever appear between tiles!
      const gx = Math.floor((dx + half) * tilePx + shiftX);
      const gy = Math.floor((dy + half) * tilePx + shiftY);
      img.onload = () => {
        ctx.drawImage(img, gx, gy, tilePx + 2, tilePx + 2);
        texture.needsUpdate = true;
      };
      img.src = url;
    }
  }

  return texture;
}

/** Soft circular alpha feather so inner high-res terrain melts invisibly into outer horizon map. */
function buildRadialFeatherAlpha(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, half * 0.62, half, half, half * 0.98);
  g.addColorStop(0.0, "#ffffff");
  g.addColorStop(1.0, "#000000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

/** Paint a sky dome gradient matched exactly to scene fog so distant Earth melts into horizon haze. */
function buildSkyTexture(theme: GroundTheme): THREE.CanvasTexture {
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 1;
  skyCanvas.height = 256;
  const sctx = skyCanvas.getContext("2d")!;
  const grad = sctx.createLinearGradient(0, 0, 0, 256);
  if (theme === "satellite") {
    grad.addColorStop(0.0, "#072047");
    grad.addColorStop(0.28, "#164882");
    grad.addColorStop(0.45, "#4c85bd");
    grad.addColorStop(0.51, "#79a8d4");
    grad.addColorStop(0.56, "#628eb8");
    grad.addColorStop(1.0, "#1c3148");
  } else {
    grad.addColorStop(0.0, "#02060f");
    grad.addColorStop(0.35, "#071326");
    grad.addColorStop(0.50, "#0d2038");
    grad.addColorStop(0.56, "#091526");
    grad.addColorStop(1.0, "#040810");
  }
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 1, 256);
  const tex = new THREE.CanvasTexture(skyCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft procedural cloud puff texture for high-altitude volumetric depth. */
function buildCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  g.addColorStop(0.0, "rgba(255, 255, 255, 0.55)");
  g.addColorStop(0.45, "rgba(241, 245, 249, 0.25)");
  g.addColorStop(1.0, "rgba(241, 245, 249, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Fetch real AWS Terrarium DEM elevation tiles via our CORS-safe backend proxy
 * and displace the 3D terrain PlaneGeometry vertices with authentic real-world height!
 */
async function applyRealElevation(
  lat: number,
  lon: number,
  zoom: number,
  geo: THREE.PlaneGeometry,
  onHeightSampler: (sampler: (wx: number, wz: number) => number) => void
) {
  const segs = 96;
  const grid = 3;
  const tilePx = 256;
  const demCanvas = document.createElement("canvas");
  demCanvas.width = grid * tilePx;
  demCanvas.height = grid * tilePx;
  const dctx = demCanvas.getContext("2d", { willReadFrequently: true });
  if (!dctx) return;

  const { x: fx, y: fy, n } = latLonToTileXY(lat, lon, zoom);
  const cx = Math.floor(fx);
  const cy = Math.floor(fy);
  const fracX = fx - cx;
  const fracY = fy - cy;
  const half = Math.floor(grid / 2);
  const shiftX = (0.5 - fracX) * tilePx;
  const shiftY = (0.5 - fracY) * tilePx;

  const loadTile = (dx: number, dy: number) =>
    new Promise<void>((resolve) => {
      const tx = (((cx + dx) % n) + n) % n;
      const ty = cy + dy;
      if (ty < 0 || ty >= n) return resolve();
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        dctx.drawImage(img, (dx + half) * tilePx + shiftX, (dy + half) * tilePx + shiftY, tilePx, tilePx);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = `${API_URL}/api/3d/elevation/${zoom}/${tx}/${ty}.png`;
    });

  const tasks: Promise<void>[] = [];
  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) tasks.push(loadTile(dx, dy));
  }
  await Promise.all(tasks);

  let pixels: Uint8ClampedArray;
  try {
    pixels = dctx.getImageData(0, 0, demCanvas.width, demCanvas.height).data;
  } catch {
    return;
  }

  const getElevMeters = (u: number, v: number) => {
    const px = Math.max(0, Math.min(demCanvas.width - 1, Math.floor(u * demCanvas.width)));
    const py = Math.max(0, Math.min(demCanvas.height - 1, Math.floor(v * demCanvas.height)));
    const idx = (py * demCanvas.width + px) * 4;
    const r = pixels[idx];
    const g = pixels[idx + 1];
    const b = pixels[idx + 2];
    const raw = r * 256 + g + b / 256 - 32768;
    return Number.isFinite(raw) ? raw : 0;
  };

  // Normalize terrain base to aircraft center elevation so buildings & ring sit cleanly near y = 0..4!
  const centerElev = getElevMeters(0.5, 0.5);
  const vScale = 0.0042; // Dramatic yet realistic 3D relief scale
  const clampRelief = (e: number) => Math.max(-2.2, Math.min(6.8, (e - centerElev) * vScale));

  const getTaperedRelief = (x: number, z: number) => {
    const u = 0.5 + (x / PLANE_SIZE) * (5 / 3);
    const v = 0.5 + (z / PLANE_SIZE) * (5 / 3);
    const distNorm = Math.min(1, Math.hypot(x, z) / (PLANE_SIZE * 0.48));
    const edgeFade = distNorm > 0.65 ? Math.max(0, 1 - (distNorm - 0.65) / 0.35) : 1;
    return clampRelief(getElevMeters(u, v)) * edgeFade;
  };

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // Taper smoothly to y=0 near outer edge so terrain merges seamlessly into outer horizon map!
    pos.setY(i, getTaperedRelief(x, z));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  void segs;

  onHeightSampler(getTaperedRelief);
}

/** Paint a rich dynamic tail-fin canvas texture with diagonal livery stripe + rudder seam. */
function buildTailTexture(livery: Livery): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d")!;

  ctx.fillStyle = livery.tail;
  ctx.fillRect(0, 0, 256, 256);

  // Diagonal swoosh accent
  ctx.fillStyle = livery.tailAccent;
  ctx.beginPath();
  ctx.moveTo(0, 195);
  ctx.quadraticCurveTo(120, 120, 256, 40);
  ctx.lineTo(256, 92);
  ctx.quadraticCurveTo(130, 175, 0, 240);
  ctx.closePath();
  ctx.fill();

  // Subtle rudder hinge seam
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(192, 0);
  ctx.lineTo(192, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Paint a crisp side livery plaque (airline name + subtle stripe) attached flush on each fuselage side. */
function buildAirlineTitleTexture(livery: Livery): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 512, 96);
  if (livery.name) {
    ctx.font = "800 54px Inter, Arial, sans-serif";
    ctx.fillStyle = livery.titleColor;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(livery.name, 16, 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSweptWingGeometry(
  span: number,
  rootChord: number,
  tipChord: number,
  sweepBack: number,
  thickness: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(span, -sweepBack);
  shape.lineTo(span, -sweepBack - tipChord);
  shape.lineTo(0, -rootChord);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.45,
    bevelSize: thickness * 0.45,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildRealisticJet(livery: Livery, isMilitary: boolean) {
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.body),
    metalness: isMilitary ? 0.48 : 0.24,
    roughness: isMilitary ? 0.4 : 0.22,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.belly),
    metalness: 0.28,
    roughness: 0.28,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.stripe),
    metalness: 0.25,
    roughness: 0.26,
  });
  const engineMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.engine),
    metalness: 0.3,
    roughness: 0.24,
  });
  const wingletMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(livery.winglet),
    metalness: 0.28,
    roughness: 0.25,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: isMilitary ? 0x525d6d : 0xdde4ee,
    metalness: 0.36,
    roughness: 0.28,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.92,
    roughness: 0.12,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.7,
    roughness: 0.34,
  });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x0b1526,
    metalness: 0.85,
    roughness: 0.14,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
  });
  const cockpitGlassMat = new THREE.MeshStandardMaterial({
    color: 0x07101f,
    metalness: 0.95,
    roughness: 0.08,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.28,
  });

  // 1. Sculpted LatheGeometry Fuselage
  const profilePts = [
    new THREE.Vector2(0.0, -5.65),
    new THREE.Vector2(0.18, -5.45),
    new THREE.Vector2(0.36, -5.06),
    new THREE.Vector2(0.51, -4.52),
    new THREE.Vector2(0.58, -3.96),
    new THREE.Vector2(0.6, -3.2),
    new THREE.Vector2(0.6, 2.2),
    new THREE.Vector2(0.57, 3.0),
    new THREE.Vector2(0.49, 3.85),
    new THREE.Vector2(0.34, 4.78),
    new THREE.Vector2(0.16, 5.5),
    new THREE.Vector2(0.055, 5.78),
    new THREE.Vector2(0.0, 5.78),
  ];
  const latheGeo = new THREE.LatheGeometry(profilePts, 40);
  latheGeo.rotateX(Math.PI / 2);
  latheGeo.scale(0.98, 1.03, 1.0);
  root.add(new THREE.Mesh(latheGeo, hullMat));

  // Painted lower belly cheatline band (runs horizontally along the ENTIRE bottom half!)
  const bellyGeo = new THREE.CylinderGeometry(0.602, 0.602, 5.5, 36, 1, true, Math.PI * 0.62, Math.PI * 0.76);
  bellyGeo.rotateX(Math.PI / 2);
  bellyGeo.scale(0.98, 1.03, 1.0);
  const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
  bellyMesh.rotation.z = Math.PI; // place along -Y belly
  bellyMesh.position.z = -0.5;
  root.add(bellyMesh);

  // Crisp colored livery side cheatlines (tucked cleanly inside cabin section!)
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.085, 6.75),
      stripeMat
    );
    line.position.set(side * 0.585, -0.04, -0.22);
    root.add(line);

    // Individual 3D flush passenger windows along BOTH sides (always crisp at every angle!)
    if (!isMilitary) {
      const winGeo = new THREE.BoxGeometry(0.02, 0.115, 0.075);
      for (let wz = -3.3; wz <= 2.7; wz += 0.22) {
        if (Math.abs(wz - 0.1) < 0.2) continue; // over-wing exit break
        const w = new THREE.Mesh(winGeo, windowMat);
        w.position.set(side * 0.582, 0.14, wz);
        root.add(w);
      }

      // Forward & aft cabin doors
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45 });
      for (const dz of [-3.55, 2.95]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.46, 0.24), doorMat);
        door.position.set(side * 0.578, 0.02, dz);
        root.add(door);
      }

      // Painted airline name plaque on forward upper fuselage!
      if (livery.name) {
        const titleTex = buildAirlineTitleTexture(livery);
        const titlePlane = new THREE.Mesh(
          new THREE.PlaneGeometry(2.15, 0.4),
          new THREE.MeshBasicMaterial({ map: titleTex, transparent: true, depthWrite: false })
        );
        titlePlane.position.set(side * 0.592, 0.34, -2.05);
        titlePlane.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
        root.add(titlePlane);
      }
    }
  }

  // Paint crisp realistic 6-pane Airbus/Boeing cockpit windshield texture (with sky reflection & mullions)
  const wsCanvas = document.createElement("canvas");
  wsCanvas.width = 512;
  wsCanvas.height = 128;
  const wctx = wsCanvas.getContext("2d")!;
  wctx.clearRect(0, 0, 512, 128);

  // Tinted glossy cockpit glass gradient
  const gGrad = wctx.createLinearGradient(0, 0, 0, 128);
  gGrad.addColorStop(0.0, "#0b192c");
  gGrad.addColorStop(0.35, "#112b49");
  gGrad.addColorStop(0.55, "#07101d");
  gGrad.addColorStop(1.0, "#040812");

  // 6 angled aircraft windshield panes (symmetric left & right)
  const drawPane = (pts: [number, number][]) => {
    wctx.save();
    wctx.beginPath();
    wctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) wctx.lineTo(pts[i][0], pts[i][1]);
    wctx.closePath();
    wctx.fillStyle = gGrad;
    wctx.fill();
    // Subtle sky sheen reflection
    const refl = wctx.createLinearGradient(pts[0][0], pts[0][1], pts[2][0], pts[2][1]);
    refl.addColorStop(0, "rgba(186, 230, 253, 0.32)");
    refl.addColorStop(0.45, "rgba(186, 230, 253, 0.0)");
    wctx.fillStyle = refl;
    wctx.fill();
    wctx.strokeStyle = "#cbd5e1";
    wctx.lineWidth = 4;
    wctx.stroke();
    wctx.restore();
  };

  // Center pair (front windshield)
  drawPane([[250, 18], [164, 24], [156, 108], [250, 106]]);
  drawPane([[262, 18], [348, 24], [356, 108], [262, 106]]);
  // Direct side pair
  drawPane([[152, 26], [82, 42], [74, 110], [144, 108]]);
  drawPane([[360, 26], [430, 42], [438, 110], [368, 108]]);
  // Rear eyebrow side pair
  drawPane([[70, 44], [16, 60], [18, 112], [62, 110]]);
  drawPane([[442, 44], [496, 60], [494, 112], [450, 110]]);

  const wsTex = new THREE.CanvasTexture(wsCanvas);
  wsTex.colorSpace = THREE.SRGBColorSpace;
  wsTex.anisotropy = 8;

  // Interpolate exact fuselage radius from profilePts so the windshield sits 100% FLUSH outside!
  const sampleRadius = (z: number) => {
    for (let i = 0; i < profilePts.length - 1; i++) {
      const a = profilePts[i];
      const b = profilePts[i + 1];
      if (z >= a.y && z <= b.y) {
        const t = (z - a.y) / (b.y - a.y || 1);
        return a.x + (b.x - a.x) * t;
      }
    }
    return 0.5;
  };

  // Build conformal curved windshield shell hugging exact fuselage surface + 0.016 clearance
  const segU = 36;
  const segV = 8;
  const zFront = -4.82;
  const zBack = -4.08;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = front/bottom edge, 1 = upper/back edge
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0 = left side, 0.5 = center nose, 1 = right side
      const ang = (u - 0.5) * Math.PI * 0.92; // ±83° wrap around nose
      // Curve backward cleanly as angle sweeps around the sides
      const zCurve = zFront + Math.pow(Math.abs(u - 0.5) * 2, 1.35) * 0.54;
      const z = zCurve + v * 0.34;
      const baseR = sampleRadius(z) + 0.018;
      // Sit on the upper front hemisphere above the nose centerline
      const elev = 0.22 + v * 0.62 - Math.pow(Math.abs(u - 0.5) * 2, 1.8) * 0.14;
      const x = Math.sin(ang) * baseR * 0.98 * Math.cos(elev * 0.7);
      const y = Math.sin(elev) * baseR * 1.03;
      const actualZ = Math.min(zBack, z);
      positions.push(x, y, actualZ);
      uvs.push(u, 1 - v);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const wsGeo = new THREE.BufferGeometry();
  wsGeo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  wsGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  wsGeo.setIndex(indices);
  wsGeo.computeVertexNormals();

  const wsMat = new THREE.MeshStandardMaterial({
    map: wsTex,
    transparent: true,
    alphaTest: 0.08,
    metalness: 0.9,
    roughness: 0.12,
    side: THREE.DoubleSide,
  });
  root.add(new THREE.Mesh(wsGeo, wsMat));
  void cockpitGlassMat;

  // Wing-to-body aerodynamic belly fairing
  const fairing = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 3.8, 22), bellyMat);
  fairing.rotation.x = Math.PI / 2;
  fairing.scale.set(1.42, 1.0, 0.62);
  fairing.position.set(0, -0.46, -0.1);
  root.add(fairing);

  // 2. Swept Tapered Main Wings with +4.2° dihedral + chrome leading edge + flap fairings!
  const rightWingGeo = createSweptWingGeometry(5.6, 2.35, 0.62, 2.75, 0.14);
  const rightWing = new THREE.Mesh(rightWingGeo, wingMat);
  rightWing.position.set(0.44, -0.28, -1.25);
  rightWing.rotation.z = 0.072;
  root.add(rightWing);

  const leftWing = new THREE.Mesh(rightWingGeo, wingMat);
  leftWing.scale.x = -1;
  leftWing.position.set(-0.44, -0.28, -1.25);
  leftWing.rotation.z = -0.072;
  root.add(leftWing);

  // Teardrop flap track fairings underneath each wing (huge realism detail!)
  for (const side of [-1, 1]) {
    for (const fx of [1.35, 2.85, 4.15]) {
      const fz = -1.25 + (fx / 5.6) * 2.75 + 1.55 - (fx / 5.6) * 0.8;
      const fy = -0.36 + fx * 0.068;
      const fairingPod = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.06, 0.62, 6, 12),
        bellyMat
      );
      fairingPod.rotation.x = Math.PI / 2;
      fairingPod.position.set(side * fx, fy, fz);
      root.add(fairingPod);
    }

    // Polished anti-ice metallic leading-edge slat trim
    const slat = new THREE.Mesh(new THREE.BoxGeometry(5.55, 0.075, 0.12), chromeMat);
    const midX = side * 3.15;
    slat.position.set(midX, -0.02, 0.1);
    slat.rotation.y = side * -0.46;
    slat.rotation.z = side * 0.072;
    root.add(slat);
  }

  // Painted Curved Blended Winglets
  const wlShape = new THREE.Shape();
  wlShape.moveTo(0, 0);
  wlShape.lineTo(0.62, 0);
  wlShape.lineTo(0.95, 0.96);
  wlShape.lineTo(0.6, 0.96);
  wlShape.closePath();
  const wlGeo = new THREE.ExtrudeGeometry(wlShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  wlGeo.rotateY(-Math.PI / 2);

  for (const side of [-1, 1]) {
    const wl = new THREE.Mesh(wlGeo, wingletMat);
    wl.position.set(side * 6.02, 0.12, 1.48);
    wl.rotation.z = side * -0.18;
    root.add(wl);
  }

  // 3. Twin High-Bypass Turbofan Engines (painted airline cowling + chrome lip + spinning blades!)
  const spinners: THREE.Group[] = [];
  const cowlingProfile = [
    new THREE.Vector2(0.28, -0.78),
    new THREE.Vector2(0.35, -0.82),
    new THREE.Vector2(0.41, -0.62),
    new THREE.Vector2(0.43, -0.15),
    new THREE.Vector2(0.4, 0.4),
    new THREE.Vector2(0.31, 0.78),
  ];
  const cowlGeo = new THREE.LatheGeometry(cowlingProfile, 28);
  cowlGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const engGroup = new THREE.Group();
    engGroup.position.set(side * 2.15, -0.66, -0.72);

    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 1.25), wingMat);
    pylon.position.set(0, 0.36, 0.25);
    engGroup.add(pylon);

    engGroup.add(new THREE.Mesh(cowlGeo, engineMat));

    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.055, 14, 28), chromeMat);
    lip.position.z = -0.8;
    engGroup.add(lip);

    const intakeBack = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 24),
      new THREE.MeshBasicMaterial({ color: 0x090d16 })
    );
    intakeBack.rotation.y = Math.PI;
    intakeBack.position.z = -0.45;
    engGroup.add(intakeBack);

    const fan = new THREE.Group();
    fan.position.z = -0.58;
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 16), chromeMat);
    spinner.rotation.x = -Math.PI / 2;
    fan.add(spinner);

    for (let b = 0; b < 10; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.02), darkMetalMat);
      const ang = (b / 10) * Math.PI * 2;
      blade.position.set(Math.sin(ang) * 0.16, Math.cos(ang) * 0.16, 0);
      blade.rotation.z = -ang;
      blade.rotation.x = 0.45;
      fan.add(blade);
    }
    engGroup.add(fan);
    spinners.push(fan);

    const coreExhaust = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.68, 22), darkMetalMat);
    coreExhaust.rotation.x = Math.PI / 2;
    coreExhaust.position.z = 1.02;
    engGroup.add(coreExhaust);

    // Volumetric fading 3D engine contrail cone (visible from EVERY camera angle!)
    const ctCanvas = document.createElement("canvas");
    ctCanvas.width = 64;
    ctCanvas.height = 256;
    const ctCtx = ctCanvas.getContext("2d")!;
    const ctGrad = ctCtx.createLinearGradient(0, 0, 0, 256);
    ctGrad.addColorStop(0.0, "rgba(255, 255, 255, 0.0)");
    ctGrad.addColorStop(0.18, "rgba(224, 242, 254, 0.18)");
    ctGrad.addColorStop(0.65, "rgba(241, 245, 249, 0.48)");
    ctGrad.addColorStop(1.0, "rgba(255, 255, 255, 0.72)");
    ctCtx.fillStyle = ctGrad;
    ctCtx.fillRect(0, 0, 64, 256);
    const ctTex = new THREE.CanvasTexture(ctCanvas);

    const contrailMat = new THREE.MeshBasicMaterial({
      map: ctTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const trailGeo = new THREE.CylinderGeometry(0.85, 0.14, 125, 14, 1, true);
    trailGeo.rotateX(Math.PI / 2);
    const trail = new THREE.Mesh(trailGeo, contrailMat);
    trail.position.set(0, 0.0, 64.0);
    engGroup.add(trail);

    root.add(engGroup);
  }

  // FULL luminous livery-colored flight-path trail line stretching all the way to the horizon!
  const pathPts = [];
  for (let i = 0; i <= 60; i++) {
    const z = 5.8 + i * 2.75;
    pathPts.push(new THREE.Vector3(0, -i * 0.015, z));
  }
  const pathCurve = new THREE.CatmullRomCurve3(pathPts);
  const pathTubeGeo = new THREE.TubeGeometry(pathCurve, 64, 0.11, 10, false);
  const pathColor = new THREE.Color(livery.tail === "#f8fafc" ? "#38bdf8" : livery.tail);
  const pathTube = new THREE.Mesh(
    pathTubeGeo,
    new THREE.MeshBasicMaterial({
      color: pathColor,
      transparent: true,
      opacity: 0.92,
    })
  );
  root.add(pathTube);

  // Soft outer glow halo around the full trail line
  const glowTube = new THREE.Mesh(
    new THREE.TubeGeometry(pathCurve, 64, 0.28, 8, false),
    new THREE.MeshBasicMaterial({
      color: pathColor,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  root.add(glowTube);

  // 4. Painted Swept Vertical Tail Fin (rich airline livery + diagonal accent!)
  const finTex = buildTailTexture(livery);
  const finMat = new THREE.MeshStandardMaterial({
    map: finTex,
    metalness: 0.22,
    roughness: 0.26,
  });

  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(1.65, 2.38);
  finShape.lineTo(2.45, 2.38);
  finShape.lineTo(2.15, 0);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  // Normalize UVs cleanly onto [0..1] for the painted airline texture
  const posAttr = finGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    uvArr[i * 2] = posAttr.getX(i) / 2.45;
    uvArr[i * 2 + 1] = posAttr.getY(i) / 2.38;
  }
  finGeo.setAttribute("uv", new THREE.BufferAttribute(uvArr, 2));
  finGeo.rotateY(-Math.PI / 2);

  const fin = new THREE.Mesh(finGeo, finMat);
  fin.position.set(0.06, 0.28, 3.15);
  root.add(fin);

  const finBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 2.2), hullMat);
  finBase.position.set(0, 0.42, 4.2);
  root.add(finBase);

  // 5. Horizontal Stabilizers
  const stabGeo = createSweptWingGeometry(2.35, 1.1, 0.36, 1.12, 0.08);
  const rStab = new THREE.Mesh(stabGeo, wingMat);
  rStab.position.set(0.18, 0.08, 4.1);
  rStab.rotation.z = 0.09;
  root.add(rStab);

  const lStab = new THREE.Mesh(stabGeo, wingMat);
  lStab.scale.x = -1;
  lStab.position.set(-0.18, 0.08, 4.1);
  lStab.rotation.z = -0.09;
  root.add(lStab);

  // 6. Navigation Lights, Strobes & Anti-Collision Beacons
  const navGeo = new THREE.SphereGeometry(0.09, 12, 12);
  const redNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0xff2b4a }));
  redNav.position.set(-6.02, 0.14, 1.5);
  root.add(redNav);

  const greenNav = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: 0x22ff88 }));
  greenNav.position.set(6.02, 0.14, 1.5);
  root.add(greenNav);

  const strobeLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  strobeLight.position.set(0, 0.08, 5.8);
  root.add(strobeLight);

  const beaconTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2040 })
  );
  beaconTop.position.set(0, 0.65, -0.8);
  root.add(beaconTop);

  const beaconBottom = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2040 })
  );
  beaconBottom.position.set(0, -0.68, 0.0);
  root.add(beaconBottom);

  return { group: root, strobeLight, beaconTop, beaconBottom, spinners };
}

function buildHelicopterMesh(accentHex: string) {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    metalness: 0.4,
    roughness: 0.3,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.6,
    roughness: 0.35,
  });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 18), hullMat);
  body.scale.set(0.9, 0.82, 1.9);
  group.add(body);

  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 3.8, 16), hullMat);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 0.14, 2.8);
  group.add(boom);

  const rotor = new THREE.Group();
  rotor.name = "main_rotor";
  rotor.position.set(0, 0.92, 0);
  const bladeGeo = new THREE.BoxGeometry(7.2, 0.04, 0.24);
  rotor.add(new THREE.Mesh(bladeGeo, darkMat));
  const blade2 = new THREE.Mesh(bladeGeo, darkMat);
  blade2.rotation.y = Math.PI / 2;
  rotor.add(blade2);
  group.add(rotor);

  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.2, 10), darkMat);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(side * 0.72, -0.92, 0);
    group.add(skid);
  }

  const strobeLight = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  strobeLight.position.set(0, 0.42, 4.6);
  group.add(strobeLight);

  const beaconTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2040 })
  );
  beaconTop.position.set(0, 1.05, 0);
  group.add(beaconTop);

  const beaconBottom = beaconTop.clone();
  beaconBottom.position.set(0, -0.68, 0.3);
  group.add(beaconBottom);

  return { group, strobeLight, beaconTop, beaconBottom, spinners: [] as THREE.Group[] };
}

export default function Plane3DView({ aircraft, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const groundMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const outerGroundMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const skyMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const innerZoomRef = useRef<number>(12);
  const units = useSkytraceStore((s) => s.units);

  const [preset, setPreset] = useState<CamPreset>("chase");
  const [theme, setTheme] = useState<GroundTheme>("satellite");
  const [buildingCount, setBuildingCount] = useState<number | null>(null);
  const aircraftLiveRef = useRef(aircraft);

  useEffect(() => {
    aircraftLiveRef.current = aircraft;
  }, [aircraft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const applyPreset = (p: CamPreset) => {
    setPreset(p);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    ctrl.target.set(0, 12, 0);
    if (p === "chase") cam.position.set(5.2, 15.2, 12.8);
    else if (p === "side") cam.position.set(14.5, 13.0, 0.2);
    else if (p === "top") cam.position.set(0, 30, 3.0);
    else if (p === "wing") cam.position.set(-8.2, 13.8, 5.8);
    ctrl.update();
  };

  useEffect(() => {
    const mat = groundMatRef.current;
    const outerMat = outerGroundMatRef.current;
    const skyMat = skyMatRef.current;
    const scene = sceneRef.current;
    if (!mat || aircraft.latitude === null || aircraft.longitude === null) return;
    const zoom = innerZoomRef.current;
    const nextInner = buildMapTileTexture(aircraft.latitude, aircraft.longitude, zoom, theme);
    const oldInner = mat.map;
    mat.map = nextInner;
    mat.needsUpdate = true;
    oldInner?.dispose();

    if (outerMat) {
      const nextOuter = buildMapTileTexture(
        aircraft.latitude,
        aircraft.longitude,
        zoom - 2,
        theme
      );
      const oldOuter = outerMat.map;
      outerMat.map = nextOuter;
      outerMat.needsUpdate = true;
      oldOuter?.dispose();
    }

    if (skyMat) {
      const nextSky = buildSkyTexture(theme);
      const oldSky = skyMat.map;
      skyMat.map = nextSky;
      skyMat.needsUpdate = true;
      oldSky?.dispose();
    }

    if (scene) {
      const fogColor = theme === "satellite" ? 0x6f9ec9 : 0x0b182c;
      const fogDensity = theme === "satellite" ? 0.0034 : 0.0042;
      scene.background = new THREE.Color(fogColor);
      scene.fog = new THREE.FogExp2(fogColor, fogDensity);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    const initialFog = theme === "satellite" ? 0x6f9ec9 : 0x0b182c;
    scene.background = new THREE.Color(initialFog);
    scene.fog = new THREE.FogExp2(initialFog, theme === "satellite" ? 0.0034 : 0.0042);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      44,
      el.clientWidth / el.clientHeight,
      0.1,
      1400
    );
    camera.position.set(5.2, 15.2, 12.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 12, 0);
    controls.minDistance = 5.0;
    controls.maxDistance = 60;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();
    controlsRef.current = controls;

    // Bright crisp daylight-aviation lighting so airliner liveries & 3D buildings pop vividly!
    scene.add(new THREE.HemisphereLight(0xf0f9ff, 0x334155, 1.9));
    const sun = new THREE.DirectionalLight(0xfffbeb, 2.8);
    sun.position.set(24, 38, -14);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x7dd3fc, 1.05);
    rim.position.set(-22, 14, 24);
    scene.add(rim);

    // Sky dome matched seamlessly to atmospheric horizon fog
    const skyTex = buildSkyTexture(theme);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    skyMatRef.current = skyMat;
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(950, 28, 18), skyMat));

    // Unified 3D World Group (Dual-ring seamless satellite Earth + 3D Buildings rotated by heading!)
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const lat = aircraft.latitude ?? 28.6;
    const lon = aircraft.longitude ?? 77.2;
    const altFt = (aircraft.baro_altitude ?? 10000) * 3.28084;
    const zoom = altFt < 14000 ? 13 : 12; // Sharper street/runway resolution at lower altitudes
    innerZoomRef.current = zoom;
    const spanMeters = metersPerWorldSpan(lat, zoom);
    const metersToWorld = PLANE_SIZE / spanMeters;

    // Outer wide real satellite horizon layer (4x wider = 720x720, zero square slab floating in sky!)
    // depthWrite: false ensures deep DEM valleys never get clipped by the flat outer horizon plane.
    const outerMapTex = buildMapTileTexture(lat, lon, zoom - 2, theme);
    const outerGroundMat = new THREE.MeshBasicMaterial({
      map: outerMapTex,
      depthWrite: false,
    });
    outerGroundMatRef.current = outerGroundMat;
    const outerGeo = new THREE.PlaneGeometry(PLANE_SIZE * 4, PLANE_SIZE * 4, 1, 1);
    outerGeo.rotateX(-Math.PI / 2);
    const outerGround = new THREE.Mesh(outerGeo, outerGroundMat);
    outerGround.position.y = -0.06;
    outerGround.renderOrder = -1;
    worldGroup.add(outerGround);

    // Inner high-res displaced 3D satellite terrain feathered invisibly into the outer Earth map
    const mapTex = buildMapTileTexture(lat, lon, zoom, theme);
    const alphaTex = buildRadialFeatherAlpha();
    const groundMat = new THREE.MeshBasicMaterial({
      map: mapTex,
      alphaMap: alphaTex,
      transparent: true,
    });
    groundMatRef.current = groundMat;

    const terrainGeo = new THREE.PlaneGeometry(PLANE_SIZE, PLANE_SIZE, 96, 96);
    terrainGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(terrainGeo, groundMat);
    worldGroup.add(ground);

    // Soft wispy 3D cloud deck underneath high-altitude cruises for instant depth & speed parallax
    const cloudTex = buildCloudTexture();
    const cloudsGroup = new THREE.Group();
    if (altFt > 10000) {
      const cloudMat = new THREE.MeshBasicMaterial({
        map: cloudTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      });
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.4;
        const dist = 24 + (i * 19) % 130;
        const w = 18 + (i % 5) * 9;
        const puff = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.65), cloudMat);
        puff.rotation.x = -Math.PI / 2;
        puff.position.set(Math.cos(angle) * dist, 4.2 + (i % 4) * 0.65, Math.sin(angle) * dist);
        cloudsGroup.add(puff);
      }
      worldGroup.add(cloudsGroup);
    }

    // 3D Buildings group sitting directly on top of the terrain!
    const buildingsGroup = new THREE.Group();
    worldGroup.add(buildingsGroup);

    let cancelled = false;
    let heightSampler: (wx: number, wz: number) => number = () => 0;

    // 1. Load TRUE 3D DEM Elevation Heights from AWS Terrarium
    applyRealElevation(lat, lon, zoom, terrainGeo, (sampler) => {
      if (cancelled) return;
      heightSampler = sampler;
      // Reposition any buildings that finished loading earlier
      buildingsGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData.bx !== undefined) {
          obj.position.y = heightSampler(obj.userData.bx, obj.userData.bz);
        }
      });
    }).catch(() => {});

    // 2. Fetch TRUE 3D OpenStreetMap Building Footprints & Extrude onto Terrain!
    setBuildingCount(null);
    const bRadius = Math.min(2600, Math.round(spanMeters * 0.25));
    fetch(
      `${API_URL}/api/3d/buildings?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&radius_m=${bRadius}`
    )
      .then((r) => (r.ok ? r.json() : { count: 0, buildings: [] }))
      .then((data: { count: number; buildings: { pts: [number, number][]; h: number; kind: string }[] }) => {
        if (cancelled) return;
        const list = data.buildings || [];
        setBuildingCount(list.length);
        if (list.length === 0) return;

        const tallMat = new THREE.MeshStandardMaterial({
          color: 0xcbd5e1,
          metalness: 0.45,
          roughness: 0.35,
          emissive: 0x0f172a,
          emissiveIntensity: 0.25,
        });
        const midMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          metalness: 0.2,
          roughness: 0.65,
        });
        const lowMat = new THREE.MeshStandardMaterial({
          color: 0x94a3b8,
          metalness: 0.15,
          roughness: 0.78,
        });

        for (const b of list) {
          if (!b.pts || b.pts.length < 3) continue;
          const shape = new THREE.Shape();
          // Centroid in world units for exact terrain elevation sampling
          let cx = 0;
          let cz = 0;
          for (const [dx, dz] of b.pts) {
            cx += dx * metersToWorld;
            cz += dz * metersToWorld;
          }
          cx /= b.pts.length;
          cz /= b.pts.length;

          const [p0x, p0z] = b.pts[0];
          shape.moveTo(p0x * metersToWorld - cx, -(p0z * metersToWorld - cz));
          for (let i = 1; i < b.pts.length; i++) {
            const [px, pz] = b.pts[i];
            shape.lineTo(px * metersToWorld - cx, -(pz * metersToWorld - cz));
          }
          shape.closePath();

          // Slight realistic height boost so city skylines read crisply from altitude
          const heightWorld = Math.max(0.22, Math.min(4.8, b.h * metersToWorld * 2.8));
          const extGeo = new THREE.ExtrudeGeometry(shape, {
            depth: heightWorld,
            bevelEnabled: false,
          });
          extGeo.rotateX(-Math.PI / 2);

          const mat = b.h >= 24 ? tallMat : b.h >= 14 ? midMat : lowMat;
          const mesh = new THREE.Mesh(extGeo, mat);
          mesh.position.set(cx, heightSampler(cx, cz), cz);
          mesh.userData = { bx: cx, bz: cz };
          buildingsGroup.add(mesh);
        }
      })
      .catch(() => {
        if (!cancelled) setBuildingCount(0);
      });

    const livery = resolveLivery(aircraft);
    const acType = aircraft.aircraft_type || aircraft.classification || "unknown";

    // Target radar ring colored with the airline/aircraft accent
    const ringGeo = new THREE.RingGeometry(1.5, 1.85, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(livery.tail),
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const groundRing = new THREE.Mesh(ringGeo, ringMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.25;
    scene.add(groundRing);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.25, 0),
      new THREE.Vector3(0, 11.2, 0),
    ]);
    const dropLine = new THREE.Line(
      lineGeo,
      new THREE.LineDashedMaterial({
        color: 0xbae6fd,
        dashSize: 0.45,
        gapSize: 0.45,
        transparent: true,
        opacity: 0.5,
      })
    );
    dropLine.computeLineDistances();
    scene.add(dropLine);

    const built =
      acType === "helicopter"
        ? buildHelicopterMesh(livery.tail)
        : buildRealisticJet(livery, acType === "military");

    const plane = built.group;
    plane.position.set(0, 12, 0);
    scene.add(plane);

    const hdgRad = ((aircraft.true_track ?? 0) * Math.PI) / 180;
    worldGroup.rotation.y = hdgRad;

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const live = aircraftLiveRef.current;

      const vr = live.vertical_rate ?? 0;
      const clampedPitch =
        Math.abs(vr) < 1.2 ? 0 : Math.max(-0.075, Math.min(0.085, vr * 0.008));

      plane.position.y = 12 + Math.sin(t * 0.9) * 0.035;
      plane.rotation.x = THREE.MathUtils.lerp(plane.rotation.x, clampedPitch, 0.04);
      plane.rotation.z = THREE.MathUtils.lerp(plane.rotation.z, Math.sin(t * 0.5) * 0.006, 0.04);

      for (const s of built.spinners) s.rotation.z += 0.28;

      const mainRotor = plane.getObjectByName("main_rotor");
      if (mainRotor) mainRotor.rotation.y += 0.36;

      // Subtle continuous cruise drift of the ENTIRE 3D world (terrain + buildings together!)
      if (!live.on_ground) {
        const speedNorm = Math.max(0.4, Math.min(2.2, (live.velocity ?? 210) / 220));
        const shift = (t * 0.65 * speedNorm) % 12;
        worldGroup.position.z = shift - 6;
      }

      const strobeOn = t % 1.4 < 0.08 || (t % 1.4 > 0.16 && t % 1.4 < 0.22);
      built.strobeLight.visible = strobeOn;
      const beaconOn = (t + 0.45) % 1.15 < 0.14;
      built.beaconTop.visible = beaconOn;
      built.beaconBottom.visible = beaconOn;

      const pulse = 1 + Math.sin(t * 2.2) * 0.1;
      groundRing.scale.set(pulse, pulse, 1);

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      groundMat.map?.dispose();
      outerGroundMat.map?.dispose();
      skyMat.map?.dispose();
      alphaTex.dispose();
      cloudTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aircraft.icao24]);

  const livery = resolveLivery(aircraft);
  const acType = aircraft.aircraft_type || aircraft.classification || "unknown";
  const meta = CATEGORY_META[acType] || CATEGORY_META.unknown;

  return (
    <div className="fixed inset-0 z-50 bg-[#06101f] overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top-Left Identity HUD */}
      <div className="fixed top-2.5 left-2.5 right-24 sm:right-auto sm:top-4 sm:left-4 hud-panel rounded-2xl px-3 py-2 sm:px-4 sm:py-3 flex items-center gap-2.5 sm:gap-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{
            background: `${livery.tail}28`,
            border: `1px solid ${livery.tail}88`,
            color: livery.tailAccent === "#ffffff" ? livery.tail : livery.tailAccent,
          }}
        >
          <Box size={18} />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[16px] font-bold font-mono-tech text-white">
              {aircraft.callsign || aircraft.icao24.toUpperCase()}
            </span>
            <span
              className="text-[9px] font-mono-tech font-bold px-2 py-0.5 rounded uppercase"
              style={{ background: meta.bg, color: meta.color }}
            >
              3D LIVE CHASE
            </span>
          </div>
          <div className="text-[10.5px] text-slate-400">
            {aircraft.metadata?.registration || aircraft.icao24.toUpperCase()}
            {aircraft.metadata?.aircraft_model
              ? ` · ${aircraft.metadata.aircraft_model}`
              : ""}
            {livery.name ? ` · ${livery.name} Livery` : ""}
          </div>
        </div>
      </div>

      {/* Top-Right Close + Map Layer Toggle + 3D Buildings Status */}
      <div className="fixed top-2.5 right-2.5 sm:top-4 sm:right-4 flex items-center gap-1.5 sm:gap-2">
        <div
          className="hud-panel rounded-xl px-3 py-2 text-[10px] font-mono-tech text-emerald-300 items-center gap-1.5 hidden md:flex"
          title={
            buildingCount === 0
              ? "No OpenStreetMap buildings exist directly beneath these coordinates (open desert/rural/water). Try an aircraft over a city or airport such as Delhi, Mumbai, Dubai, or London."
              : "Real OpenStreetMap 3D building footprints & AWS Terrarium elevation terrain"
          }
        >
          <Building2 size={13} />
          {buildingCount === null
            ? "LOADING 3D..."
            : buildingCount > 0
              ? `3D TERRAIN · ${buildingCount} BLDGS`
              : "0 BLDGS · OPEN/DESERT"}
        </div>
        <button
          onClick={() => setTheme((t) => (t === "satellite" ? "dark" : "satellite"))}
          className="hud-panel rounded-xl p-2 sm:px-3 sm:py-2 text-[11px] font-semibold text-slate-200 hover:text-sky-300 flex items-center gap-1.5 transition"
          title={theme === "satellite" ? "Switch to Dark Radar Map" : "Switch to Satellite Imagery"}
        >
          {theme === "satellite" ? <Moon size={14} /> : <Globe size={14} />}
          <span className="hidden sm:inline">
            {theme === "satellite" ? "Dark Radar Map" : "Satellite Imagery"}
          </span>
        </button>
        <button
          onClick={onClose}
          className="hud-panel rounded-xl p-2 sm:px-3 sm:py-2 text-[11px] font-semibold text-slate-200 hover:text-rose-300 flex items-center gap-1.5 transition"
          title="Exit 3D View"
        >
          <X size={15} />
          <span className="hidden sm:inline">Exit 3D</span>
        </button>
      </div>

      {/* Bottom HUD: stacked cleanly on phones, split left/right on desktop */}
      <div className="fixed bottom-3 left-2.5 right-2.5 sm:bottom-5 sm:left-4 sm:right-4 flex flex-col-reverse sm:flex-row sm:items-end justify-between gap-2 pointer-events-none">
        {/* Live Telemetry Readout */}
        <div className="pointer-events-auto hud-panel rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-2 sm:gap-5 font-mono-tech">
          <div>
            <div className="text-[8px] sm:text-[8.5px] text-slate-500">ALTITUDE</div>
            <div className="text-[11.5px] sm:text-[14px] font-bold text-sky-300 truncate">
              {formatAltitude(aircraft.baro_altitude, units)}
            </div>
          </div>
          <div>
            <div className="text-[8px] sm:text-[8.5px] text-slate-500">SPEED</div>
            <div className="text-[11.5px] sm:text-[14px] font-bold text-cyan-300 truncate">
              {formatSpeed(aircraft.velocity, units)}
            </div>
          </div>
          <div>
            <div className="text-[8px] sm:text-[8.5px] text-slate-500">HEADING</div>
            <div className="text-[11.5px] sm:text-[14px] font-bold text-emerald-300 truncate">
              {formatHeading(aircraft.true_track)}
            </div>
          </div>
          <div>
            <div className="text-[8px] sm:text-[8.5px] text-slate-500">VERT</div>
            <div className="text-[11.5px] sm:text-[14px] font-bold text-amber-300 truncate">
              {formatVerticalRate(aircraft.vertical_rate)}
            </div>
          </div>
          <div className="hidden md:block">
            <div className="text-[8.5px] text-slate-500">POSITION</div>
            <div className="text-[12px] font-semibold text-slate-200">
              {formatCoords(aircraft.latitude, aircraft.longitude)}
            </div>
          </div>
        </div>

        {/* Camera Presets */}
        <div className="pointer-events-auto self-center sm:self-auto hud-panel rounded-xl p-1 sm:p-1.5 flex items-center gap-1">
          {(
            [
              ["chase", "Chase"],
              ["side", "Side"],
              ["wing", "Wing"],
              ["top", "Top"],
            ] as [CamPreset, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => applyPreset(id)}
              className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[10.5px] font-semibold transition ${
                preset === id
                  ? "bg-sky-500/25 text-sky-200 border border-sky-400/40"
                  : "text-slate-400 hover:text-white border border-transparent"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="fixed bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] font-mono-tech text-slate-300/80 pointer-events-none hidden md:block whitespace-nowrap">
        {buildingCount === 0 && (aircraft.baro_altitude ?? 0) * 3.28084 > 15000
          ? "OPEN AREA / CRUISE ALT · TIP: USE TOP BAR 'LOW / 3D' FILTER FOR CITY BUILDINGS · ESC TO EXIT"
          : "DRAG TO ORBIT · SCROLL TO ZOOM · ESC TO EXIT"}
      </div>
    </div>
  );
}
