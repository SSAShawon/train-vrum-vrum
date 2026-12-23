import * as THREE from "three";
import { Kit, paint, surf, type Surf } from "../kit";
import { M, surface } from "../materials";
import { clamp, fbm, lerp, noise2, ridged, rng, smooth } from "../math";
import {
  Glows, S, bed, boulder, col, halt, instances, lampPost, lookout, mist, motes, person, terrain, trackBed, type Item, type World,
} from "../scenery";
import { STOP_X, trackY, trackZ } from "../track";
import { flowing } from "../water";
import { limb } from "./forest";

const OASIS = { x: 912, d: 27 };
const CITY = { x: 969, d: 82 };
const RINGS = { x: 931, d: 54 };

const dune = (x: number, z: number) => {
  const wx = x + noise2(x * 0.012, z * 0.012) * 26;
  const wz = z + noise2(x * 0.012 + 40, z * 0.012) * 26;
  return ridged(wx * 0.0125, wz * 0.021, 2) * 15 + ridged(wx * 0.034 + 7, wz * 0.05, 2) * 3.4 - 7.5;
};

function ground(x: number, z: number) {
  const d = z - trackZ(x);
  const ty = trackY(x);
  const amp = d > 0 ? smooth(6, 40, d) : smooth(8, 60, -d) * 0.55;
  let h = ty - 1.1 + dune(x, z) * amp - 1.4 * smooth(6, 26, -d) + fbm(x * 0.05, z * 0.05, 3) * 1.2;
  h += smooth(70, 120, d) * 5;
  const c = smooth(27, 12, Math.hypot((x - CITY.x) * 0.8, d - CITY.d));
  h = lerp(h, ty + 6, c);
  const o = smooth(15, 8, Math.hypot(x - OASIS.x, (d - OASIS.d) * 1.25));
  h = lerp(h, ty - 1.9, o);
  h -= 2.2 * smooth(6.5, 3.5, Math.hypot(x - OASIS.x, (d - OASIS.d) * 1.35));
  h += (1 - smooth(856, 872, x)) * smooth(10, 16, d) * 12;
  h = bed(x, d, lookout(x, d, h), 3, 7);
  return lerp(h, -4, smooth(1078, 1098, x + noise2(z * 0.05, 2) * 6) * smooth(2.5, 7, Math.abs(d)));
}

function palm(seed: number) {
  const k = new Kit();
  const bark = surf("#8a6240", 0.95, 0, 0, (_x, y, _z, _n, c) => c.multiplyScalar(0.8 + 0.25 * Math.sin(y * 26)));
  k.geo(bark, limb([[0, -0.4, 0], [0.12, 1.6, 0], [0.42, 3.4, 0.05], [0.95, 5.2, 0.1]], 0.21, 0.12, seed, 18, 8));
  const r = rng(seed);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + r() * 0.3;
    const len = 2.1 + r() * 0.7;
    const up = 0.2 + r() * 0.7;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= 7; j++) {
      const t = j / 7;
      const q = t * len;
      const y = Math.sin(t * 2.3) * up - t * t * 1.7;
      const w = 0.3 * Math.sin(Math.min(1, t * 0.95 + 0.08) * Math.PI) + 0.012;
      const zig = j % 2 ? 1 : 0.62;
      pos.push(q, y - w * 0.55, w * zig, q, y, 0, q, y - w * 0.55, -w * zig);
    }
    for (let j = 0; j < 7; j++) {
      const o = j * 3;
      idx.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4);
      idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const f = g.toNonIndexed();
    f.computeVertexNormals();
    k.geo(surf(i % 3 ? "#5f7a3c" : "#7f8d44", 0.8), f, 0.95, 5.2, 0.1, 0, a, 0);
  }
  for (let i = 0; i < 5; i++) k.sphere(surf("#8a4a24", 0.7), 0.13, 0.95 + Math.cos(i * 1.3) * 0.2, 5.02, 0.1 + Math.sin(i * 1.3) * 0.2, 7);
  return k.build();
}

function camel(cloth: string) {
  const k = new Kit();
  const hide = surf("#b88a58", 0.95);
  const rug = surf(cloth, 0.9);
  k.sphere(hide, 0.5, 0, 1.45, 0, 14, 1.35, 0.8, 0.72);
  k.sphere(hide, 0.34, -0.06, 1.92, 0, 12, 1.0, 1.05, 0.75);
  k.geo(hide, limb([[0.55, 1.5, 0], [0.92, 1.35, 0], [1.16, 1.75, 0], [1.24, 2.2, 0]], 0.2, 0.11, 2, 12, 8));
  k.sphere(hide, 0.16, 1.37, 2.26, 0, 10, 1.7, 0.85, 0.8);
  for (const z of [-0.09, 0.09]) k.sphere(hide, 0.05, 1.18, 2.4, z, 6);
  for (const [x, z] of [[0.46, -0.2], [0.42, 0.2], [-0.46, -0.2], [-0.5, 0.2]]) {
    k.rod(hide, [x, 1.3, z], [x + 0.05, 0.68, z], 0.085, 7);
    k.rod(hide, [x + 0.05, 0.7, z], [x - 0.02, 0, z], 0.055, 7);
  }
  k.rod(hide, [-0.66, 1.5, 0], [-0.8, 0.95, 0], 0.03, 5);
  k.sphere(rug, 0.4, -0.05, 1.88, 0, 12, 1.12, 0.98, 0.98);
  k.box(S.brass, 0.72, 0.03, 0.8, -0.05, 1.72, 0);
  person(k, 0.12, 1.72, 0, 0, "#e9d8b8", { hat: "#e9d8b8", s: 0.82 });
  return k.build();
}

export function desert(): World {
  const group = new THREE.Group();
  const r = rng(505);
  const gl = new Glows();
  const k = new Kit();

  const gold = col("#e9a457");
  const pale = col("#f6cf90");
  const rust = col("#b9653a");
  group.add(
    terrain({
      x0: 826, x1: 1112, near: 104, far: 150, nx: 200, nz: 132, power: 1.4, height: ground,
      material: surface({ ground: { scale: 0.045, tint: 0.24, bump: 0.22, ripples: 0.05, sparkle: 0.5 }, params: { roughness: 0.92 } }),
      color: (x, z, d, y, up, c) => {
        c.copy(gold).lerp(pale, clamp(0.4 + noise2(x * 0.02, z * 0.02) + (y - 6) * 0.03));
        c.lerp(rust, smooth(0.86, 0.6, up) * 0.8);
        const o = Math.hypot(x - OASIS.x, (d - OASIS.d) * 1.25);
        c.lerp(col("#7f8a45"), smooth(13, 6, o + noise2(x * 0.5, z * 0.5) * 3) * 0.85);
        if (y < 1) c.lerp(col("#5b3a4a"), 0.7);
      },
    }),
  );

  const stone: Surf = surf("#d9a068", 0.95, 0, 0, (x, y, z, _n, c) => {
    const row = Math.floor(y / 0.7);
    const h = Math.abs(Math.sin(row * 127.1 + Math.floor((x + z) / 1.3 + (row % 2) * 0.5) * 311.7) * 43758.5) % 1;
    c.multiplyScalar(0.8 + h * 0.3);
  });
  const plaster = surf("#efc38a", 0.95);
  const shadow = surf("#5a2f22", 0.95);
  const gilt = surf("#f0b858", 0.3, 1);
  const teal = surf("#2c7f80", 0.42);

  // The temple of noon, and the town that grew at its feet
  {
    const y = trackY(CITY.x) + 5.4;
    const z = trackZ(CITY.x) + CITY.d;
    k.at(CITY.x, y, z, 0.12, 1, () => {
      for (let i = 0; i < 6; i++) {
        const w = 25 - i * 3.7;
        k.box(stone, w, 3.3, w * 0.82, 0, 1.5 + i * 3.1, 0);
        k.box(plaster, w + 0.5, 0.36, w * 0.82 + 0.5, 0, 3.1 + i * 3.1, 0);
        if (i < 5)
          for (let j = -2; j <= 2; j++)
            if (Math.abs(j) > 0) {
              k.box(shadow, 0.8, 1.5, 0.12, (j * w) / 6.4, 1.2 + i * 3.1, -w * 0.41 - 0.02);
              if ((i + j) % 2) k.box(S.window, 0.5, 1.1, 0.14, (j * w) / 6.4, 1.1 + i * 3.1, -w * 0.41 - 0.03);
            }
      }
      for (let s = 0; s < 30; s++) k.box(plaster, 3.4, 0.64, 0.86, 0, 0.3 + s * 0.62, -12.2 + s * 0.3 - 1.4);
      k.at(0, 18.7, 0, 0, 1, () => {
        for (let i = 0; i < 6; i++) for (const e of [-1, 1]) k.cyl(plaster, 0.3, 0.36, 3.4, -2.6 + i * 1.04, 1.7, e * 1.9, 12);
        k.box(plaster, 6.6, 0.5, 4.9, 0, 3.6, 0);
        k.lathe(gilt, [[2.2, 0], [2.05, 0.9], [1.5, 1.75], [0.7, 2.3], [0.16, 2.6], [0.1, 3.5], [0, 3.6]], 0, 3.8, 0, 26);
        k.sphere(surf("#ffce7a", 1, 0, 4), 0.62, 0, 1.6, 0, 14);
      });
    });
    gl.add(CITY.x, y + 20.4, z, 9, "#ffc26a", 0.55, 0.05);
    for (let i = 0; i < 62; i++) {
      const a = r() * Math.PI * 2;
      const q = 14 + r() * 15;
      const x = CITY.x + Math.cos(a) * q * 1.15;
      const d = CITY.d + Math.sin(a) * q * 0.92;
      if (Math.sin(a) > 0.55 || (Math.abs(x - CITY.x) < 3 && d < CITY.d)) continue;
      const gz = trackZ(x) + d;
      const gy = ground(x, gz) - 0.5;
      const w = 1.8 + r() * 2.2;
      const h = 1.8 + r() * 3.4;
      const c = r() < 0.5 ? plaster : stone;
      k.box(c, w, h + 2, w * (0.8 + r() * 0.4), x, gy + h / 2 - 1, gz, 0, r() * 0.6);
      const roll = r();
      if (roll < 0.34) k.lathe(roll < 0.12 ? teal : plaster, [[w * 0.45, 0], [w * 0.42, w * 0.2], [w * 0.28, w * 0.38], [0.05, w * 0.48], [0, w * 0.62]], x, gy + h, gz, 16);
      else if (roll < 0.46) {
        k.cyl(plaster, 0.42, 0.55, h + 5, x, gy + h * 0.5 + 2.5, gz, 12);
        k.cyl(plaster, 0.7, 0.45, 0.4, x, gy + h + 4.4, gz, 12);
        k.lathe(teal, [[0.5, 0], [0.46, 0.4], [0.2, 0.8], [0, 1.1]], x, gy + h + 4.9, gz, 14);
      } else k.box(c, w * 1.06, 0.24, w * 0.9, x, gy + h, gz, 0, 0);
      for (let j = 0; j < 3; j++) if (r() < 0.6) k.box(r() < 0.6 ? S.window : shadow, 0.3, 0.46, 0.1, x + (r() - 0.5) * w * 0.7, gy + 0.6 + r() * (h - 1), gz - w * 0.45 - 0.12);
      if (r() < 0.3) gl.add(x, gy + 1, gz - w * 0.6, 3, "#ffa84e", 0.35, 0.15);
    }
  }

  // The buried astrolabe. It still turns.
  const astro = new THREE.Group();
  const az = trackZ(RINGS.x) + RINGS.d;
  astro.position.set(RINGS.x, trackY(RINGS.x) + 5.5, az);
  const bronze = surf("#c98a42", 0.34, 1);
  const ring = (R: number, w: number, ticks: number) => {
    const g = new Kit();
    g.torus(bronze, R, w, 0, 0, 0, 0, 0, 0, 96, Math.PI * 2, 8);
    g.torus(gilt, R - w * 1.35, w * 0.34, 0, 0, 0, 0, 0, 0, 96, Math.PI * 2, 6);
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * Math.PI * 2;
      const big = i % 6 === 0;
      g.box(gilt, big ? w * 3.2 : w * 1.9, w * 0.34, w * 0.8, Math.cos(a) * (R - w * 1.6), Math.sin(a) * (R - w * 1.6), 0, 0, 0, a);
      if (big) g.sphere(gilt, w * 0.62, Math.cos(a) * (R + w * 1.1), Math.sin(a) * (R + w * 1.1), 0, 10);
    }
    return g.mesh(M.kit);
  };
  const r1 = ring(16.5, 0.72, 72);
  r1.rotation.set(0.1, -0.5, 0.2);
  const r2 = ring(13.6, 0.5, 48);
  const r3 = ring(10.8, 0.42, 36);
  const heart = new Kit();
  heart.sphere(surf("#ffcf80", 1, 0, 3.2), 1.7, 0, 0, 0, 22);
  heart.torus(gilt, 2.5, 0.12, 0, 0, 0, 1.2, 0.3, 0, 48);
  heart.rod(gilt, [-13, -7.5, 0], [13, 7.5, 0], 0.16, 8);
  heart.cyl(gilt, 0, 0.6, 1.8, 14, 8.1, 0, 10, 0, 0, -Math.PI / 2 + 0.523);
  const hm = heart.mesh(M.kit);
  astro.add(r1, r2, r3, hm);
  group.add(astro);
  gl.add(astro.position.x, astro.position.y, az, 12, "#ffc070", 0.5, 0.08);

  // Obelisks along the line, then the gate of two giants
  for (let i = 0; i < 5; i++) {
    const x = 984 + i * 11.5;
    for (const e of [-1, 1]) {
      const d = e < 0 ? -11.5 : 9.5;
      const z = trackZ(x) + d;
      const y = ground(x, z);
      if (e < 0 && i % 2) continue;
      k.box(stone, 2.1, 1.3, 2.1, x, y + 0.2, z);
      k.cyl(stone, 0.52, 0.92, 8.6, x, y + 5.0, z, 4, 0, Math.PI / 4);
      k.cyl(gilt, 0, 0.53, 1.0, x, y + 9.8, z, 4, 0, Math.PI / 4);
    }
  }
  {
    const x = 1046;
    const z = trackZ(x);
    const y = trackY(x) - 1;
    for (const e of [-1, 1]) {
      k.at(x, y, z + e * 13.6, 0, 1, () => {
        const tower = new THREE.Shape();
        tower.moveTo(-3.6, -3);
        tower.lineTo(3.6, -3);
        tower.lineTo(2.7, 17);
        tower.lineTo(-2.7, 17);
        tower.closePath();
        k.extrude(stone, tower, 7.4, 0, 0, -3.7);
        k.box(plaster, 6.3, 0.9, 8.3, 0, 17.3, 0);
        k.lathe(gilt, [[1.6, 0], [1.5, 0.7], [1.05, 1.4], [0.4, 1.9], [0.08, 2.3], [0, 2.9]], 0, 17.8, 0, 20);
        for (const f of [-1, 1]) {
          // Seated figures, worn smooth
          k.box(stone, 2.2, 4.6, 3.6, f * 4.2, 1.6, 0);
          k.box(stone, 1.6, 4.2, 2.8, f * 4.0, 5.8, 0);
          k.box(stone, 2.6, 0.9, 0.9, f * 5.0, 4.4, -0.9);
          k.box(stone, 2.6, 0.9, 0.9, f * 5.0, 4.4, 0.9);
          k.sphere(stone, 1.15, f * 4.1, 9.3, 0, 16, 0.9, 1.15, 0.95);
          k.box(stone, 1.3, 2.5, 3.0, f * 3.7, 8.9, 0);
          k.box(gilt, 1.5, 0.36, 3.1, f * 3.8, 10.1, 0);
        }
      });
    }
    k.box(stone, 5.0, 2.6, 22, x, y + 14.4, z);
    k.box(plaster, 5.8, 0.7, 23, x, y + 15.9, z);
    k.torus(gilt, 1.5, 0.2, x - 2.6, y + 14.4, z, 0, Math.PI / 2, 0, 30);
    k.sphere(surf("#ffc46b", 1, 0, 2.4), 0.95, x - 2.5, y + 14.4, z, 16, 0.3, 1, 1);
    for (const e of [-1, 1]) {
      k.lathe(S.brass, [[0.2, 0], [0.16, 0.8], [0.62, 1.15], [0.7, 1.4]], x - 6, y + 0.5, z + e * 9.4, 14);
      k.sphere(surf("#ff9a3c", 1, 0, 6), 0.42, x - 6, y + 2.05, z + e * 9.4, 10, 1, 1.3, 1);
      gl.add(x - 6, y + 2.3, z + e * 9.4, 5, "#ff9a3c", 0.8, 0.5);
    }
  }

  // The last well
  const oy = trackY(OASIS.x) - 1.9 - 1.0;
  const oz = trackZ(OASIS.x) + OASIS.d;
  const pool = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2);
  pool.scale(6.2, 1, 4.6).translate(OASIS.x, oy, oz);
  group.add(flowing(pool, { speed: 0.012, stretch: [1.6, 1.6], body: "#1f6f6c", foam: "#ffd9a0", opacity: 0.96 }));
  const palms: Item[] = [];
  for (const [x, d, s] of [[-7, -2, 1], [-8, 3, 1.15], [6.6, -3.4, 0.9], [8, 1.6, 1.2], [3, 6, 1.05], [-3, 6.6, 0.95], [-10, 0, 0.8], [9.6, 4, 0.9], [-5, -5.4, 0.8], [0, 8, 1.2]])
    palms.push({ x: OASIS.x + x, y: ground(OASIS.x + x, oz + d), z: oz + d, s: s * 1.15, ry: r() * 6 });
  for (const [x, d, s] of [[972, 9, 1.1], [975, 10.6, 0.9], [980, 12, 1.0], [1000, 60, 1], [940, 66, 1.1], [945, 60, 0.9], [956, 54, 1.2], [984, 53, 1.0], [940.5, 9.6, 1.0]])
    palms.push({ x, y: ground(x, trackZ(x) + d), z: trackZ(x) + d, s, ry: r() * 6 });
  group.add(instances(palm(3), M.kit, palms));
  for (const [x, d, c] of [[-13, 5, "#b5442f"], [13, 5, "#e8d3a4"], [12.5, -2.4, "#2c7f80"]] as const) {
    const gx = OASIS.x + x;
    const gz = oz + d;
    const y = ground(gx, gz);
    k.at(gx, y - 0.1, gz, 0.3, 1, () => {
      const cloth = surf(c, 0.9, 0, 0.14);
      k.cyl(cloth, 0.18, 1.9, 1.5, 0, 1.75, 0, 8);
      k.cyl(cloth, 1.9, 1.8, 1.1, 0, 0.5, 0, 8);
      k.torus(gilt, 1.9, 0.05, 0, 1.04, 0, Math.PI / 2, 0, 0, 8);
      k.box(surf("#ffb35c", 1, 0, 2.2), 0.8, 1.0, 0.1, 0, 0.5, -1.72);
      k.rod(S.wood, [0, 2.3, 0], [0, 3.1, 0], 0.04);
      k.box(gilt, 0.5, 0.22, 0.02, 0.26, 2.96, 0);
    });
    gl.add(gx, y + 0.8, gz - 2, 4.5, "#ffa348", 0.6, 0.2);
  }

  const stones: Item[] = [];
  for (let i = 0; i < 60; i++) {
    const x = 850 + r() * 226;
    const d = (r() < 0.5 ? -1 : 1) * (5 + r() * 46);
    if (d < 0 && Math.abs(x - STOP_X[3]) < 11) continue;
    const s = 0.25 + r() * r() * 1.8;
    stones.push({ x, y: ground(x, trackZ(x) + d), z: trackZ(x) + d, sx: s * 1.4, sy: s, sz: s, ry: r() * 6 });
  }
  group.add(instances(boulder(23, "#b8703f", "#f0bd78", 0.5, 5), M.plain, stones));
  for (let i = 0; i < 3; i++)
    k.geo(
      surf("#c98a5c", 0.95, 0, 0, (_x, y, _z, _n, c) => c.multiplyScalar(0.8 + 0.25 * Math.sin(y * 1.6))),
      limb([[i, -4, -16], [i * 0.7, 6, -14.2], [0, 14.6 + i * 0.5, -7.5], [0, 16.4 + i * 0.6, 0.5], [0, 14 + i * 0.4, 8], [-i * 0.6, 5, 14.6], [-i, -4, 16]], 3.6, 3.9, i * 2.7, 36, 12),
      848 + i * 3.4, trackY(850), trackZ(850),
    );

  group.add(trackBed(838, 1102, { ballast: "#c78e58", sleeper: "#5b3f2c" }));
  group.add(
    halt(3, gl, {
      ground, deck: surf("#b98a58", 0.9),
      props: (h, y) => {
        h.lathe(surf("#b5623a", 0.8), [[0.12, 0], [0.24, 0.12], [0.28, 0.34], [0.17, 0.56], [0.1, 0.62], [0.13, 0.7]], -1.3, y + 0.03, -2.95, 16);
        h.lathe(teal, [[0.09, 0], [0.18, 0.1], [0.2, 0.26], [0.12, 0.42], [0.07, 0.47], [0.1, 0.54]], -0.92, y + 0.03, -3.05, 16);
        h.chamfer(surf("#a5402f", 0.95), 0.95, 0.07, 0.5, 0.02, -0.3, y + 0.07, -2.9);
        h.cylX(surf("#d9a441", 0.9), 0.1, 0.5, -0.3, y + 0.19, -2.9, 12);
        person(h, 1.0, y + 0.03, -2.8, 1.1, "#e9d8b8", { hat: "#a5402f", lantern: true });
      },
    }),
  );
  for (const x of [936, 974]) {
    const z = trackZ(x) + 4.6;
    lampPost(k, gl, x, ground(x, z), z, 3.0, "#ffae55", 0.8);
  }
  group.add(k.mesh(M.kit), gl.mesh());

  // A caravan keeping pace along the crest
  const herd = Array.from({ length: 7 }, (_, i) => ({ x: 976 - i * 3.6, d: 37 + Math.sin(i * 1.3) * 0.8, p: i * 1.1 }));
  const train = ["#a5402f", "#2c7f80", "#d9a441"].map((c, j) => {
    const m = instances(camel(c), M.kit, herd.filter((_, i) => i % 3 === j).map((h) => ({ x: h.x, y: 0, z: 0 })));
    m.frustumCulled = false;
    group.add(m);
    return m;
  });

  group.add(mist(Array.from({ length: 14 }, () => ({ x: 850 + r() * 230, y: 9 + r() * 4, z: 30 + r() * 100, w: 34 + r() * 34, h: 2 + r() * 3, a: 0.42 })), { tint: "#ffe6c8", drift: 2 }));
  group.add(motes({ count: 420, box: [46, 12, 46], velocity: [-4.2, 0.12, 0.9], sway: 0.35, size: [0.008, 0.018], color: "#ffb868", power: 0.8, streak: 3.4, soft: 0.5 }));

  const o = new THREE.Object3D();
  return {
    group, span: [851.01, 1088], ground,
    view: {
      eye: [960, 25, -22], look: [951, 21, 70],
      spots: [[RINGS.x, trackY(RINGS.x) + 6, az], [CITY.x, trackY(CITY.x) + 27, trackZ(CITY.x) + CITY.d], [OASIS.x, trackY(OASIS.x) + 1, oz]],
    },
    update: (t) => {
      r2.rotation.set(1.05, t * 0.05, 0.3);
      r3.rotation.set(-0.5, 0.6 - t * 0.075, 1.1);
      hm.rotation.z = Math.sin(t * 0.06) * 0.16;
      herd.forEach((h, i) => {
        const x = h.x + ((t * 0.5) % 60) - 22;
        const z = trackZ(x) + h.d;
        o.position.set(x, ground(x, z) - 0.05 + Math.abs(Math.sin(t * 2.1 + h.p)) * 0.05, z);
        o.rotation.set(0, 0.04, Math.sin(t * 2.1 + h.p) * 0.035);
        o.scale.setScalar(1.25);
        o.updateMatrix();
        train[i % 3].setMatrixAt(Math.floor(i / 3), o.matrix);
      });
      train.forEach((m) => (m.instanceMatrix.needsUpdate = true));
    },
  };
}

export { paint };
