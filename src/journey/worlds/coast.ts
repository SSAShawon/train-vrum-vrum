import * as THREE from "three";
import { Kit, paint, surf } from "../kit";
import { M, surface } from "../materials";
import { clamp, fbm, lerp, noise2, noise3, rng, smooth } from "../math";
import {
  Glows, S, beam, bed, birds, boulder, col, fir, grass, halt, house, instances, lampPost, lookout, mist, motes, person, telegraph,
  terrain, trackBed, tuft, viaduct, type Item, type World,
} from "../scenery";
import { STOP_X, trackY, trackZ } from "../track";
import { openSea } from "../water";
import { limb } from "./forest";

/** The headland hooks out to sea so its village faces the passing train. */
const SPINE: [number, number][] = [[842, 2], [820, 36], [792, 60], [764, 76], [741, 86]];

function headland(x: number, d: number) {
  let best = 1e9;
  let at = 0;
  let side = 1;
  for (let i = 0; i < SPINE.length - 1; i++) {
    const [ax, ad] = SPINE[i];
    const [bx, bd] = SPINE[i + 1];
    const ux = bx - ax;
    const ud = bd - ad;
    const t = clamp(((x - ax) * ux + (d - ad) * ud) / (ux * ux + ud * ud));
    const px = x - ax - ux * t;
    const pd = d - ad - ud * t;
    const q = Math.hypot(px, pd);
    if (q < best) {
      best = q;
      at = (i + t) / (SPINE.length - 1);
      side = px * ud - pd * ux > 0 ? 1 : -1;
    }
  }
  return { q: best, t: at, side };
}

const cove = (x: number, d: number) =>
  smooth(639, 647, x + noise2(d * 0.12, 1) * 4) * (1 - smooth(689, 697, x + noise2(d * 0.12, 8) * 4)) * smooth(-43, -34, d);

function ground(x: number, z: number) {
  const d = z - trackZ(x);
  const ty = trackY(x);
  let h = ty - 0.8 + fbm(x * 0.03, z * 0.03, 4) * 4 + 3.5 * smooth(12, 60, -d) + 9 * smooth(24, 80, -d) * smooth(720, 800, x);
  h += 10 * (1 - smooth(576, 610, x)) * smooth(5, 16, Math.abs(d));
  h += smooth(822, 846, x) * smooth(9, 15, d) * 15;
  h = bed(x, d, lookout(x, d, h));
  const edge = 8 + noise2(x * 0.07, 3) * 3.5 + noise2(x * 0.31, 6) * 1.2;
  const crag = fbm(x * 0.12, z * 0.12, 3) * 3;
  h = lerp(h, -9, smooth(edge, edge + 5.5, d + crag * 0.5));
  const cv = cove(x, d);
  h = lerp(h, lerp(-6.5, 1.2, smooth(-22, -39, d)) + crag * 0.3, cv);
  const n = headland(x, d);
  const R = lerp(33, 14, n.t);
  const m = clamp(1 - n.q / R + noise2(x * 0.08, d * 0.08) * 0.14);
  if (m > 0) {
    let p = -9 + smooth(0, 0.36, m) * (lerp(24, 17, n.t) + 6) * (0.72 + 0.28 * m) + crag * 0.5;
    p = lerp(p, Math.round(p / 2.7) * 2.7, 0.55);
    if (d > 9) h = Math.max(h, lerp(-9, p, smooth(9, 20, d)));
  }
  return h;
}

function sailboat() {
  const k = new Kit();
  const hull = surf("#3a2a26", 0.5);
  const s = new THREE.Shape();
  s.moveTo(-1.5, 0.42);
  s.quadraticCurveTo(-1.35, -0.2, -0.7, -0.28);
  s.lineTo(0.8, -0.28);
  s.quadraticCurveTo(1.5, -0.15, 1.85, 0.52);
  s.closePath();
  k.extrude(hull, s, 0.7, 0, 0, -0.35, { bevel: 0.12 });
  k.box(surf("#e9d9b8", 0.6), 3.1, 0.06, 0.95, 0.1, 0.46, 0);
  k.rod(S.wood, [0.2, 0.4, 0], [0.2, 5.0, 0], 0.045);
  k.rod(S.wood, [0.2, 0.95, 0], [-1.5, 0.9, 0], 0.03);
  const cloth = (hex: string) => surf(hex, 0.9, 0, 0.32);
  const main = new THREE.BufferGeometry();
  main.setAttribute("position", new THREE.Float32BufferAttribute([0.12, 1.05, 0, -1.5, 1.0, 0.16, 0.14, 4.8, 0, 0.12, 1.05, 0, 0.14, 4.8, 0, -1.5, 1.0, 0.16, 0.34, 1.0, 0, 0.3, 4.3, 0, 1.75, 0.65, 0.14, 0.34, 1.0, 0, 1.75, 0.65, 0.14, 0.3, 4.3, 0], 3));
  main.computeVertexNormals();
  k.geo(cloth("#ffe3bd"), main);
  return k.build();
}

export function coast(): World {
  const group = new THREE.Group();
  const r = rng(301);
  const gl = new Glows();
  const k = new Kit();

  const turf = col("#7f8f4c");
  const dry = col("#c0a45e");
  const lime = col("#d3a27c");
  const shade = col("#8d6553");
  const sand = col("#f0d3a0");
  const wet = col("#5c5148");
  group.add(
    terrain({
      x0: 556, x1: 884, near: 92, far: 118, nx: 232, nz: 132, power: 1.45, height: ground,
      material: surface({ ground: { scale: 0.1, tint: 0.5, bump: 1.0, strata: 1.1 }, params: { roughness: 0.94 } }),
      color: (x, z, d, y, up, c) => {
        c.copy(turf).lerp(dry, clamp(0.45 + noise2(x * 0.06, z * 0.06) * 1.1));
        const rock = smooth(0.82, 0.58, up);
        c.lerp(shade, rock);
        if (rock > 0) c.lerp(lime, rock * clamp(0.55 + Math.sin(y * 1.7 + noise2(x * 0.1, z * 0.1) * 3) * 0.5));
        c.lerp(sand, smooth(3.4, 1.2, y) * smooth(-0.9, 0.2, y) * smooth(0.7, 0.9, up));
        if (y < 0.5) c.lerp(y < -1 ? col("#c9b98c") : wet, up > 0.8 ? 0.35 : 0.75);
        if (Math.abs(d) < 3.4) c.lerp(dry, 0.5);
      },
    }),
  );
  group.add(
    openSea({ level: 0, x0: 420, x1: 1030, z0: -52, z1: 620, nx: 230, nz: 210, depth: (x, z) => (x < 556 || x > 884 || z - trackZ(x) > 116 ? 18 : Math.max(0, -ground(x, z)) + smooth(20, 100, z) * 6) }),
  );

  // Behind us, the last of the forest
  const pines: Item[] = [];
  for (let i = 0; i < 90; i++) {
    const x = 560 + r() * 46;
    const d = (r() < 0.5 ? -1 : 1) * (6 + r() * 34);
    const y = ground(x, trackZ(x) + d);
    if (y < 3) continue;
    const s = 6 + r() * 7;
    pines.push({ x, y: y - 0.4, z: trackZ(x) + d, s, ry: r() * 6 });
  }
  group.add(instances(fir(12, 0, 5, 8, "#1d3b2c", "#5a7a45"), M.leaf, pines));

  // Cypress, olives and long grass on the landward side
  const cy = new THREE.SphereGeometry(1, 9, 12);
  {
    const p = cy.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) * 0.5 + 0.5;
      const w = 0.17 * Math.pow(Math.sin(Math.pow(y, 0.7) * Math.PI), 0.8) * (1 + noise3(p.getX(i) * 4, y * 9, p.getZ(i) * 4) * 0.45);
      p.setXYZ(i, p.getX(i) * w * 1.0, y * 1.02 + 0.02, p.getZ(i) * w);
    }
    cy.computeVertexNormals();
    paint(cy, (_x, y, _z, ny, c) => c.copy(col("#24402c")).lerp(col("#6d8a4a"), clamp(y * 0.5 + ny * 0.4)));
  }
  const cyp: Item[] = [];
  const olives: Item[] = [];
  const blades: Item[] = [];
  const free = (x: number, d: number, m = 0) => !(d < 0 && d > -30 && Math.abs(x - STOP_X[2]) < 13 - d * 0.35 + m);
  for (let i = 0; i < 700; i++) {
    const x = 604 + r() * 234;
    const d = -(5 + Math.pow(r(), 1.2) * 74);
    const z = trackZ(x) + d;
    const y = ground(x, z);
    if (y < 5 || !free(x, d)) continue;
    if (d > -52 && x > 632 && x < 706) continue;
    if (d > -30 && (x > 730 || x < 640)) continue;
    if (i % 3 === 0 && cyp.length < 46) cyp.push({ x, y: y - 0.2, z, sx: 5 + r() * 3, sy: 5 + r() * 5, sz: 5 + r() * 3, ry: r() * 6 });
    else if (olives.length < 60) olives.push({ x, y: y - 0.15, z, sx: 1.2 + r() * 1.4, sy: 1 + r() * 1.2, sz: 1.2 + r() * 1.4, ry: r() * 6 });
  }
  for (const [x, d, s] of [[737, 5.6, 7], [739.6, 6.4, 8.4], [742.6, 5.8, 6.2], [699.5, 5.4, 6.6], [756, 5.9, 7.6], [770, 6.6, 8]]) cyp.push({ x, y: ground(x, trackZ(x) + d) - 0.3, z: trackZ(x) + d, sx: s, sy: s, sz: s });
  for (let i = 0; i < 2600 && blades.length < 1200; i++) {
    const x = 606 + r() * 226;
    const d = (r() < 0.7 ? -1 : 1) * (3 + Math.pow(r(), 1.6) * 26);
    const z = trackZ(x) + d;
    const y = ground(x, z);
    if (y < 7) continue;
    const s = 0.5 + r() * 0.8;
    blades.push({ x, y: y - 0.05, z, s, ry: r() * 6, c: col(r() < 0.12 ? "#ff9d86" : "#ffffff").multiplyScalar(0.8 + r() * 0.4) });
  }
  group.add(instances(cy, M.leaf, cyp));
  group.add(instances(tuft(14, "#4a5a3a", "#a3ab6c", 5, 1), M.canopy, olives));
  group.add(instances(grass(5, "#6f7a3c", "#f0cf86", 12), surface({ sway: 0.09, translucent: 1.2, params: { roughness: 0.9, side: THREE.DoubleSide } }), blades, false));

  // Marisol: every house a different faded colour, stacked above the harbour
  const plaster = ["#f3dcb4", "#e6a583", "#e8c07a", "#d98a78", "#f6ead0", "#a9c4b4", "#edb493", "#d9b0a0", "#f2cf94"].map((c) => surf(c, 0.9));
  const tiles = [surf("#b4553a", 0.85), surf("#c56a45", 0.85), surf("#9e4934", 0.85)];
  const placed: [number, number][] = [];
  for (let i = 0; i < 2600 && placed.length < 74; i++) {
    const t = 0.2 + r() * 0.72;
    const j = t * (SPINE.length - 1);
    const s = Math.min(SPINE.length - 2, Math.floor(j));
    const [ax, ad] = SPINE[s];
    const [bx, bd] = SPINE[s + 1];
    const f = j - s;
    const ux = bx - ax;
    const ud = bd - ad;
    const l = Math.hypot(ux, ud);
    const off = (r() * 1.2 - 0.12) * lerp(24, 11, t);
    // The seaward face that looks back toward the line
    const x = ax + ux * f + (ud / l) * -off * (ux < 0 ? 1 : -1);
    const d = ad + ud * f - Math.abs(ux / l) * off;
    const z = trackZ(x) + d;
    const y = ground(x, z);
    if (y < 1.6 || y > 26 || placed.some((p) => Math.hypot(p[0] - x, p[1] - d) < 3.3)) continue;
    placed.push([x, d]);
    const w = 2.3 + r() * 1.3;
    house(
      k, r() < 0.4 ? gl : null, x, y - 0.4, z, Math.atan2(-ud, ux) + (r() - 0.5) * 0.5,
      { w, d: 2.3 + r() * 1.0, h: 2.3 + Math.floor(r() * 3) * 1.25, roof: 0.62 + r() * 0.3, wall: plaster[Math.floor(r() * 9)], tile: tiles[Math.floor(r() * 3)], beams: surf("#efe2c6", 0.8), lit: 0.5, over: 0.16, chimney: r() < 0.4 },
      r,
    );
  }
  {
    // Domed chapel and its bell tower on the crest
    const x = 783;
    const d = 63;
    const z = trackZ(x) + d;
    const y = ground(x, z) - 0.4;
    const white = surf("#fbeed6", 0.85);
    const blue = surf("#2f8088", 0.45);
    k.at(x, y, z, -0.6, 1, () => {
      k.box(white, 5.2, 4.4, 5.2, 0, 2.0, 0);
      k.cyl(white, 2.2, 2.2, 1.2, 0, 4.8, 0, 20);
      k.lathe(blue, [[2.35, 0], [2.2, 0.8], [1.7, 1.6], [0.9, 2.2], [0.25, 2.45], [0.2, 2.9], [0, 3.0]], 0, 5.35, 0, 24);
      k.sphere(S.brass, 0.17, 0, 8.6, 0, 8);
      k.box(white, 2.0, 10.4, 2.0, -3.6, 5, 0.6);
      k.box(surf("#e8c79a", 0.8), 2.3, 0.3, 2.3, -3.6, 10.2, 0.6);
      for (const [ex, ez] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) k.box(surf("#5b3a30", 0.9), ex ? 0.1 : 0.8, 1.5, ez ? 0.1 : 0.8, -3.6 + ex * 0.98, 8.9, 0.6 + ez * 0.98);
      k.cyl(blue, 0.05, 1.55, 1.7, -3.6, 11.2, 0.6, 4, 0, Math.PI / 4);
    });
  }
  // Harbour wall, quay lamps, moored boats
  for (let i = 0; i < 9; i++) {
    const x = 752 - i * 2.4;
    const d = 58 + Math.sin(i * 0.4) * 3;
    k.chamfer(surf("#b99a7c", 0.95), 2.9, 2.6, 2.4, 0.12, x, 0.1, trackZ(x) + d, 0, 0.15 * i);
    if (i % 2 === 0) lampPost(k, gl, x, 1.3, trackZ(x) + d, 2.4, "#ffbf6a", 0.9);
  }

  // The keeper's light
  const L = { x: 737.5, d: 92 };
  const lz = trackZ(L.x) + L.d;
  const ly = Math.max(ground(L.x, lz), 5) - 0.5;
  k.at(L.x, ly, lz, 0, 1, () => {
    const white = surf("#fbf0da", 0.7);
    const band = surf("#b5442f", 0.7);
    k.cyl(surf("#c9a585", 0.95), 3.0, 3.5, 1.6, 0, 0.3, 0, 18);
    [0, 1, 2, 3, 4].forEach((i) => k.cyl(i % 2 ? band : white, 1.62 - (i + 1) * 0.12, 1.62 - i * 0.12, 2.7, 0, 2.4 + i * 2.7, 0, 24));
    k.cyl(surf("#efe0c4", 0.7), 1.65, 1.35, 0.35, 0, 14.75, 0, 24);
    k.torus(S.iron, 1.6, 0.04, 0, 15.5, 0, Math.PI / 2, 0, 0, 24);
    k.torus(S.iron, 1.6, 0.03, 0, 15.2, 0, Math.PI / 2, 0, 0, 24);
    for (let i = 0; i < 12; i++) k.cyl(S.iron, 0.03, 0.03, 0.62, Math.cos(i * 0.524) * 1.6, 15.22, Math.sin(i * 0.524) * 1.6, 5);
    k.cyl(surf("#ffd68a", 1, 0, 9), 0.78, 0.78, 1.5, 0, 15.7, 0, 14);
    for (let i = 0; i < 8; i++) k.cyl(S.iron, 0.035, 0.035, 1.6, Math.cos(i * 0.785) * 0.92, 15.7, Math.sin(i * 0.785) * 0.92, 5);
    k.lathe(band, [[1.2, 0], [1.05, 0.35], [0.5, 0.95], [0.14, 1.2], [0.1, 1.6], [0, 1.7]], 0, 16.5, 0, 20);
    for (const yy of [4, 8, 11.5]) k.box(S.window, 0.4, 0.62, 0.2, 0, yy, -1.62 + yy * 0.045);
  });
  gl.add(L.x, ly + 15.7, lz, 9, "#ffcf85", 0.9, 0.03);
  const lamp = new THREE.Group();
  lamp.position.set(L.x, ly + 15.7, lz);
  const b1 = beam(74, 0.5, 5.5, "#ffd59a", 0.3);
  const b2 = beam(74, 0.5, 5.5, "#ffd59a", 0.3);
  b2.rotation.y = Math.PI;
  lamp.add(b1, b2);
  group.add(lamp);

  // Sea stacks and a natural arch standing in the surf
  const stacks: Item[] = [];
  for (const [x, d, w, h] of [[690, 46, 5, 13], [682, 52, 3.4, 8], [676, 78, 6.5, 19], [668, 84, 4, 10], [702, 104, 4.4, 13], [640, 62, 7, 16], [632, 70, 4, 9], [735, 104, 5, 5], [730, 98, 3, 3], [752, 100, 6, 4], [620, 30, 5, 9]])
    stacks.push({ x, y: -2, z: trackZ(x) + d, sx: w, sy: h, sz: w, ry: r() * 6 });
  for (let i = 0; i < 70; i++) {
    const x = 608 + r() * 140;
    const d = 11 + r() * 12;
    const s = 0.8 + r() * 2.2;
    if (x > 636 && x < 700) continue;
    stacks.push({ x, y: -0.6, z: trackZ(x) + d, sx: s * 1.4, sy: s, sz: s, ry: r() * 6 });
  }
  group.add(instances(boulder(17, "#a87558", "#a9a05c", 0.72, 12, 1), M.rock, stacks));
  const rock = surf("#c08a68", 0.95, 0, 0, (x, y, z, ny, c) => {
    c.multiplyScalar(0.72 + clamp(0.5 + Math.sin(y * 1.6 + noise3(x * 0.2, y * 0.2, z * 0.2) * 4) * 0.5) * 0.42);
    if (ny > 0.75) c.lerp(col("#a9a05c"), 0.6);
  });
  k.geo(rock, limb([[0, -5, 0], [1.5, 8, 0], [8, 15, 1], [15, 11, 1], [18, -5, 0]], 4.2, 3.4, 4, 30, 12), 652, 0, trackZ(652) + 96);
  // The gate to the desert: a sandstone arch thrown across the line
  for (let i = 0; i < 4; i++)
    k.geo(
      rock,
      limb([[i * 1.2, -4, -16], [i * 0.7, 6, -14.2], [0, 14.6 + i * 0.5, -7.5], [0, 16.4 + i * 0.6, 0.5], [0, 14 + i * 0.4, 8], [-i * 0.6, 5, 14.6], [-i, -4, 16]], 3.6, 3.9, i * 2.7, 36, 12),
      842 + i * 3.6, trackY(846), trackZ(846),
    );

  group.add(trackBed(596, 862, { ballast: "#b39a80" }));
  group.add(viaduct(641, 696, { bay: 11, ground: (x, z) => Math.max(-6, ground(x, z)), stone: surf("#d9b592", 0.95), trim: surf("#f0d9b6", 0.9) }));

  // Boats: some under sail, some drawn up on the sand
  const fleet = [
    [712, 72, 1.5, 0.4], [698, 128, 1.9, -0.3], [722, 150, 2.0, 0.6], [664, 112, 1.7, 0.2], [744, 132, 1.8, -0.5], [688, 210, 2.6, 0.3], [640, 170, 2.2, -0.2], [760, 220, 2.6, 0.5], [676, 24, 1.1, 0.8],
  ].map(([x, d, s, a]) => ({ x, z: trackZ(x) + d, s, a, p: r() * 6 }));
  const boats = instances(sailboat(), M.kit, fleet.map((f) => ({ x: f.x, y: 0, z: f.z, s: f.s, ry: f.a })), true, false);
  boats.frustumCulled = false;
  group.add(boats);
  for (const [x, d, a, c] of [[658, -34, 0.6, "#2f7f86"], [664, -35.5, 0.2, "#c4573a"], [676, -34.6, -0.4, "#e0a94a"]] as const) {
    const z = trackZ(x) + d;
    k.at(x, ground(x, z) + 0.25, z, a, 1, () => {
      const s = new THREE.Shape();
      s.moveTo(-1.3, 0.4);
      s.quadraticCurveTo(-1.2, -0.12, -0.6, -0.18);
      s.lineTo(0.7, -0.18);
      s.quadraticCurveTo(1.3, -0.1, 1.6, 0.5);
      s.closePath();
      k.extrude(surf(c, 0.6), s, 0.6, 0, 0, -0.3, { bevel: 0.1 });
      k.box(surf("#e9d9b8", 0.7), 2.5, 0.05, 0.6, 0.1, 0.42, 0);
      for (const o of [-0.5, 0.4]) k.box(S.wood, 0.2, 0.05, 0.86, o, 0.5, 0);
    });
  }
  for (const [x, d, c] of [[661, -38.5, "#d9694a"], [671, -38, "#f0c060"], [668, -40.5, "#5da7a5"]] as const) {
    const z = trackZ(x) + d;
    const y = ground(x, z);
    k.cyl(S.plank, 0.03, 0.03, 1.8, x, y + 0.9, z, 6);
    k.lathe(surf(c, 0.8), [[1.0, 0], [0.55, 0.26], [0, 0.38]], x, y + 1.6, z, 12);
    person(k, x + 0.8, y, z + 0.4, 1, "#e9dcc2", { hat: "#d9b26a" });
  }

  group.add(telegraph(k, 703, 838, 4.7, 17, ground, 5.2));
  group.add(
    halt(2, gl, {
      ground, deck: surf("#e4d3b2", 0.85),
      props: (h, y) => {
        h.chamfer(S.plank, 0.7, 0.34, 0.46, 0.02, -1.2, y + 0.21, -2.95);
        for (let i = 0; i < 12; i++) h.sphere(surf("#f2c53d", 0.5), 0.085, -1.44 + (i % 4) * 0.16, y + 0.42 + (i > 7 ? 0.08 : 0), -3.08 + Math.floor((i % 8) / 4) * 0.2, 8);
        h.torus(surf("#e8dcc4", 0.7), 0.24, 0.07, -0.55, y + 0.3, -3.1, 0.25, 0, 0, 18);
        for (let i = 0; i < 4; i++) h.torus(surf("#b5442f", 0.7), 0.24, 0.074, -0.55, y + 0.3, -3.1, 0.25, 0, i * 1.57 + 0.4, 6, 0.6);
        person(h, 1.0, y + 0.03, -2.8, 1.0, "#1f5f68", { hat: "#e2c890", lantern: true });
      },
    }),
  );
  group.add(k.mesh(M.kit), gl.mesh());

  group.add(birds(Array.from({ length: 22 }, () => ({ x: 640 + r() * 130, y: 18 + r() * 18, z: 24 + r() * 80, r: 9 + r() * 16, s: 0.55 + r() * 0.4 })), "#fff0dc"));
  group.add(mist(Array.from({ length: 10 }, () => ({ x: 600 + r() * 240, y: 1.5 + r() * 3, z: 50 + r() * 180, w: 40 + r() * 40, h: 2 + r() * 3, a: 0.4 })), { tint: "#fff2e2" }));
  group.add(motes({ count: 140, box: [40, 18, 40], velocity: [0.5, 0.12, 0.2], sway: 0.8, size: [0.014, 0.036], color: "#ffd9a0", power: 2.2, soft: 0.5 }));

  const o = new THREE.Object3D();
  return {
    group, span: [599.01, 851], ground,
    view: {
      eye: [712, 29, -20], look: [738, 21, 78],
      spots: [[L.x, ly + 15.7, lz], [780, 24, trackZ(780) + 58], [690, 2, trackZ(690) + 32]],
    },
    update: (t) => {
      lamp.rotation.y = t * 0.24;
      fleet.forEach((f, i) => {
        o.position.set(f.x + Math.sin(t * 0.05 + f.p) * 5, Math.sin(t * 0.9 + f.p) * 0.16, f.z);
        o.rotation.set(Math.sin(t * 0.8 + f.p) * 0.06 + 0.07, f.a, Math.sin(t * 0.6 + f.p) * 0.05);
        o.scale.setScalar(f.s);
        o.updateMatrix();
        boats.setMatrixAt(i, o.matrix);
      });
      boats.instanceMatrix.needsUpdate = true;
    },
  };
}
