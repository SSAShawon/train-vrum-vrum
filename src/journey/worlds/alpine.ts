import * as THREE from "three";
import { Kit, surf } from "../kit";
import { M, surface } from "../materials";
import { clamp, fbm, lerp, noise2, ridged, rng, smooth } from "../math";
import {
  Glows, S, bed, boulder, col, fir, halt, house, instances, lampPost, land, lookout, mist, motes, person, telegraph, terrain,
  trackBed, viaduct, type Item, type World,
} from "../scenery";
import { STOP_X, trackY, trackZ } from "../track";
import { ice } from "../water";

const LAKE = { x: 262, d: 53, rx: 37, rd: 27, y: 12.7 };
const lakeR = (x: number, d: number) =>
  Math.hypot((x - LAKE.x) / LAKE.rx, (d - LAKE.d) / LAKE.rd) + noise2(x * 0.045, d * 0.045) * 0.16;

function ground(x: number, z: number) {
  const d = z - trackZ(x);
  const ty = trackY(x);
  let h = ty - 0.9 + fbm(x * 0.021, z * 0.021, 4) * 9;
  h -= 7 * smooth(7, 48, -d);
  h += 14 * smooth(74, 128, d);
  const v = smooth(286, 298, x) * (1 - smooth(328, 346, x)) * smooth(20, 32, d) * (1 - smooth(66, 92, d));
  h = lerp(h, 16.6 + (d - 28) * 0.24 + (x - 296) * 0.05 + noise2(x * 0.08, z * 0.08), v);
  h = lerp(LAKE.y - 1.4, Math.max(h, LAKE.y + 0.5), smooth(0.9, 1.16, lakeR(x, d)));
  const g = smooth(163, 184, x + noise2(z * 0.04, 3) * 8) * (1 - smooth(199, 219, x + noise2(z * 0.04, 9) * 8));
  h = bed(x, d, lookout(x, d, h));
  h = lerp(h, -6 + fbm(x * 0.05, z * 0.05, 3) * 5, g);
  const spur = smooth(332, 366, x) * smooth(7.2, 10.5, Math.abs(d));
  h += spur * (22 + ridged(x * 0.02, z * 0.02, 4) * 24);
  return lerp(-2.5, h, smooth(98, 126, x + noise2(z * 0.03, 1) * 10));
}

const PEAKS = [
  [240, 252, 122, 118], [160, 220, 96, 66], [352, 246, 96, 58], [70, 270, 120, 82], [456, 290, 130, 92], [330, 372, 140, 72], [206, 340, 130, 92],
];
function range(x: number, z: number) {
  let h = 6 + ridged(x * 0.012, z * 0.012, 5) * 22 * smooth(96, 160, z);
  for (const [px, pz, r, ph] of PEAKS) {
    const m = 1 - Math.hypot(x - px, z - pz) / r;
    if (m <= 0) continue;
    const e = ridged(x * 0.0155 + px, z * 0.0155, 6);
    h = Math.max(h, ph * (Math.pow(m, 1.12) * 0.78 + m * (e - 0.32) * 0.62));
  }
  return h;
}

export function alpine(): World {
  const group = new THREE.Group();
  const r = rng(21);
  const snow = col("#eef2fd");
  const blue = col("#c9d8f2");
  const stone = col("#56617c");
  const dark = col("#39435c");

  group.add(
    terrain({
      x0: 96, x1: 356, near: 120, far: 122, nx: 176, nz: 104, height: ground,
      material: surface({ ground: { scale: 0.06, tint: 0.1, bump: 0.5, sparkle: 2.2 }, params: { roughness: 0.88 } }),
      color: (x, z, d, y, up, c) => {
        c.copy(snow).lerp(blue, smooth(0.95, 0.75, up) * 0.6);
        c.lerp(stone, smooth(0.66, 0.44, up + noise2(x * 0.3, z * 0.3) * 0.12));
        c.lerp(dark, smooth(0.4, 0.2, up) * 0.6);
        c.lerp(col("#b9b4b4"), (1 - smooth(1.6, 3.6, Math.abs(d))) * 0.45);
        if (x > 350 && Math.abs(d) < 8) c.copy(col("#6b5f55"));
        if (y < 1.2) c.lerp(col("#5d7392"), 0.6);
      },
    }),
  );
  group.add(
    land({
      x0: -40, x1: 600, z0: 94, z1: 400, nx: 300, nz: 144, height: range,
      material: surface({ params: { roughness: 0.92 } }),
      color: (x, z, y, up, c) => {
        const n = noise2(x * 0.05, z * 0.05) * 0.08 + noise2(x * 0.3, z * 0.3) * 0.05;
        c.copy(dark).lerp(stone, clamp(0.5 + n * 5));
        c.lerp(snow, smooth(0.5, 0.64, up + n + smooth(20, 90, y) * 0.06) * smooth(2, 20, y + n * 60));
      },
    }),
  );
  group.add(ice({ level: LAKE.y, x0: 216, x1: 308, z0: 18, z1: 92 }));

  // Snow-laden firs
  const big: Item[] = [];
  const far: Item[] = [];
  for (let i = 0; i < 5200; i++) {
    const x = 104 + r() * 246;
    const d = (r() < 0.45 ? -1 : 1) * (6.5 + Math.pow(r(), 1.3) * 108);
    const z = trackZ(x) + d;
    if (fbm(x * 0.03 + 5, z * 0.03, 3) < 0.02 - smooth(60, 110, Math.abs(d)) * 0.1) continue;
    if (lakeR(x, d) < 1.16) continue;
    if (x > 286 && x < 340 && d > 18 && d < 74 && r() < 0.86) continue;
    if (x > 160 && x < 222) continue;
    // Keep the view open where the coach comes to rest.
    if (d < 0 && d > -46 && Math.abs(x - STOP_X[0]) < 15 - d * 0.34) continue;
    if (d < 0 && d > -50 && x < 306) continue;
    if (d < 0 && d > -26 && x > 330) continue;
    if (d > 0 && d < 34 && Math.abs(x - STOP_X[0]) < 15) continue;
    if (x > 344 && Math.abs(d) < 15) continue;
    const y = ground(x, z);
    if (y < 1.5) continue;
    const s = 3.6 + Math.pow(r(), 1.6) * 6.4;
    const it = { x, y: y - 0.25, z, sx: s * 1.05, sy: s, sz: s * 1.05, ry: r() * 6, c: col("#ffffff").multiplyScalar(0.84 + r() * 0.3) };
    (Math.abs(d) < 46 ? big : far).push(it);
    if (big.length + far.length > 900) break;
  }
  group.add(instances(fir(31, 0.6, 6, 9, "#143a33", "#3d7058"), M.leaf, big));
  group.add(instances(fir(32, 0.5, 4, 6, "#143a33", "#3d7058"), M.leaf, far, false));
  const slopes: Item[] = [];
  for (let i = 0; i < 1500 && slopes.length < 420; i++) {
    const x = 60 + r() * 380;
    const z = 104 + Math.pow(r(), 1.7) * 90;
    const y = range(x, z);
    if (y > 46 || fbm(x * 0.03, z * 0.03, 2) < -0.05) continue;
    const s = 5 + r() * 5;
    slopes.push({ x, y: y - 0.5, z, sx: s, sy: s, sz: s, ry: r() * 6 });
  }
  group.add(instances(fir(33, 0.42, 3, 5, "#1b4440", "#4a7a68"), M.leaf, slopes, false, false));

  const stones: Item[] = [];
  for (let i = 0; i < 90; i++) {
    const x = 120 + r() * 226;
    const d = (r() < 0.5 ? -1 : 1) * (5 + r() * 40);
    if (lakeR(x, d) < 1.02 || (d < 0 && Math.abs(x - STOP_X[0]) < 9)) continue;
    const z = trackZ(x) + d;
    const s = 0.4 + r() * r() * 2.6;
    stones.push({ x, y: ground(x, z), z, sx: s * 1.3, sy: s, sz: s, ry: r() * 6 });
  }
  group.add(instances(boulder(3, "#5d6884", "#f0f4ff", 0.32, 5), M.plain, stones));

  group.add(trackBed(112, 352, { ballast: "#8f8f98" }));
  group.add(
    viaduct(165, 217, {
      bay: 10.4, ground: () => -7,
      stone: surf("#a39a93", 0.95), trim: surf("#c8bdaf", 0.9),
    }),
  );

  // Silberhorn: chalets, a church, lamps in the snow
  const gl = new Glows();
  const k = new Kit();
  const walls = ["#8a5a3a", "#a06b42", "#754a30", "#e9dcc4", "#d8c3a0"].map((c) => surf(c, 0.9));
  const beam = surf("#4a2d1c", 0.85);
  const tile = surf("#5d4636", 0.9);
  const plots: [number, number, number, number][] = [
    [296, 31, 0.2, 1.0], [301.5, 36, -0.3, 1.15], [307, 31.5, 0.5, 0.95], [312.5, 36.5, 0.1, 1.05], [318, 31, -0.4, 0.9],
    [294.5, 42, 0.9, 1.0], [307, 44.5, -0.2, 1.1], [313, 47, 0.4, 1.0], [320, 42, 0.15, 1.1], [296, 51.5, -0.5, 0.95],
    [308, 54, 0.3, 1.0], [316, 56, -0.1, 1.05], [324, 51, 0.6, 1.0], [300, 60, 0.1, 0.9], [324, 34, 0.2, 0.9],
  ];
  const smoke: THREE.Vector3[] = [];
  plots.forEach(([x, d, ry, s], i) => {
    const z = trackZ(x) + d;
    const y = ground(x, z);
    const w = 3.4 * s;
    const h = 2.7 * s;
    house(k, gl, x, y, z, ry, { w, d: 3.9 * s, h, roof: 1.75 * s, wall: walls[i % 5], tile, beams: beam, snow: true, lit: 0.72, balcony: i % 2 === 0, over: 0.55 }, r);
    if (i % 3 === 0) smoke.push(new THREE.Vector3(x + Math.cos(ry) * w * 0.22, y + h + 2.6, z - Math.sin(ry) * w * 0.22));
  });
  {
    const x = 302.5;
    const z = trackZ(x) + 49;
    const y = ground(x, z);
    k.at(x, y, z, 0.25, 1, () => {
      const lime = surf("#efe6d4", 0.9);
      const slate = surf("#3e5063", 0.7);
      k.box(lime, 3.4, 4.6, 6.4, 0, 1.4, 0);
      const g = new THREE.Shape();
      g.moveTo(-1.95, 0);
      g.lineTo(1.95, 0);
      g.lineTo(0, 2.5);
      g.closePath();
      k.extrude(slate, g, 6.9, 0, 3.7, -3.45);
      for (const e of [-1, 1]) k.chamfer(S.snow, 3.0, 0.2, 6.7, 0.08, e * 1.02, 5.08, 0, 0, 0, -e * 0.905);
      k.box(lime, 2.1, 10, 2.1, 0, 4, -4.1);
      k.box(slate, 2.4, 0.24, 2.4, 0, 9.05, -4.1);
      k.cyl(slate, 0.03, 1.55, 5.6, 0, 11.9, -4.1, 4, 0, Math.PI / 4, 0);
      k.cyl(S.snow, 0.03, 0.62, 2.3, 0, 13.65, -4.1, 4, 0, Math.PI / 4, 0);
      k.sphere(S.brass, 0.14, 0, 14.85, -4.1, 8);
      k.box(S.brass, 0.05, 0.62, 0.05, 0, 15.2, -4.1);
      k.box(S.brass, 0.34, 0.05, 0.05, 0, 15.3, -4.1);
      for (const yy of [7.6]) for (const [ex, ez] of [[0, -1.07], [1.07, 0], [-1.07, 0]]) k.box(S.window, ex ? 0.08 : 0.6, 1.0, ez ? 0.08 : 0.6, ex, yy, -4.1 + ez);
      k.cylZ(surf("#f6ecd6", 0.6, 0, 0.9), 0.55, 0.08, 0, 5.8, -5.17, 20);
      k.torus(S.brass, 0.56, 0.05, 0, 5.8, -5.2, 0, 0, 0, 22);
      k.box(S.iron, 0.04, 0.4, 0.04, 0.05, 5.96, -5.24, 0, 0, -0.3);
      k.box(S.iron, 0.04, 0.28, 0.04, -0.1, 5.76, -5.24, 0, 0, 1.2);
      for (const e of [-1, 1]) for (let i = 0; i < 3; i++) k.box(S.window, 0.08, 1.5, 0.55, e * 1.7, 2.1, -1.8 + i * 1.8);
    });
    gl.add(x, y + 7.4, z - 4, 5, "#ffb055", 0.35, 0.05);
  }
  for (const [x, d] of [[293.5, 34], [299, 40], [305, 39.5], [311, 42], [316, 38.5], [303, 56], [310, 50]]) {
    const z = trackZ(x) + d;
    lampPost(k, gl, x, ground(x, z), z, 2.7);
  }

  // Lantern poles around the rink, and the villagers out on the ice
  const rink = { x: 279, d: 47 };
  const rz = trackZ(rink.x) + rink.d;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const px = rink.x + Math.cos(a) * 9;
    const pz = rz + Math.sin(a) * 6.2;
    k.cyl(S.wood, 0.05, 0.07, 2.2, px, LAKE.y + 1.1, pz, 6);
    k.sphere(surf("#ffbe6a", 1, 0, 5), 0.16, px, LAKE.y + 2.3, pz, 8);
    gl.add(px, LAKE.y + 2.3, pz, 1.8, "#ffab4f", 0.55, 0.2);
  }
  const coats = ["#8e2f2a", "#e0a33e", "#2e5f57", "#35507e", "#b8643a", "#6a3f63", "#d9c9a4"];
  const skaters = coats.map((c, i) => {
    const s = new Kit();
    person(s, 0, 0, 0, 0, c, { s: 1.05 });
    const m = s.mesh(M.kit);
    group.add(m);
    return { m, p: i * 0.9, q: 0.5 + (i % 3) * 0.2, w: 0.26 + (i % 4) * 0.05 };
  });

  // A cable car climbing from the village to the glacier
  const A = new THREE.Vector3(321, ground(321, trackZ(321) + 62) + 6, trackZ(321) + 62);
  // The upper station takes the highest shelf on this side of the mountain.
  const B = new THREE.Vector3();
  for (let x = 252; x <= 284; x += 2)
    for (let z = 176; z <= 222; z += 2) {
      const y = range(x, z) + 5;
      if (y > B.y) B.set(x, y, z);
    }
  k.box(surf("#7a5537", 0.9), 4.4, 5, 3.6, A.x, A.y - 3.4, A.z);
  k.chamfer(S.snow, 5, 0.4, 4.2, 0.14, A.x, A.y - 0.7, A.z);
  k.box(S.window, 0.1, 1.2, 2.2, A.x - 2.2, A.y - 2.4, A.z);
  for (const o of [-0.9, 0.9]) k.rod(S.iron, [A.x + o, A.y, A.z], [B.x + o, B.y, B.z], 0.035, 4);
  k.box(surf("#6e6660", 0.9), 5, 12, 4, B.x, B.y - 5.4, B.z);
  k.chamfer(S.snow, 6, 0.7, 5, 0.2, B.x, B.y + 0.9, B.z);
  k.box(S.window, 3.4, 1.1, 4.1, B.x, B.y - 1, B.z);
  const cabins = [-0.9, 0.9].map((o) => {
    const c = new Kit();
    c.chamfer(surf("#8f2f27", 0.5), 2.0, 0.8, 1.5, 0.1, 0, -2.2, 0);
    c.box(S.window, 1.9, 0.62, 1.4, 0, -1.55, 0);
    c.chamfer(surf("#e8dcc2", 0.6), 2.1, 0.22, 1.6, 0.08, 0, -1.14, 0);
    c.rod(S.iron, [0, -1.1, 0], [0, 0, 0], 0.05);
    const m = c.mesh(M.kit, false);
    group.add(m);
    return { m, o };
  });

  group.add(telegraph(k, 222, 344, 4.6, 15.2, ground, 5.2));
  group.add(
    halt(0, gl, {
      ground,
      props: (h, y) => {
        h.chamfer(S.snow, 3.4, 0.08, 0.5, 0.03, 0, y + 0.07, -3.08);
        h.chamfer(S.snow, 2.9, 0.1, 0.14, 0.04, -3.9, 1.6, -2.55);
        h.chamfer(S.snow, 0.44, 0.09, 0.44, 0.03, 2.1, y - 1.2 + 3.9, -3.0);
        // Sledge, skis and a trunk waiting for the guard
        for (const e of [-0.2, 0.2]) h.tube(S.plank, [[-1.45, y + 0.12, -2.55 + e], [-0.75, y + 0.1, -2.55 + e], [-0.5, y + 0.22, -2.55 + e]], 0.025, 10, 5);
        for (let i = 0; i < 4; i++) h.box(surf("#a5402f", 0.7), 0.13, 0.03, 0.5, -1.4 + i * 0.2, y + 0.22, -2.55);
        for (const e of [0, 0.14]) h.box(surf("#c9893f", 0.6), 0.07, 1.75, 0.03, 1.36 + e, y + 0.9, -3.1, 0.1, 0, 0.06);
        h.chamfer(surf("#6a3b22", 0.6), 0.8, 0.44, 0.46, 0.04, -1.05, y + 0.29, -3.0 + 0.1);
        person(h, 1.0, y + 0.03, -2.75, 0.9, "#28406a", { hat: "#1b2438", lantern: true });
      },
    }),
  );
  group.add(k.mesh(M.kit));
  group.add(gl.mesh());

  const fog: Parameters<typeof mist>[0] = [];
  for (let i = 0; i < 12; i++) fog.push({ x: 160 + r() * 64, y: -2 + r() * 7, z: -50 + r() * 150, w: 26 + r() * 20, h: 5 + r() * 5, a: 0.7 });
  for (let i = 0; i < 20; i++) fog.push({ x: 60 + r() * 420, y: 22 + r() * 34, z: 112 + r() * 60, w: 46 + r() * 46, h: 5 + r() * 7, a: 0.62 });
  group.add(mist(fog, { tint: "#fff4ee" }));
  group.add(
    motes({ count: 1000, box: [56, 30, 56], velocity: [-0.7, -1.15, 0.4], sway: 0.5, size: [0.022, 0.06], color: "#ffffff", power: 1.5, additive: false, soft: 0.45 }),
  );

  return {
    group, span: [120, 386], ground, smoke,
    view: {
      eye: [259, 32, -17], look: [272, 23.5, 90], fov: 52,
      spots: [[rink.x, LAKE.y + 2, rz], [303, 33, trackZ(303) + 45], [241, 106, 250]],
    },
    update: (t) => {
      for (const s of skaters) {
        const a = t * s.w + s.p;
        const x = rink.x + Math.cos(a) * (3 + s.q * 5);
        const z = rz + Math.sin(a) * (1.6 + s.q * 4) + Math.sin(a * 2 + s.p) * 0.8;
        s.m.position.set(x, LAKE.y, z);
        s.m.rotation.set(Math.sin(t * 2.4 + s.p) * 0.08, -a - Math.PI / 2, -0.12);
      }
      cabins.forEach((c, i) => {
        const q = 0.5 - 0.5 * Math.cos(t * 0.045 + i * Math.PI);
        c.m.position.lerpVectors(A, B, q);
        c.m.position.x += c.o;
      });
    },
  };
}
