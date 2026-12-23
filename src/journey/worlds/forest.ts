import * as THREE from "three";
import { Kit, paint, surf } from "../kit";
import { M, surface } from "../materials";
import { clamp, fbm, lerp, noise2, noise3, rng, smooth } from "../math";
import {
  Glows, S, bed, boulder, col, halt, instances, lampPost, lookout, mist, motes, person, shafts, terrain, trackBed, tuft,
  viaduct, type Item, type World,
} from "../scenery";
import { STOP_X, trackY, trackZ } from "../track";
import { flowing } from "../water";

const WATER = 5.4;
const FALL = { x: 473, d: 35 };
const riverX = (d: number) => 452 + (d > 0 ? d * 0.62 : d * 0.34) + Math.sin(d * 0.12) * 2.2;
/** The footpath wanders from the halt to the hollow oak. */
const OAK = { x: 508, d: 25 };
const pathX = (d: number) => lerp(495, OAK.x, smooth(2, 23, d)) + Math.sin(d * 0.35) * 1.5;

function ground(x: number, z: number) {
  const d = z - trackZ(x);
  const ty = trackY(x);
  let h = ty - 0.7 + fbm(x * 0.035, z * 0.035, 4) * 5.4 - 2.6 * smooth(6, 30, -d) + 5.4 * smooth(8, 27, d) + 6 * smooth(34, 80, d);
  const crag = smooth(436, 456, x) * (1 - smooth(500, 524, x));
  h += crag * smooth(33, 38, d + noise2(x * 0.16, 5) * 3) * (19 + noise2(x * 0.07, z * 0.07) * 6);
  h += (1 - smooth(394, 424, x)) * smooth(7, 11, Math.abs(d)) * 26;
  h = bed(x, d, lookout(x, d, h), 2.9, 5);
  if (d > 1 && d < 25) h -= (1 - smooth(0.7, 2.0, Math.abs(x - pathX(d)))) * 0.22;
  if (d < 33) {
    const w = Math.abs(x - riverX(d));
    h = lerp(WATER - 1.5, h, smooth(2.6, 5.6, w + noise2(x * 0.4, z * 0.4) * 0.8));
  }
  const pool = Math.hypot((x - FALL.x) / 9, (d - 27) / 7);
  h = lerp(WATER - 2, h, smooth(0.75, 1.25, pool));
  return h;
}

/** An ancient trunk: buttressed at the foot, fluted, thirty-odd metres tall. */
function trunk(seed: number, lobes: number) {
  const seg = 30;
  const rows = 26;
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, rows, true);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const t = v.y + 0.5;
    const h = Math.pow(t, 1.5) * 36;
    const a = Math.atan2(v.z, v.x);
    const root = Math.pow(Math.max(0, Math.cos(a * lobes * 0.5 + seed)), 2.2) * 1.5 * Math.exp(-h * 0.72);
    const flute = 1 + 0.12 * Math.sin(a * lobes + seed * 2 + h * 0.09) + noise3(Math.cos(a) * 1.7 + seed, h * 0.16, Math.sin(a) * 1.7) * 0.3;
    const q = (1.0 * (1 - t * 0.42) + 0.55 * Math.exp(-h * 0.5)) * flute + root;
    const lean = Math.sin(h * 0.05 + seed) * 0.7;
    p.setXYZ(i, Math.cos(a) * q + lean, h - 0.7, Math.sin(a) * q + Math.cos(h * 0.045 + seed) * 0.5);
  }
  g.computeVertexNormals();
  const bark = col("#3b2c24");
  const pale = col("#6b5444");
  const moss = col("#2f6b43");
  return paint(g, (x, y, z, ny, c) => {
    c.copy(bark).lerp(pale, clamp(0.4 + noise3(x * 1.4, y * 0.35, z * 1.4) * 1.3));
    c.lerp(moss, clamp(smooth(7, 0, y) * 0.75 + ny * 0.5 + noise3(x * 0.8, y * 0.5, z * 0.8) * 0.7 - 0.1));
    c.multiplyScalar(0.62 + 0.38 * smooth(-0.5, 2.5, y));
  });
}

/** Mushrooms are lit from within, brightest at the gills. */
function mushroom(kind: 0 | 1 | 2, fine: boolean) {
  const k = new Kit();
  const seg = fine ? 22 : 9;
  const stem = surf("#e6f2dc", 0.7, 0, 0.5);
  const cap = surf("#ffffff", 0.5, 0, 0.95, (_x, y, _z, ny, c) => c.multiplyScalar(0.55 + 0.45 * clamp(y) - (ny > 0.8 ? 0.06 : 0)));
  const gill = surf("#ffffff", 0.9, 0, 2.3);
  const spot = surf("#fff8e4", 0.7, 0, 1.0);
  const one = (x: number, z: number, h: number, w: number, tilt: number) =>
    k.at(x, 0, z, tilt * 9, 1, () => {
      k.lathe(stem, [[0.1 * w, -0.1], [0.075 * w, h * 0.35], [0.06 * w, h * 0.7], [0.075 * w, h * 0.98]], 0, 0, 0, fine ? 12 : 6);
      if (fine) k.lathe(stem, [[0.075 * w, h * 0.66], [0.15 * w, h * 0.6], [0.16 * w, h * 0.585], [0.07 * w, h * 0.64]], 0, 0, 0, 12);
      const y = h * 0.92;
      const prof: [number, number][] =
        kind === 0
          ? [[0.36, -0.03], [0.39, 0.02], [0.36, 0.14], [0.27, 0.27], [0.14, 0.35], [0, 0.375]]
          : kind === 1
            ? [[0.55, 0.0], [0.575, 0.035], [0.5, 0.1], [0.32, 0.17], [0.14, 0.2], [0, 0.205]]
            : [[0.24, -0.2], [0.27, -0.13], [0.255, 0.08], [0.19, 0.27], [0.09, 0.39], [0, 0.42]];
      const e: [number, number] = prof[0];
      k.lathe(cap, prof.map(([a, b]) => [a * w, y + b * w] as [number, number]), 0, 0, 0, seg);
      k.lathe(gill, [[0.05 * w, y - 0.01], [e[0] * 0.7 * w, y + (e[1] + 0.03) * w], [e[0] * w, y + e[1] * w]], 0, 0, 0, seg);
      for (let i = 0; i < (fine ? 9 : 0); i++) {
        const a = i * 2.4;
        const t = 0.25 + ((i * 0.37) % 1) * 0.55;
        const j = Math.min(prof.length - 2, 1 + Math.floor((1 - t) * (prof.length - 2)));
        const [pr, py] = prof[j];
        k.sphere(spot, 0.034 * w * (0.7 + ((i * 0.61) % 1) * 0.8), Math.cos(a) * pr * w, y + py * w + 0.004, Math.sin(a) * pr * w, 7, 1, 0.4, 1);
      }
    }, 0, tilt);
  one(0, 0, 1, 1, 0.05);
  if (kind !== 1) {
    one(0.42, 0.2, 0.6, 0.6, -0.12);
    one(-0.3, 0.34, 0.42, 0.46, 0.16);
    one(0.12, -0.4, 0.34, 0.36, -0.1);
  }
  return k.build();
}

function fern(seed: number) {
  const r = rng(seed);
  const pos: number[] = [];
  const idx: number[] = [];
  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2 + r() * 0.5;
    const len = 0.7 + r() * 0.5;
    const s = pos.length / 3;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const q = t * len;
      const y = Math.sin(t * 1.9) * 0.55 * len;
      const w = 0.12 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) + 0.01;
      const cx = Math.cos(a) * q;
      const cz = Math.sin(a) * q;
      pos.push(cx - Math.sin(a) * w, y - w * 0.3, cz + Math.cos(a) * w, cx, y, cz, cx + Math.sin(a) * w, y - w * 0.3, cz - Math.cos(a) * w);
    }
    for (let i = 0; i < 4; i++) {
      const o = s + i * 3;
      idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const D = col("#163d2a");
  const L = col("#5fae6a");
  return paint(g, (x, y, z, _n, c) => c.copy(D).lerp(L, clamp(Math.hypot(x, z) * 0.7 + y * 0.35)));
}

/** A gnarled root or branch, thick to thin. */
export function limb(pts: [number, number, number][], r0: number, r1: number, seed: number, seg = 34, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const p = g.attributes.position;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(p, k).sub(c);
      const n = 1 + noise3(c.x * 0.5 + v.x + seed, c.y * 0.5 + v.y, c.z * 0.5 + v.z) * 0.55;
      v.multiplyScalar(lerp(r0, r1, i / seg) * n).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

export function forest(): World {
  const group = new THREE.Group();
  const r = rng(77);
  const gl = new Glows();
  const k = new Kit();

  const moss = col("#3a7346");
  const deep = col("#214a34");
  const soil = col("#3b2f24");
  const rock = col("#4a5450");
  const sand = col("#8c7a58");
  group.add(
    terrain({
      x0: 390, x1: 612, near: 76, far: 104, nx: 170, nz: 110, height: ground,
      material: surface({ ground: { scale: 0.16, tint: 0.75, bump: 1.5, strata: 0.4 }, trainLight: 1.3, params: { roughness: 0.96 } }),
      color: (x, z, d, y, up, c) => {
        c.copy(moss).lerp(deep, clamp(0.5 + noise2(x * 0.09, z * 0.09) * 1.1));
        c.lerp(soil, clamp(noise2(x * 0.21 + 9, z * 0.21) * 1.2) * 0.8);
        c.lerp(rock, smooth(0.8, 0.55, up));
        if (y < WATER + 0.6) c.lerp(col("#27352f"), 0.8);
        if (d > 1 && d < 25) c.lerp(sand, (1 - smooth(0.5, 1.5, Math.abs(x - pathX(d)) + noise2(x, z) * 0.4)) * 0.85);
      },
    }),
  );

  // The great trees
  const kinds = [trunk(1.3, 6), trunk(4.1, 7), trunk(7.7, 5)];
  const stands: Item[][] = [[], [], []];
  const crowns: Item[] = [];
  const plant = (x: number, d: number, s: number) => {
    const z = trackZ(x) + d;
    const i = stands[0].length <= stands[1].length ? (stands[0].length <= stands[2].length ? 0 : 2) : stands[1].length <= stands[2].length ? 1 : 2;
    stands[i].push({ x, y: ground(x, z), z, sx: s, sy: 0.85 + s * 0.12, sz: s, ry: r() * 6.3, c: col("#ffffff").multiplyScalar(0.75 + r() * 0.4) });
    for (let j = 0; j < 4; j++)
      crowns.push({ x: x + (r() - 0.5) * 13, y: 25 + r() * 11, z: z + (r() - 0.5) * 13, sx: 5.5 + r() * 4, sy: 3 + r() * 2.4, sz: 5.5 + r() * 4, ry: r() * 6 });
  };
  // Placed by hand around the shots, then scattered into the dark behind.
  for (const [x, d, s] of [
    [416, 9, 1.8], [428, 17, 2.4], [404, 13, 2.2], [441, 11, 1.7], [462, 15.5, 1.5], [482, 21, 1.9], [521, 12, 2.1], [516, 34, 2.6],
    [532, 24, 2.5], [545, 11, 1.9], [557, 19, 2.6], [571, 10.5, 2.0], [497, 44, 2.4], [540, 40, 2.8], [413, -8.4, 1.5], [436, -13, 2.0],
    [463, -17, 1.9], [520, -9.2, 1.4], [536, -15, 2.1], [556, -9.5, 1.6], [470, -34, 2.6], [508, -40, 2.4], [570, -16, 2.2], [424, -26, 2.5],
  ])
    plant(x, d, s);
  for (let i = 0; i < 400 && stands.flat().length < 92; i++) {
    const x = 398 + r() * 206;
    const d = 30 + r() * 66;
    if (Math.hypot(x - FALL.x, d - FALL.d) < 12 || (Math.abs(x - OAK.x) < 8 && d < 34)) continue;
    if (stands.flat().some((t) => Math.hypot(t.x - x, t.z - trackZ(x) - d) < 6.5)) continue;
    plant(x, d, 1.3 + r() * 1.7);
  }
  stands.forEach((s, i) => group.add(instances(kinds[i], M.plain, s)));
  const leafy1 = crowns.filter((c) => c.z - trackZ(c.x) < 34);
  group.add(instances(tuft(4, "#0f2c20", "#2f6a45", 5, 2), M.canopy, leafy1, false, false));
  group.add(instances(tuft(4, "#0f2c20", "#2f6a45", 4, 1), M.canopy, crowns.filter((c) => !leafy1.includes(c)), false, false));

  // The hollow oak, with someone at home
  {
    const z = trackZ(OAK.x) + OAK.d;
    const y = ground(OAK.x, z);
    const s = 3.3;
    group.add(instances(kinds[1], M.plain, [{ x: OAK.x, y, z, sx: s, sy: 1.05, sz: s, ry: 0.4 }]));
    k.at(OAK.x - 0.6, y, z - 4.25, 0, 1, () => {
      const door = surf("#7c3f1f", 0.5, 0, 0.12);
      k.cylZ(surf("#5a4433", 0.9), 1.02, 0.5, 0, 1.0, 0.1, 26);
      k.cylZ(door, 0.86, 0.56, 0, 1.0, 0.05, 26);
      for (let i = -2; i <= 2; i++) k.box(surf("#5b2b14", 0.7), 0.025, 1.6, 0.03, i * 0.28, 1.0, -0.24);
      k.torus(S.brass, 0.88, 0.05, 0, 1.0, -0.22, 0, 0, 0, 30);
      k.cylZ(surf("#ffb758", 1, 0, 3.4), 0.24, 0.06, 0, 1.28, -0.25, 16);
      k.torus(S.brass, 0.25, 0.03, 0, 1.28, -0.28, 0, 0, 0, 18);
      k.sphere(S.brass, 0.05, 0.52, 0.95, -0.27, 8);
      for (let i = 0; i < 3; i++) k.cyl(surf("#6b665f", 1), 0.95 - i * 0.12, 1.0 - i * 0.12, 0.16, 0, -0.12 - i * 0.16 + 0.16, -0.7 - i * 0.5, 14);
      for (const [wx, wy, wr] of [[-0.9, 3.6, 0.34], [0.95, 4.7, 0.3], [-0.2, 6.5, 0.36], [0.8, 8.6, 0.28]]) {
        const inz = 0.55 + wy * 0.13;
        k.cylZ(surf("#4c382a", 0.9), wr + 0.12, 0.7, wx, wy, inz, 18);
        k.cylZ(S.window, wr, 0.76, wx, wy, inz, 18);
        k.box(S.wood, wr * 2, 0.045, 0.05, wx, wy, inz - 0.4);
        k.box(S.wood, 0.045, wr * 2, 0.05, wx, wy, inz - 0.4);
        gl.add(OAK.x - 0.6 + wx, y + wy, z - 4.25 + inz - 0.6, 2.6, "#ffab50", 0.55, 0.1);
      }
      k.cyl(S.iron, 0.02, 0.02, 0.6, -1.3, 2.35, -0.4, 5);
      k.sphere(S.lampGlass, 0.13, -1.3, 2.0, -0.4, 10);
    });
    gl.add(OAK.x - 0.6, y + 1.2, z - 5, 5, "#ffb055", 0.6, 0.1);
  }
  for (let i = 0; i < 6; i++) {
    const d = 4.5 + i * 3.1;
    const x = pathX(d) + (i % 2 ? 1.5 : -1.5);
    const z = trackZ(x) + d;
    k.cyl(S.wood, 0.04, 0.06, 1.1, x, ground(x, z) + 0.5, z, 6);
    k.cyl(S.lampGlass, 0.09, 0.07, 0.2, x, ground(x, z) + 1.12, z, 6);
    k.cyl(S.iron, 0.02, 0.13, 0.1, x, ground(x, z) + 1.27, z, 6);
    gl.add(x, ground(x, z) + 1.12, z, 1.9, "#ffb45a", 0.7, 0.2);
  }

  // Mushrooms, from thimbles to umbrellas
  const caps: Item[][] = [[], [], []];
  const hue = ["#3fd9c0", "#57e0b4", "#f2b04a", "#62c8e6", "#ffc46b"];
  const grow = (x: number, d: number, s: number, kind: number, h: number) => {
    const z = trackZ(x) + d;
    const y = ground(x, z) - 0.05;
    if (y < WATER + 0.3) return;
    caps[kind].push({ x, y, z, s, ry: r() * 6, c: col(hue[h]) });
    if (s > 0.8) gl.add(x, y + s * 0.95, z, s * 2.1, hue[h], 0.62, 0.25);
  };
  for (const [x, d, s, kd, h] of [
    [486, 8, 3.1, 1, 0], [483.4, 9.4, 2.0, 1, 1], [488.6, 10.5, 1.5, 0, 0], [501, 7.6, 2.3, 0, 2], [503.6, 9.2, 1.5, 2, 4], [479, 14, 4.4, 1, 3],
    [515, 7, 2.6, 1, 0], [512.6, 9, 1.7, 0, 1], [530, 8.4, 3.2, 1, 2], [527, 10, 1.9, 2, 4], [434, 8, 3.0, 1, 0], [431, 10, 1.9, 0, 3],
    [444, 9.5, 2.2, 0, 1], [421, 7, 2.1, 2, 2], [410, 7.5, 2.8, 1, 1], [552, 7.4, 2.7, 0, 0], [549, 9, 1.6, 2, 1], [566, 8, 2.4, 1, 2],
    [497, 17, 3.8, 1, 1], [505, 15, 2.2, 0, 0], [519, 20, 4.6, 1, 0], [458, 21, 2.6, 0, 2], [485, 30, 4.2, 1, 1],
    [474, -6.6, 1.3, 0, 0], [506, -6.4, 1.1, 2, 2], [512, -7.4, 1.7, 1, 1], [448, -7.6, 1.8, 1, 3], [532, -6.8, 1.5, 0, 0], [424, -6.8, 1.4, 0, 2],
  ])
    grow(x, d, s, kd, h);
  for (let i = 0; i < 260; i++) {
    const x = 400 + r() * 196;
    const d = (r() < 0.3 ? -1 : 1) * (4.2 + Math.pow(r(), 1.5) * 34);
    if (d < 0 && d > -13 && Math.abs(x - STOP_X[1]) < 8) continue;
    grow(x, d, 0.28 + r() * r() * 1.0, Math.floor(r() * 3), Math.floor(r() * 5));
  }
  for (const i of [0, 1, 2] as const) {
    group.add(instances(mushroom(i, true), M.kit, caps[i].filter((c) => c.s! > 1.05), false));
    group.add(instances(mushroom(i, false), M.kit, caps[i].filter((c) => c.s! <= 1.05), false));
  }

  const ferns: Item[] = [];
  for (let i = 0; i < 2600 && ferns.length < 1300; i++) {
    const x = 398 + r() * 204;
    const d = (r() < 0.36 ? -1 : 1) * (3.3 + Math.pow(r(), 1.5) * 34);
    const z = trackZ(x) + d;
    const y = ground(x, z);
    if (y < WATER + 0.5 || (d > 0 && d < 26 && Math.abs(x - pathX(d)) < 1.3) || noise2(x * 0.14, z * 0.14) < -0.16) continue;
    if (d > 27 && Math.abs(x - FALL.x) < 9) continue;
    if (d < 0 && d > -13 && Math.abs(x - STOP_X[1]) < 5) continue;
    const s = 0.55 + r() * 1.05;
    ferns.push({ x, y: y - 0.04, z, sx: s, sy: s * (0.8 + r() * 0.6), sz: s, ry: r() * 6, c: col("#ffffff").multiplyScalar(0.6 + r() * 0.65) });
  }
  const leafy = surface({ sway: 0.03, translucent: 0.8, params: { roughness: 0.85, side: THREE.DoubleSide } });
  group.add(instances(fern(6), leafy, ferns, false));

  const stones: Item[] = [];
  for (let i = 0; i < 150; i++) {
    const near = r() < 0.6;
    const d = near ? -44 + r() * 74 : (r() < 0.4 ? -1 : 1) * (5 + r() * 34);
    const x = near ? riverX(d) + (r() < 0.5 ? -1 : 1) * (2.2 + r() * 2.8) : 400 + r() * 196;
    if (Math.abs(d) < 3.6 || (d < 0 && Math.abs(x - STOP_X[1]) < 8)) continue;
    const z = trackZ(x) + d;
    const s = 0.3 + r() * r() * 2.2;
    stones.push({ x, y: Math.max(ground(x, z), WATER - 0.5) + s * 0.1, z, sx: s * 1.3, sy: s, sz: s, ry: r() * 6 });
  }
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI;
    stones.push({ x: FALL.x + Math.cos(a) * (5 + r() * 5), y: WATER - 0.2 + r(), z: trackZ(FALL.x) + 28 + Math.sin(a) * 7, s: 0.8 + r() * 1.7, ry: r() * 6 });
  }
  group.add(instances(boulder(9, "#46524d", "#3f7a49", 0.36, 5), M.plain, stones));

  // The veil falls, its pool, and the river that runs beneath the line
  const W = 8.4;
  const sheet = new THREE.PlaneGeometry(1, 1, 10, 26);
  {
    const p = sheet.attributes.position;
    const top = 30.5;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i);
      const v = p.getY(i) + 0.5;
      const t = 1 - v;
      const drop = clamp((t - 0.13) / 0.87);
      const y = t < 0.13 ? top + 0.5 - t * 4 : lerp(top, WATER, Math.pow(drop, 1.12));
      const d = t < 0.13 ? lerp(43, 36.4, t / 0.13) : 36.4 - Math.sqrt(drop) * 4.4;
      const w = W * (0.8 + t * 0.35);
      p.setXYZ(i, FALL.x + u * w + noise2(v * 4, u * 3) * 0.4, y, trackZ(FALL.x) + d + Math.cos(u * 6) * 0.5);
    }
    sheet.computeVertexNormals();
  }
  group.add(flowing(sheet, { speed: 0.34, stretch: [0.9, 1.5], body: "#3c9a94", foam: "#dffcf0", opacity: 0.72, fall: true }));
  const pool = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  pool.scale(12, 1, 9.5).translate(FALL.x, WATER, trackZ(FALL.x) + 27);
  group.add(flowing(pool, { speed: 0.02, stretch: [2.2, 2.2], body: "#0f4a48", foam: "#7fe0cc", opacity: 0.94 }));
  const run = new THREE.PlaneGeometry(1, 1, 6, 60);
  {
    const p = run.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = p.getY(i) + 0.5;
      const d = lerp(-72, 27, v);
      const x = riverX(d) + p.getX(i) * 9.4;
      p.setXYZ(i, x, WATER - 0.02 - (1 - v) * 0.4, trackZ(x) + d);
    }
    run.computeVertexNormals();
  }
  group.add(flowing(run, { speed: 0.075, stretch: [1.4, 9], body: "#0f4a48", foam: "#a8f0dc", opacity: 0.92 }));
  gl.add(FALL.x, WATER + 2, trackZ(FALL.x) + 30, 9, "#9ff0d4", 0.3, 0.05);

  group.add(trackBed(394, 604, { ballast: "#5c5a50", sleeper: "#43342a" }));
  group.add(
    viaduct(444.5, 459.5, { bay: 15, ground: () => 2, stone: surf("#6f756a", 0.95), trim: surf("#8f9484", 0.9) }),
  );

  // Gate of roots: the forest lets the line go
  {
    const x = 584;
    const z = trackZ(x);
    const y = trackY(x) - 1;
    const wood = surf("#4a382c", 0.95, 0, 0, (px, py, pz, ny, c) => {
      c.multiplyScalar(0.75 + noise3(px * 0.5, py * 0.5, pz * 0.5) * 0.6);
      if (ny > 0.35) c.lerp(col("#2f6b43"), 0.6);
    });
    for (let i = 0; i < 8; i++) {
      const ox = (i % 4) * 2.4 - 3.6;
      const e = i < 4 ? -1 : 1;
      const w = 9.6 + (i % 3) * 1.1;
      k.geo(
        wood,
        limb(
          [[ox * 1.5, -1.5, e * (w + 3.2)], [ox, 3.5, e * w], [ox * 0.7, 9.5, e * (w - 1.8)], [ox * 0.4, 14, e * 4.6], [0, 18.5, e * 0.8], [0, 30, e * 0.4]],
          1.05 + (i % 2) * 0.35, 1.9, i * 3.1,
        ),
        x, y, z,
      );
    }
    for (let i = 0; i < 9; i++) {
      const a = 0.35 + (i / 8) * (Math.PI - 0.7);
      const gx = x - 4 - (i % 2) * 1.2;
      const gy = y + 1 + Math.sin(a) * 10.5;
      const gz = z + Math.cos(a) * 9.2;
      k.sphere(surf("#ffc46b", 1, 0, 4), 0.17, gx, gy, gz, 8);
      gl.add(gx, gy, gz, 2.4, "#ffb450", 0.6, 0.2);
    }
  }

  group.add(
    halt(1, gl, {
      ground, deck: surf("#5a4a38", 0.9),
      props: (h, y) => {
        h.within(new THREE.Matrix4().makeTranslation(-1.2, y, -2.9), () => {
          h.lathe(surf("#e9f3dc", 0.7, 0, 0.4), [[0.07, 0], [0.05, 0.3], [0.06, 0.42]], 0, 0, 0, 10);
          h.lathe(surf("#e8a53c", 0.5, 0, 0.8), [[0.28, 0.4], [0.3, 0.45], [0.2, 0.6], [0, 0.66]], 0, 0, 0, 18);
        });
        h.cyl(surf("#8a6238", 0.8), 0.26, 0.2, 0.34, -0.6, y + 0.2, -2.95, 14);
        for (let i = 0; i < 6; i++) h.sphere(surf(i % 2 ? "#c9543a" : "#d9a441", 0.6), 0.09, -0.6 + Math.cos(i) * 0.13, y + 0.4, -2.95 + Math.sin(i) * 0.13, 7);
        person(h, 1.05, y + 0.03, -2.8, 1.2, "#2f5a3e", { hat: "#6b3a1e", lantern: true });
      },
    }),
  );
  lampPost(k, gl, 487.5, ground(487.5, trackZ(487.5) + 4.4), trackZ(487.5) + 4.4, 2.8);
  group.add(k.mesh(M.kit), gl.mesh());

  const beams: Parameters<typeof shafts>[0] = [];
  for (let i = 0; i < 18; i++) {
    const x = 404 + r() * 176;
    const d = 6 + r() * 30;
    if (x > 462 && x < 492) continue;
    beams.push({ x, y: 4 + r() * 2, z: trackZ(x) + d, len: 34, w: 1.3 + r() * 2.8, a: 0.42 + r() * 0.4 });
  }
  for (const [x, d, w, a] of [[500, 23, 2.6, 0.8], [512, 14, 2.4, 0.8], [521, 24, 3.2, 0.7]]) beams.push({ x, y: 5, z: trackZ(x) + d, len: 36, w, a });
  group.add(shafts(beams, "#8fe6b4"));

  const fog: Parameters<typeof mist>[0] = [];
  for (let i = 0; i < 26; i++) {
    const x = 400 + r() * 196;
    fog.push({ x, y: 8 + r() * 3.5, z: trackZ(x) + 12 + r() * 60, w: 20 + r() * 22, h: 2.4 + r() * 3.4, a: 0.62 });
  }
  fog.push({ x: FALL.x, y: 9, z: trackZ(FALL.x) + 27, w: 15, h: 6, a: 0.8 }, { x: FALL.x - 3, y: 7, z: trackZ(FALL.x) + 24, w: 18, h: 3.4, a: 0.8 });
  group.add(mist(fog, { tint: "#d6fff0" }));
  group.add(
    motes({ count: 320, box: [44, 15, 44], velocity: [0.1, 0.05, 0.08], sway: 1.3, size: [0.022, 0.065], color: "#ffd46a", color2: "#8dffcf", power: 5.5, blink: 1, soft: 0.5 }),
  );

  return {
    group, span: [372, 599], ground,
    view: {
      eye: [491, 19, -9], look: [490, 17.4, 34],
      spots: [[485, ground(485, trackZ(485) + 30) + 4.1, trackZ(485) + 30], [FALL.x, 23, trackZ(FALL.x) + 35], [OAK.x - 0.6, ground(OAK.x, trackZ(OAK.x) + OAK.d) + 3.4, trackZ(OAK.x) + 20.5]],
    },
  };
}
