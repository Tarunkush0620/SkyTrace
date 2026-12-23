import type * as maplibregl from "maplibre-gl";
import type { AircraftCategory } from "../types/aircraft";
import { CATEGORY_META } from "./format";

export const ALTITUDE_COLORS = {
  gnd: "#f59e0b", // Ground / < 3,000 ft (amber-gold)
  low: "#10b981", // 3k - 15k ft (emerald)
  mid: "#2dd4bf", // 15k - 28k ft (teal)
  high: "#38bdf8", // 28k - 36k ft (sky cyan)
  super: "#a78bfa", // 36k+ ft (violet)
} as const;

export function getAltitudeColor(altMeters: number | null, onGround: boolean): string {
  if (onGround || altMeters === null || altMeters < 915) return ALTITUDE_COLORS.gnd;
  const ft = altMeters * 3.28084;
  if (ft < 15000) return ALTITUDE_COLORS.low;
  if (ft < 28000) return ALTITUDE_COLORS.mid;
  if (ft < 36000) return ALTITUDE_COLORS.high;
  return ALTITUDE_COLORS.super;
}

const ICON_SIZE = 96;

function prepCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = ICON_SIZE;
  canvas.height = ICON_SIZE;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(ICON_SIZE / 2, ICON_SIZE / 2);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  return [canvas, ctx];
}

function finishShape(ctx: CanvasRenderingContext2D, color: string) {
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(3, 7, 14, 0.94)";
  ctx.lineWidth = 3.2;
  ctx.fill();
  ctx.stroke();

  // Subtle sunlit fuselage centerline sheen for crisp 3D depth on radar
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(0, 14);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 2.0;
  ctx.stroke();
}

function drawAirlinerCanvas(color: string, heavy = false): HTMLCanvasElement {
  const [canvas, ctx] = prepCanvas();
  const s = heavy ? 1.08 : 0.98;
  ctx.scale(s, s);

  ctx.beginPath();
  // Tapered radome nose
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(5.2, -26, 5.2, -11);
  // Leading edge swept wing
  ctx.lineTo(35, 8);
  ctx.lineTo(36, 13.5);
  // Trailing edge wing back to wing root
  ctx.lineTo(6.2, 4.5);
  // Aft fuselage taper
  ctx.lineTo(4.2, 22);
  // Horizontal stabilizer
  ctx.lineTo(15.5, 31);
  ctx.lineTo(15.5, 35.5);
  ctx.lineTo(2.8, 30.5);
  // Tail cone
  ctx.lineTo(0, 34);
  ctx.lineTo(-2.8, 30.5);
  ctx.lineTo(-15.5, 35.5);
  ctx.lineTo(-15.5, 31);
  ctx.lineTo(-4.2, 22);
  ctx.lineTo(-6.2, 4.5);
  ctx.lineTo(-36, 13.5);
  ctx.lineTo(-35, 8);
  ctx.lineTo(-5.2, -11);
  ctx.quadraticCurveTo(-5.2, -26, 0, -34);
  ctx.closePath();

  finishShape(ctx, color);

  if (heavy) {
    // Subtle twin underwing engine nacelle ticks
    ctx.fillStyle = "rgba(3, 7, 14, 0.75)";
    for (const ex of [-15, -24, 15, 24]) {
      ctx.beginPath();
      ctx.roundRect(ex - 1.8, -1.5, 3.6, 8, 1.5);
      ctx.fill();
    }
  }
  return canvas;
}

function drawFighterCanvas(color: string): HTMLCanvasElement {
  const [canvas, ctx] = prepCanvas();

  ctx.beginPath();
  // Needle nose + pitot
  ctx.moveTo(0, -38);
  ctx.lineTo(3.2, -22);
  // Forward canards
  ctx.lineTo(10, -14);
  ctx.lineTo(4.5, -10);
  // Main sharp delta wings
  ctx.lineTo(28, 16);
  ctx.lineTo(26, 22);
  ctx.lineTo(8, 16);
  // Twin vertical stabilizers / exhaust nozzles
  ctx.lineTo(11, 31);
  ctx.lineTo(5.5, 34);
  ctx.lineTo(2.5, 27);
  ctx.lineTo(-2.5, 27);
  ctx.lineTo(-5.5, 34);
  ctx.lineTo(-11, 31);
  ctx.lineTo(-8, 16);
  ctx.lineTo(-26, 22);
  ctx.lineTo(-28, 16);
  ctx.lineTo(-4.5, -10);
  ctx.lineTo(-10, -14);
  ctx.lineTo(-3.2, -22);
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(3, 7, 14, 0.96)";
  ctx.lineWidth = 3.2;
  ctx.fill();
  ctx.stroke();

  // Dark cockpit canopy glint
  ctx.beginPath();
  ctx.ellipse(0, -14, 2.2, 6.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.fill();

  return canvas;
}

function drawPrivateJetCanvas(color: string): HTMLCanvasElement {
  const [canvas, ctx] = prepCanvas();

  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(3.8, -26, 3.8, -9);
  ctx.lineTo(28, 11);
  ctx.lineTo(27.5, 16);
  ctx.lineTo(4.2, 6);
  ctx.lineTo(3.2, 23);
  ctx.lineTo(14, 30);
  ctx.lineTo(14, 34);
  ctx.lineTo(0, 29.5);
  ctx.lineTo(-14, 34);
  ctx.lineTo(-14, 30);
  ctx.lineTo(-3.2, 23);
  ctx.lineTo(-4.2, 6);
  ctx.lineTo(-27.5, 16);
  ctx.lineTo(-28, 11);
  ctx.lineTo(-3.8, -9);
  ctx.quadraticCurveTo(-3.8, -26, 0, -34);
  ctx.closePath();

  finishShape(ctx, color);
  return canvas;
}

function drawPropCanvas(color: string): HTMLCanvasElement {
  const [canvas, ctx] = prepCanvas();

  // Propeller disc blur at nose
  ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-10, -28);
  ctx.lineTo(10, -28);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -27);
  ctx.quadraticCurveTo(4, -22, 4, -10);
  // Straight high-wing Cessna silhouette
  ctx.lineTo(31, -9);
  ctx.lineTo(31, -1);
  ctx.lineTo(4, 1);
  ctx.lineTo(2.8, 22);
  ctx.lineTo(13, 27);
  ctx.lineTo(13, 31.5);
  ctx.lineTo(0, 28.5);
  ctx.lineTo(-13, 31.5);
  ctx.lineTo(-13, 27);
  ctx.lineTo(-2.8, 22);
  ctx.lineTo(-4, 1);
  ctx.lineTo(-31, -1);
  ctx.lineTo(-31, -9);
  ctx.lineTo(-4, -10);
  ctx.quadraticCurveTo(-4, -22, 0, -27);
  ctx.closePath();

  finishShape(ctx, color);
  return canvas;
}

function drawDroneCanvas(color: string): HTMLCanvasElement {
  const [canvas, ctx] = prepCanvas();
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.quadraticCurveTo(4.2, -20, 3.2, -6);
  ctx.lineTo(38, -2);
  ctx.lineTo(38, 2.8);
  ctx.lineTo(3.2, 2);
  ctx.lineTo(2.2, 18);
  ctx.lineTo(14, 29);
  ctx.lineTo(12, 32);
  ctx.lineTo(0, 24);
  ctx.lineTo(-12, 32);
  ctx.lineTo(-14, 29);
  ctx.lineTo(-2.2, 18);
  ctx.lineTo(-3.2, 2);
  ctx.lineTo(-38, 2.8);
  ctx.lineTo(-38, -2);
  ctx.lineTo(-3.2, -6);
  ctx.quadraticCurveTo(-4.2, -20, 0, -28);
  ctx.closePath();
  finishShape(ctx, color);
  return canvas;
}

function drawHelicopterCanvas(color: string): HTMLCanvasElement {
  const [canvas, ctx] = prepCanvas();

  // Tail boom & tail stabilizer
  ctx.strokeStyle = "rgba(3, 7, 14, 0.94)";
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.lineTo(0, 30);
  ctx.moveTo(-9, 28);
  ctx.lineTo(9, 28);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.lineTo(0, 30);
  ctx.moveTo(-9, 28);
  ctx.lineTo(9, 28);
  ctx.stroke();

  // Sculpted fuselage bubble
  ctx.beginPath();
  ctx.ellipse(0, -4, 10.5, 16, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(3, 7, 14, 0.94)";
  ctx.lineWidth = 3;
  ctx.fill();
  ctx.stroke();

  // Crisp X-rotor blades
  ctx.save();
  ctx.translate(0, -4);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-29, 0);
  ctx.lineTo(29, 0);
  ctx.moveTo(0, -29);
  ctx.lineTo(0, 29);
  ctx.stroke();

  // Rotor mast hub
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = "#060b14";
  ctx.fill();
  ctx.restore();

  return canvas;
}

function canvasToImageData(canvas: HTMLCanvasElement): ImageData {
  const ctx = canvas.getContext("2d")!;
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function registerAircraftIcons(map: maplibregl.Map): void {
  const categories = Object.keys(CATEGORY_META) as AircraftCategory[];
  for (const cat of categories) {
    const id = `ac-${cat}`;
    if (map.hasImage(id)) continue;
    const color = CATEGORY_META[cat].color;
    let canvas: HTMLCanvasElement;
    if (cat === "helicopter") canvas = drawHelicopterCanvas(color);
    else if (cat === "military" || cat === "high_performance") canvas = drawFighterCanvas(color);
    else if (cat === "heavy" || cat === "cargo") canvas = drawAirlinerCanvas(color, true);
    else if (cat === "private") canvas = drawPrivateJetCanvas(color);
    else if (cat === "light" || cat === "small" || cat === "ultralight") canvas = drawPropCanvas(color);
    else if (cat === "uav" || cat === "glider") canvas = drawDroneCanvas(color);
    else canvas = drawAirlinerCanvas(color, false);

    map.addImage(id, canvasToImageData(canvas), { pixelRatio: 3 });
  }

  for (const [band, color] of Object.entries(ALTITUDE_COLORS)) {
    const id = `ac-alt-${band}`;
    if (map.hasImage(id)) continue;
    map.addImage(id, canvasToImageData(drawAirlinerCanvas(color, false)), {
      pixelRatio: 3,
    });
  }
}
