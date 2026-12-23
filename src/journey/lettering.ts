import * as THREE from "three";
import { surface } from "./materials";

/** Hand-lettered gold, painted once onto a single sheet and shared by the train. */
const ROWS = [
  "THE ALPINE EXPRESS",
  "THE ENCHANTED FOREST",
  "THE COASTAL LINE",
  "THE DESERT ROUTE",
  "THE MIDNIGHT CITY",
  "THE SKYFLOWER VALLEY",
  "G F R",
  "FARAWAY",
  "7",
  "GREAT FARAWAY RAILWAY",
];
export const ROW = { coach: 0, tender: 6, name: 7, number: 8, railway: 9 };

const W = 2048;
const RH = 112;

export function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number, draw = true) {
  let cx = x;
  for (const ch of text) {
    if (draw) ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + gap;
  }
  return cx - gap - x;
}

export class Lettering {
  readonly material: THREE.MeshStandardMaterial;
  private widths: number[] = [];

  constructor() {
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = 1024;
    const ctx = cv.getContext("2d")!;
    ctx.textBaseline = "middle";
    ROWS.forEach((text, i) => {
      let size = 86;
      ctx.font = `${size}px Forum, serif`;
      let w = spaced(ctx, text, 0, 0, 14, false);
      if (w > W - 40) {
        size *= (W - 40) / w;
        ctx.font = `${size}px Forum, serif`;
        w = spaced(ctx, text, 0, 0, 14 * (size / 86), false);
      }
      const y = i * RH + RH / 2 + 4;
      const gap = 14 * (size / 86);
      ctx.fillStyle = "rgba(20,10,4,0.75)";
      spaced(ctx, text, 23, y + 4, gap);
      const g = ctx.createLinearGradient(0, y - 34, 0, y + 34);
      g.addColorStop(0, "#fff2c2");
      g.addColorStop(0.5, "#e9bb5c");
      g.addColorStop(1, "#b17a2e");
      ctx.fillStyle = g;
      spaced(ctx, text, 20, y, gap);
      this.widths.push(w + 44);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.material = surface({
      trainLight: 0,
      params: {
        vertexColors: false,
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color("#ffffff"),
        emissiveIntensity: 0.34,
        transparent: true,
        alphaTest: 0.08,
        metalness: 0.45,
        roughness: 0.4,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      },
    }) as THREE.MeshStandardMaterial;
  }

  /** Place words of a given letter height, readable from the chosen side. */
  geometry(items: { row: number; h: number; at: [number, number, number]; face: "near" | "far" | "front" | "back" }[]) {
    const pos: number[] = [];
    const uv: number[] = [];
    const nor: number[] = [];
    const idx: number[] = [];
    for (const it of items) {
      const hh = (it.h * RH) / 62 / 2;
      const hw = (hh * this.widths[it.row]) / RH;
      const u1 = this.widths[it.row] / W;
      const v1 = 1 - (it.row * RH) / 1024;
      const v0 = 1 - ((it.row + 1) * RH) / 1024;
      const b = pos.length / 3;
      const dir = { near: [-1, 0], far: [1, 0], front: [0, -1], back: [0, 1] }[it.face];
      const n = { near: [0, 0, -1], far: [0, 0, 1], front: [1, 0, 0], back: [-1, 0, 0] }[it.face];
      for (const [sx, sy, u, v] of [
        [-1, -1, 0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, 0, v1],
      ]) {
        pos.push(it.at[0] + dir[0] * hw * sx, it.at[1] + hh * sy, it.at[2] + dir[1] * hw * sx);
        uv.push(u, v);
        nor.push(...n);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
}
