import * as THREE from "three";
import { clamp, monotone } from "./math";

/** Where each world sits along the line (world x). The train always runs toward +x. */
export const REGION = {
  overture: [-180, 130],
  alpine: [130, 372],
  forest: [372, 600],
  coast: [600, 845],
  desert: [845, 1085],
  city: [1085, 1335],
  skyflower: [1335, 1575],
  terminus: [1575, 1860],
} as const;

/** Where the coach for each world comes to rest. */
export const STOP_X = [282, 494, 718, 955, 1201, 1450] as const;

const Z_KEYS: [number, number][] = [
  [-200, 78], [-140, 62], [-90, 47], [-50, 31], [-18, 15], [12, 4], [40, 0], [75, 0], [110, 3],
  [165, 9], [205, 9], [250, 3], [300, -3], [345, -3], [390, 2], [430, 6], [480, 1], [530, -5],
  [575, -1], [625, 7], [675, 8], [725, 1], [775, -5], [820, -3], [870, 5], [915, 6], [960, 0],
  [1010, -6], [1050, -5], [1100, 3], [1155, 6], [1205, 0], [1250, -5], [1295, -4], [1350, 3],
  [1410, 10], [1465, 6], [1525, -4], [1590, 3], [1650, 4], [1700, 0], [1740, 0], [2000, 0],
];

const Y_KEYS: [number, number][] = [
  [-200, 0.55], [84, 0.55], [120, 3], [180, 14.6], [215, 16], [300, 16], [352, 14.6], [395, 11],
  [440, 8], [580, 8], [628, 12], [820, 12], [880, 8], [1050, 8], [1120, 12], [1296, 12],
  [1350, 15], [1405, 24], [1460, 29], [1530, 32], [1600, 33], [1660, 33], [1710, 34], [2000, 34],
];

const X0 = -190;
const X1 = 2000;
const N = X1 - X0 + 1;

function sampled(keys: [number, number][], blur: number) {
  const f = monotone(
    keys.map((k) => k[0]),
    keys.map((k) => k[1]),
  );
  let a = new Float32Array(N);
  for (let i = 0; i < N; i++) a[i] = f(X0 + i);
  // Three box passes approximate a gaussian, giving continuous curvature.
  for (let pass = 0; pass < 3; pass++) {
    const b = new Float32Array(N);
    let sum = 0;
    const at = (i: number) => a[clamp(i, 0, N - 1)];
    for (let i = -blur; i <= blur; i++) sum += at(i);
    for (let i = 0; i < N; i++) {
      b[i] = sum / (blur * 2 + 1);
      sum += at(i + blur + 1) - at(i - blur);
    }
    a = b;
  }
  return a;
}

const zs = sampled(Z_KEYS, 9);
const ys = sampled(Y_KEYS, 9);

function hermite(a: Float32Array, x: number) {
  const f = clamp(x - X0, 1, N - 3);
  const i = Math.floor(f);
  const t = f - i;
  const p0 = a[i - 1];
  const p1 = a[i];
  const p2 = a[i + 1];
  const p3 = a[i + 2];
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

export const trackZ = (x: number) => hermite(zs, x);
export const trackY = (x: number) => hermite(ys, x);

const arc = new Float64Array(N);
for (let i = 1; i < N; i++) {
  arc[i] = arc[i - 1] + Math.hypot(1, zs[i] - zs[i - 1], ys[i] - ys[i - 1]);
}

/** Distance along the rails at a given x, and back again. */
export function sOfX(x: number) {
  const f = clamp(x - X0, 0, N - 1.001);
  const i = Math.floor(f);
  return arc[i] + (arc[i + 1] - arc[i]) * (f - i);
}

export function xOfS(s: number) {
  let lo = 0;
  let hi = N - 1;
  if (s <= 0) return X0;
  if (s >= arc[hi]) return X1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arc[mid] <= s) lo = mid;
    else hi = mid;
  }
  return X0 + lo + (s - arc[lo]) / (arc[hi] - arc[lo]);
}

export interface Frame {
  pos: THREE.Vector3;
  /** Direction of travel. */
  fwd: THREE.Vector3;
  /** Toward the visitor's side of the line. */
  near: THREE.Vector3;
  x: number;
}

export const makeFrame = (): Frame => ({
  pos: new THREE.Vector3(),
  fwd: new THREE.Vector3(1, 0, 0),
  near: new THREE.Vector3(0, 0, -1),
  x: 0,
});

export function frameAtX(x: number, out: Frame) {
  const e = 0.5;
  out.x = x;
  out.pos.set(x, trackY(x), trackZ(x));
  out.fwd.set(2 * e, trackY(x + e) - trackY(x - e), trackZ(x + e) - trackZ(x - e)).normalize();
  out.near.set(out.fwd.z, 0, -out.fwd.x).normalize();
  return out;
}

export const frameAt = (s: number, out: Frame) => frameAtX(xOfS(s), out);

/** Extrude a cross-section, given as [across, up] pairs, along the line. */
export function sweep(
  section: [number, number][],
  x0: number,
  x1: number,
  step: number,
  color: (x: number, k: number, c: THREE.Color) => void,
  opts: { offset?: number; wobble?: (x: number, k: number) => number } = {},
) {
  const rows = Math.max(2, Math.ceil((x1 - x0) / step) + 1);
  const m = section.length;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const f = makeFrame();
  const c = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    const x = x0 + ((x1 - x0) * r) / (rows - 1);
    frameAtX(x, f);
    // Duplicate vertices per face so the profile keeps its hard edges.
    for (let k = 0; k < m - 1; k++)
      for (const q of [k, k + 1]) {
        const across = section[q][0] + (opts.offset ?? 0);
        const up = section[q][1] + (opts.wobble ? opts.wobble(x, q) : 0);
        pos.push(f.pos.x - f.near.x * across, f.pos.y + up, f.pos.z - f.near.z * across);
        color(x, q, c);
        col.push(c.r, c.g, c.b);
      }
  }
  const w = (m - 1) * 2;
  for (let r = 0; r < rows - 1; r++)
    for (let k = 0; k < m - 1; k++) {
      const a = r * w + k * 2;
      const b = a + 1;
      idx.push(a, b, a + w, b, b + w, a + w);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
