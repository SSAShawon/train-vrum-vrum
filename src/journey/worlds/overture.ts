import * as THREE from "three";
import { Kit, surf } from "../kit";
import { M, surface } from "../materials";
import { clamp, fbm, noise2, ridged, rng, smooth } from "../math";
import {
  Glows, S, boulder, col, fir, instances, lampPost, land, mist, telegraph, trackBed, type Item, type World,
} from "../scenery";
import { frameAtX, makeFrame, trackZ } from "../track";
import { stillWater, type Mirror } from "../water";

/** The signal beside the engine. The visitor clears it to begin. */
export interface Signal {
  arm: THREE.Object3D;
  red: THREE.Object3D;
  green: THREE.Object3D;
}

const shore = (x: number) =>
  88 + noise2(x * 0.011, 2) * 26 + noise2(x * 0.05, 7) * 5 - 62 * smooth(-110, -190, x) - 60 * smooth(60, 128, x);

function height(x: number, z: number) {
  const d = z - shore(x);
  const rise = smooth(-7, 24, d) * 5 - 2.4;
  const hills = Math.max(0, fbm(x * 0.014, z * 0.014, 4) + 0.22) * 30 * smooth(6, 80, d);
  const far = smooth(70, 215, d);
  const peaks = Math.pow(ridged(x * 0.0072 + 4.2, z * 0.0072, 6), 1.5) * 128 * far * (0.42 + 0.58 * smooth(-250, -40, x));
  return rise + hills + peaks + far * 10;
}

/** A still lake before dawn. The rails run just above the water. */
export function overture(mirror: Mirror): World & { signal: Signal } {
  const group = new THREE.Group();
  const r = rng(11);

  group.add(
    stillWater(mirror, {
      level: 0, x0: -460, x1: 176, z0: -260, z1: 210,
      deep: "#050c1c", shallow: "#122746", ripple: 0.03, gleam: "#ffeec9",
    }),
  );

  const snow = col("#c4d0ea");
  const rock = col("#2b3a57");
  const meadow = col("#1c3138");
  group.add(
    land({
      x0: -460, x1: 300, z0: 22, z1: 440, nx: 270, nz: 150, height, flat: true,
      material: surface({ params: { roughness: 1 } }),
      color: (x, z, y, up, c) => {
        c.copy(meadow).lerp(rock, smooth(8, 26, y));
        c.lerp(snow, smooth(26, 58, y + noise2(x * 0.05, z * 0.05) * 16) * smooth(0.42, 0.78, up));
        c.multiplyScalar(0.85 + noise2(x * 0.09, z * 0.09) * 0.2);
      },
    }),
  );

  // Firs down to the waterline, and a few on islets nearer the rails
  const trees: Item[] = [];
  for (let i = 0; i < 1500 && trees.length < 620; i++) {
    const x = -330 + r() * 560;
    const z = shore(x) + 1 + Math.pow(r(), 1.8) * 88;
    const y = height(x, z);
    if (y < 0.3 || fbm(x * 0.03, z * 0.03, 2) < -0.12) continue;
    const s = 6.5 + r() * 7.5;
    trees.push({ x, y: y - 0.4, z, sx: s * 0.95, sy: s, sz: s * 0.95, ry: r() * 6, c: col("#ffffff").multiplyScalar(0.62 + r() * 0.5) });
  }
  group.add(instances(fir(3, 0.16, 4, 6), M.leaf, trees, false, false));

  const stones: Item[] = [];
  const close: Item[] = [];
  const islets: [number, number, number][] = [
    [-6, -21, 3.6], [71, 19, 3.2], [98, -27, 2.6], [-46, 6, 4.2], [18, 40, 5], [104, 34, 4], [-88, 14, 5], [58, 47, 4],
  ];
  for (const [x, z, s] of islets) {
    for (let j = 0; j < 7; j++) {
      const a = r() * 7;
      const q = Math.sqrt(r()) * s;
      stones.push({ x: x + Math.cos(a) * q, y: -0.2, z: z + Math.sin(a) * q, sx: s * (0.3 + r() * 0.4), sy: s * (0.16 + r() * 0.24), sz: s * (0.3 + r() * 0.4), ry: r() * 6 });
    }
    const n = Math.round(s * 1.1);
    for (let j = 0; j < n; j++) {
      const a = r() * 7;
      const q = r() * s * 0.5;
      const h = 3 + r() * 4.2;
      close.push({ x: x + Math.cos(a) * q, y: 0.35, z: z + Math.sin(a) * q, sx: h, sy: h * 1.1, sz: h, ry: r() * 6 });
    }
  }
  group.add(instances(boulder(5, "#3a4354", "#45604f", 0.5), M.plain, stones));
  group.add(instances(fir(8, 0.1, 6, 8), M.leaf, close));

  // Track on low timber, a hand's width above the lake
  group.add(trackBed(-190, 112, { bare: true, sleeper: "#4a3a30" }));
  const gl = new Glows();
  const k = new Kit();
  const f = makeFrame();
  for (let x = -190; x < 112; x += 3.2) {
    frameAtX(x, f);
    const a = Math.atan2(-f.fwd.z, f.fwd.x);
    k.at(f.pos.x, 0, f.pos.z, a, 1, () => {
      const y = f.pos.y;
      for (const e of [-0.65, 0.65]) k.box(S.wood, 3.4, 0.2, 0.22, 1.6, y - 0.4, e);
      k.box(S.wood, 0.24, 0.2, 2.6, 0, y - 0.5, 0);
      for (const e of [-1.0, 1.0]) k.cyl(S.wood, 0.13, 0.15, y + 1.6, 0, (y - 1.6) / 2 - 0.4, e, 8);
    });
  }

  // A jetty alongside the coaches, lamps lit for late passengers
  for (let j = 0; j < 9; j++) {
    const x = -24 + j * 4.6;
    frameAtX(x, f);
    const a = Math.atan2(-f.fwd.z, f.fwd.x);
    k.at(f.pos.x, 0, f.pos.z, a, 1, () => {
      for (let i = 0; i < 11; i++) k.chamfer(S.plank, 0.4, 0.07, 1.9, 0.015, -2.2 + i * 0.44, 1.12, -2.75);
      for (const e of [-3.6, -1.95]) {
        k.box(S.wood, 4.9, 0.14, 0.13, 0, 1.0, e);
        k.cyl(S.wood, 0.1, 0.12, 2.4, 0, 0, e, 7);
      }
    });
    if (j % 2 === 0) {
      const p = new THREE.Vector3(0, 0, -3.45).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).add(f.pos);
      lampPost(k, gl, p.x, 1.12, p.z, 2.9);
    }
  }
  k.at(-3.5, 1.15, trackZ(-3.5) - 3.1, 0.3, 1, () => {
    k.chamfer(surf("#6a3b22", 0.6), 0.9, 0.5, 0.55, 0.04, 0, 0.25, 0);
    k.chamfer(surf("#8a5a34", 0.6), 0.66, 0.34, 0.45, 0.04, -0.05, 0.68, 0, 0, 0.2);
    for (const e of [-0.28, 0.28]) k.box(S.brass, 0.04, 0.52, 0.57, e, 0.25, 0);
    k.cyl(surf("#e6d3ab", 0.7), 0.21, 0.21, 0.24, 0.78, 0.12, 0.1, 16);
  });

  // Floating lanterns, set adrift down the lake
  const paper: Item[] = [];
  for (let i = 0; i < 64; i++) {
    const t = r();
    const x = -120 + t * 235;
    const side = r() < 0.72 ? 1 : -1;
    const z = trackZ(x) + side * (6 + Math.pow(r(), 1.4) * 46);
    if (side < 0 && x > 24) continue;
    paper.push({ x, y: 0.2, z, s: 0.8 + r() * 0.5, ry: r() * 3 });
    gl.add(x, 0.36, z, 1.5, "#ff9f45", 0.62, 0.35);
  }
  const lk = new Kit();
  lk.box(S.wood, 0.42, 0.05, 0.42, 0, -0.13, 0);
  lk.cyl(surf("#ffb968", 1, 0, 3.4), 0.17, 0.13, 0.36, 0, 0.08, 0, 6);
  group.add(instances(lk.build(), M.kit, paper, false, false));

  // The signal
  const sx = 52;
  const sz = trackZ(sx) + 3.2;
  k.at(sx, 0, sz, 0, 1, () => {
    k.cyl(S.wood, 0.09, 0.14, 7.6, 0, 3.4, 0, 8);
    k.lathe(S.brass, [[0.1, 0], [0.07, 0.08], [0.09, 0.16], [0.03, 0.3], [0, 0.42]], 0, 7.2, 0, 10);
    k.box(S.iron, 0.12, 0.6, 0.22, 0, 6.15, 0);
    for (let i = 0; i < 13; i++) k.box(S.iron, 0.03, 0.03, 0.36, -0.16, 0.9 + i * 0.4, 0);
    for (const e of [-0.18, 0.18]) k.box(S.iron, 0.025, 5.2, 0.025, -0.16, 3.4, e);
  });
  const arm = new THREE.Group();
  arm.position.set(sx + 0.14, 6.35, sz);
  const ak = new Kit();
  ak.chamfer(surf("#a5281c", 0.5, 0, 0.12), 0.05, 0.3, 1.7, 0.015, 0, 0, -1.0);
  ak.box(surf("#f1e4c8", 0.6, 0, 0.12), 0.056, 0.3, 0.2, 0, 0, -1.45);
  ak.cylX(S.iron, 0.09, 0.12, 0, 0, 0, 12);
  arm.add(ak.mesh(M.kit));
  group.add(arm);
  const light = (hex: string) => {
    const g = new Kit();
    g.sphere(surf(hex, 1, 0, 9), 0.13, sx + 0.12, 5.95, sz + 0.18, 12);
    const m = g.mesh(M.kit, false, false);
    const h = new Glows().add(sx + 0.2, 5.95, sz + 0.18, 2.4, hex, 0.9, 0.05).mesh();
    const o = new THREE.Group();
    o.add(m, h);
    group.add(o);
    return o;
  };
  const signal: Signal = { arm, red: light("#ff3b22"), green: light("#3fe08a") };
  signal.green.visible = false;

  group.add(telegraph(k, -176, 108, 4.4, 17, () => -1, 5.8));
  group.add(k.mesh(M.kit));
  group.add(gl.mesh());

  const fog: Parameters<typeof mist>[0] = [];
  for (let i = 0; i < 26; i++) {
    const x = -260 + r() * 430;
    fog.push({ x, y: 1.5 + r() * 3, z: clamp(shore(x) - 34 + r() * 40, 30, 200), w: 40 + r() * 40, h: 3.2 + r() * 3.6, a: 0.55 });
  }
  for (let i = 0; i < 7; i++) fog.push({ x: 84 + r() * 60, y: 4 + r() * 8, z: -30 + r() * 80, w: 34 + r() * 24, h: 8 + r() * 6, a: 0.5 });
  group.add(mist(fog, { tint: "#cfdcff" }));

  return { group, span: [-400, 127], ground: () => 0.35, mirror: 0, signal };
}
