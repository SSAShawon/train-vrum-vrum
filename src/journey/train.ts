import * as THREE from "three";
import { Kit, arch, archFrame, rectShape, surf, type Surf } from "./kit";
import { M } from "./materials";
import { ROW, Lettering } from "./lettering";
import { portalMaterial, type PortalUniforms } from "./portal";
import { frameAt, makeFrame } from "./track";
import { damp, noise3, rng } from "./math";
import { ATMOS_PARS, NOISE_PARS, U, atmosUniforms } from "./glsl";
import type { Steam } from "./steam";

/** Distance from the front buffers to the middle of each vehicle. */
export const OFFSET = {
  loco: 5.3,
  tender: 13.55,
  coach: (i: number) => 21.35 + i * 9.75,
  tail: 65.2,
};

const PAINT = {
  navy: surf("#1a3a70", 0.42),
  navyDeep: surf("#10264c", 0.46),
  cream: surf("#eddcb8", 0.5),
  gold: surf("#e0ac4c", 0.26, 1),
  brass: surf("#d9a13c", 0.22, 1),
  copper: surf("#c9763f", 0.26, 1),
  black: surf("#23262e", 0.5, 0.3),
  iron: surf("#22252c", 0.6, 0.55),
  steel: surf("#a3a9b3", 0.3, 1),
  oxblood: surf("#6e1c17", 0.45),
  roof: surf("#39414f", 0.8, 0),
  mahogany: surf("#5b2814", 0.36),
  leather: surf("#1b1411", 0.8),
};
const lamp = (hex: string, glow: number) => surf(hex, 1, 0, glow);

/** Each coach wears the colours of the world it opens onto. */
const LIVERY = ["#1f4a7a", "#1d4a37", "#157079", "#93401f", "#1d1b52", "#8c4a72"];

const R = 0.88;
const CRANK = 0.36;
const DRIVERS = [5.3 - 4.05, 5.3 - 5.9, 5.3 - 7.75];
const ROD = 2.5;

/* -------------------------------------------------------------- locomotive */

function wheelDisc(k: Kit, z: number, out: number, r: number, spokes: number, crank: number | null) {
  const rim: [number, number][] = [
    [r - 0.13, -0.06], [r - 0.02, -0.06], [r, 0.03], [r + 0.05, 0.035], [r + 0.05, 0.07], [r - 0.13, 0.07], [r - 0.13, -0.06],
  ];
  // Lathe revolves around Y; tip it so the axle runs across the track.
  k.lathe(PAINT.steel, rim, 0, 0, z, 40, out < 0 ? Math.PI / 2 : -Math.PI / 2, 0, 0);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const m = r * 0.5;
    k.geo(
      PAINT.oxblood, SPOKE, Math.cos(a) * m, Math.sin(a) * m, z, 0, 0, a - Math.PI / 2, r / 0.88, (r - 0.16) / 0.72, 1,
    );
  }
  k.torus(PAINT.oxblood, r - 0.145, 0.035, 0, 0, z, 0, 0, 0, 36);
  k.cylZ(PAINT.steel, r * 0.17, 0.2, 0, 0, z + out * 0.02, 18);
  k.cylZ(PAINT.brass, r * 0.085, 0.06, 0, 0, z + out * 0.13, 12);
  if (crank !== null) {
    const px = Math.cos(crank) * CRANK;
    const py = Math.sin(crank) * CRANK;
    k.cylZ(PAINT.steel, 0.12, 0.17, px, py, z + out * 0.04, 14);
    k.cylZ(PAINT.steel, 0.055, 0.34, px, py, z + out * 0.18, 10);
    const s = new THREE.Shape();
    s.absarc(0, 0, r - 0.14, crank + Math.PI - 0.62, crank + Math.PI + 0.62, false);
    s.absarc(0, 0, r - 0.42, crank + Math.PI + 0.42, crank + Math.PI - 0.42, true);
    s.closePath();
    k.extrude(PAINT.oxblood, s, 0.1, 0, 0, z - 0.05);
  }
}
const SPOKE = new THREE.CylinderGeometry(0.021, 0.034, 0.72, 6);

function buildLocomotive() {
  const k = new Kit();
  const P = PAINT;
  const C = 2.32;
  // Measured back from the front buffers, as an engineer would draw it.
  k.at(5.3, 0, 0, 0, 1, () => {
    k.box(P.iron, 9.2, 0.46, 0.86, -5.2, 0.96, 0);
    k.chamfer(P.oxblood, 0.17, 0.46, 2.26, 0.03, -0.62, 1.05, 0);
    for (const y of [0.88, 1.22]) k.box(P.gold, 0.012, 0.018, 2.02, -0.53, y, 0);
    for (const z of [-1.0, 1.0]) k.box(P.gold, 0.012, 0.35, 0.018, -0.53, 1.05, z);
    for (const z of [-0.76, 0.76]) {
      k.cylX(P.iron, 0.12, 0.3, -0.4, 1.05, z, 18);
      k.cylX(P.steel, 0.07, 0.26, -0.2, 1.05, z, 12);
      k.lathe(P.steel, [[0, 0.05], [0.14, 0.042], [0.23, 0.02], [0.245, 0], [0.24, -0.03], [0, -0.03]], -0.08, 1.05, z, 26, 0, 0, -Math.PI / 2);
    }
    k.torus(P.steel, 0.09, 0.026, -0.44, 0.98, 0, 0, Math.PI / 2, 0, 16);
    k.rod(P.steel, [-0.44, 0.9, 0], [-0.4, 0.62, 0], 0.024);

    // Running plate, with its step up over the cylinders
    const plate = new THREE.Shape();
    plate.moveTo(-0.52, 1.24);
    plate.lineTo(-2.55, 1.24);
    plate.quadraticCurveTo(-2.85, 1.25, -2.98, 1.36);
    plate.quadraticCurveTo(-3.08, 1.47, -3.35, 1.47);
    plate.lineTo(-9.7, 1.47);
    plate.lineTo(-9.7, 1.41);
    plate.lineTo(-3.35, 1.41);
    plate.quadraticCurveTo(-3.02, 1.41, -2.92, 1.3);
    plate.quadraticCurveTo(-2.82, 1.19, -2.55, 1.18);
    plate.lineTo(-0.52, 1.18);
    plate.closePath();
    k.extrude(P.navyDeep, plate, 2.24, 0, 0, -1.12, { crease: 0.6 });
    for (const z of [-1.125, 1.125])
      k.tube(P.gold, [[-0.55, 1.21, z], [-2.5, 1.21, z], [-2.98, 1.33, z], [-3.4, 1.44, z], [-6, 1.44, z], [-9.65, 1.44, z]], 0.016, 60, 5, 0.2);

    // Smokebox and its door
    k.cylX(P.black, 0.87, 1.56, -1.95, C, 0, 44);
    k.box(P.iron, 1.25, 0.6, 1.05, -1.95, 1.4, 0);
    k.torus(P.steel, 0.845, 0.032, -1.17, C, 0, 0, Math.PI / 2, 0, 48);
    k.lathe(P.black, [[0, 0.15], [0.24, 0.142], [0.48, 0.105], [0.66, 0.045], [0.72, 0], [0.86, -0.01]], -1.17, C, 0, 44, 0, 0, -Math.PI / 2);
    k.torus(P.steel, 0.7, 0.02, -1.135, C, 0, 0, Math.PI / 2, 0, 44);
    for (const y of [-0.28, 0.28]) k.chamfer(P.steel, 0.04, 0.07, 1.16, 0.012, -1.06, C + y, 0.12);
    k.rod(P.steel, [-1.07, C - 0.36, 0.68], [-1.07, C + 0.36, 0.68], 0.03);
    k.cylX(P.brass, 0.07, 0.14, -0.99, C, 0, 14);
    k.rod(P.steel, [-0.94, C, 0], [-0.94, C + 0.19, -0.1], 0.018);
    k.rod(P.steel, [-0.92, C, 0], [-0.92, C - 0.2, -0.03], 0.018);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      k.sphere(P.black, 0.022, -1.13, C + Math.sin(a) * 0.79, Math.cos(a) * 0.79, 6);
      for (const x of [-1.32, -2.6]) if (Math.sin(a) > -0.5) k.sphere(P.black, 0.02, x, C + Math.sin(a) * 0.872, Math.cos(a) * 0.872, 5);
    }

    // Boiler: gentle taper, polished bands
    k.cylX(P.navy, 0.775, 3.75, -4.6, C, 0, 48, 0.835);
    [-2.76, -3.68, -4.6, -5.52, -6.44].forEach((x, i) => k.cylX(P.gold, 0.79 + i * 0.0142, 0.045, x, C, 0, 48));
    const fb = new THREE.Shape();
    fb.moveTo(-0.87, 1.44);
    fb.lineTo(0.87, 1.44);
    fb.lineTo(0.87, C);
    fb.absarc(0, C, 0.87, 0, Math.PI, false);
    fb.closePath();
    k.profile(P.navy, fb, 1.62, -8.1, 0, 0, 0.6, 22);
    const band = new THREE.Shape();
    band.moveTo(-0.884, 1.44);
    band.lineTo(0.884, 1.44);
    band.lineTo(0.884, C);
    band.absarc(0, C, 0.884, 0, Math.PI, false);
    band.closePath();
    k.profile(P.gold, band, 0.04, -6.52, 0, 0, 0.6, 22);
    k.profile(P.gold, band, 0.04, -8.02, 0, 0, 0.6, 22);

    // Chimney with a copper cap
    k.lathe(P.black, [[0.46, 0], [0.4, 0.06], [0.3, 0.16], [0.265, 0.32], [0.265, 0.62], [0.3, 0.76]], -1.95, C + 0.79, 0, 32);
    k.lathe(P.copper, [[0.3, 0.72], [0.345, 0.78], [0.375, 0.86], [0.365, 0.93], [0.3, 0.955], [0.25, 0.93], [0.24, 0.7]], -1.95, C + 0.79, 0, 32);
    k.cylX(P.black, 0.01, 0.01, -1.95, C + 1.4, 0, 6);

    // Domes, safety valves, whistle
    const dome: [number, number][] = [[0.47, 0], [0.4, 0.05], [0.345, 0.13], [0.33, 0.3], [0.325, 0.42], [0.29, 0.56], [0.21, 0.66], [0.1, 0.715], [0, 0.73]];
    k.lathe(P.brass, dome, -4.35, C + 0.75, 0, 32);
    k.lathe(P.navy, dome, -3.15, C + 0.72, 0, 28, 0, 0, 0, 0.78);
    k.torus(P.gold, 0.262, 0.016, -3.15, C + 1.0, 0, Math.PI / 2, 0, 0, 28);
    for (const z of [-0.14, 0.14]) {
      k.cyl(P.brass, 0.07, 0.09, 0.3, -6.95, C + 0.98, z, 14);
      k.cyl(P.brass, 0.095, 0.075, 0.05, -6.95, C + 1.15, z, 14);
    }
    k.cyl(P.brass, 0.045, 0.045, 0.26, -7.6, C + 1.05, 0.24, 12);
    k.cyl(P.brass, 0.06, 0.06, 0.05, -7.6, C + 1.2, 0.24, 12);

    for (const sd of [-1, 1]) {
      // Handrail
      k.rod(P.steel, [-1.3, C + 0.42, sd * 0.94], [-7.95, C + 0.42, sd * 0.97], 0.017);
      for (let x = -1.5; x > -7.8; x -= 1.05) {
        k.rod(P.steel, [x, C + 0.42, sd * 0.94], [x, C + 0.37, sd * 0.74], 0.014);
        k.sphere(P.brass, 0.034, x, C + 0.42, sd * 0.945, 8);
      }
      // Splashers over the driving wheels
      for (const dx of [-4.05, -5.9, -7.75]) {
        const s = new THREE.Shape();
        const a0 = Math.asin((1.47 - R) / 1.0);
        s.moveTo(Math.cos(a0), 1.47 - R);
        s.absarc(0, 0, 1.0, a0, Math.PI - a0, false);
        s.closePath();
        const z = sd < 0 ? -1.04 : 0.74;
        k.extrude(P.navy, s, 0.3, dx, R, z, { crease: 0.5, curve: 18 });
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= 12; i++) {
          const a = a0 + ((Math.PI - 2 * a0) * i) / 12;
          pts.push([dx + Math.cos(a), R + Math.sin(a), sd * 1.045]);
        }
        k.tube(P.gold, pts, 0.017, 24, 5);
      }
      // Outside cylinder, valve chest, steam pipe
      k.cylX(P.navy, 0.37, 1.12, -2.22, 0.95, sd * 0.98, 30);
      k.cylX(P.steel, 0.33, 0.06, -1.63, 0.95, sd * 0.98, 26);
      k.cylX(P.steel, 0.12, 0.1, -1.58, 0.95, sd * 0.98, 14);
      for (const x of [-1.72, -2.72]) k.cylX(P.gold, 0.382, 0.045, x, 0.95, sd * 0.98, 30);
      k.cylX(P.steel, 0.1, 0.22, -2.86, 0.95, sd * 0.98, 14);
      k.tube(P.black, [[-2.0, 2.0, sd * 0.78], [-2.08, 1.72, sd * 1.0], [-2.18, 1.4, sd * 1.02], [-2.2, 1.2, sd * 0.98]], 0.12, 16, 10);
      for (const y of [-0.15, 0.15]) k.box(P.steel, 1.05, 0.05, 0.07, -3.35, 0.95 + y, sd * 0.98);
      k.box(P.iron, 0.07, 0.62, 0.12, -3.88, 1.08, sd * 1.0);
      // Injector and sand pipes
      k.tube(P.copper, [[-7.3, 1.9, sd * 0.92], [-6.9, 1.62, sd * 1.0], [-6.7, 1.52, sd * 1.02], [-6.4, 1.9, sd * 0.9]], 0.026, 20, 6);
      k.tube(P.iron, [[-3.15, 2.95, sd * 0.3], [-3.18, 2.5, sd * 0.86], [-3.2, 1.5, sd * 0.9], [-3.3, 0.5, sd * 0.72]], 0.022, 24, 5);
      k.chamfer(P.black, 0.34, 0.2, 0.2, 0.03, -4.95, 1.57, sd * 0.98);
      k.cylX(P.brass, 0.03, 0.1, -4.74, 1.6, sd * 0.98, 8);
      // Cab side with its arched window
      const cab = new THREE.Shape();
      cab.moveTo(-8.08, 1.0);
      cab.lineTo(-9.72, 1.0);
      cab.lineTo(-9.72, 2.06);
      cab.quadraticCurveTo(-9.7, 2.34, -9.42, 2.42);
      cab.lineTo(-9.42, 3.22);
      cab.lineTo(-8.08, 3.22);
      cab.closePath();
      cab.holes.push(arch(new THREE.Path(), 0.66, 2.24, 2.78, 0.16, -8.72));
      k.extrude(P.navy, cab, 0.07, 0, 0, sd < 0 ? -1.14 : 1.07, { crease: 0.5 });
      k.extrude(P.gold, archFrame(0.66, 2.24, 2.78, 0.16, 0.035, -8.72), 0.03, 0, 0, sd < 0 ? -1.16 : 1.13);
      const zz = sd * 1.146;
      for (const y of [1.16, 1.98]) k.box(P.gold, 1.36, 0.016, 0.012, -8.88, y, zz);
      for (const x of [-8.2, -9.56]) k.box(P.gold, 0.016, 0.82, 0.012, x, 1.57, zz);
      k.rod(P.brass, [-9.78, 1.2, sd * 1.12], [-9.78, 2.3, sd * 1.12], 0.018);
      for (const y of [0.42, 0.76]) k.box(P.iron, 0.42, 0.035, 0.3, -9.1, y, sd * 1.02);
      k.box(P.iron, 0.05, 0.7, 0.05, -9.1, 0.72, sd * 0.94);
      // Buffer-beam lamps
      k.chamfer(P.black, 0.17, 0.22, 0.18, 0.03, -0.72, 1.37, sd * 0.66);
      k.cylX(lamp("#ffc978", 9), 0.068, 0.02, -0.625, 1.38, sd * 0.66, 16);
      k.torus(P.brass, 0.072, 0.014, -0.625, 1.38, sd * 0.66, 0, Math.PI / 2, 0, 18);
      k.torus(P.brass, 0.05, 0.01, -0.72, 1.5, sd * 0.66, 0, 0, 0, 12, Math.PI);
    }
    // Air pump on the visitor's side
    k.cyl(P.black, 0.12, 0.12, 0.34, -3.55, 1.98, -0.99, 16);
    k.cyl(P.black, 0.12, 0.12, 0.3, -3.55, 1.62, -0.99, 16);
    for (const y of [1.46, 1.79, 2.16]) k.cyl(P.brass, 0.14, 0.14, 0.04, -3.55, y, -0.99, 16);

    // Cab interior: firelight on the backhead
    k.box(P.navyDeep, 0.06, 1.9, 2.16, -8.12, 2.3, 0);
    k.box(surf("#3a2010", 0.8, 0, 0.5), 0.05, 1.2, 1.5, -8.2, 2.0, 0);
    k.cylX(lamp("#ff6a1c", 7), 0.2, 0.03, -8.24, 1.72, 0, 18);
    k.torus(P.brass, 0.21, 0.024, -8.25, 1.72, 0, 0, Math.PI / 2, 0, 18);
    for (const z of [-0.42, 0, 0.42]) k.cylX(lamp("#ffd9a0", 1.2), 0.07, 0.03, -8.24, 2.42, z, 12);
    k.box(P.mahogany, 1.7, 0.06, 2.1, -8.95, 1.2, 0);
    const roof = new THREE.Shape();
    roof.moveTo(-1.26, 3.18);
    roof.quadraticCurveTo(-0.82, 3.68, 0, 3.7);
    roof.quadraticCurveTo(0.82, 3.68, 1.26, 3.18);
    roof.lineTo(1.2, 3.16);
    roof.quadraticCurveTo(0.78, 3.6, 0, 3.62);
    roof.quadraticCurveTo(-0.78, 3.6, -1.2, 3.16);
    roof.closePath();
    k.profile(P.roof, roof, 2.36, -10.2, 0, 0, 0.6, 14);
    const gable = new THREE.Shape();
    gable.moveTo(-1.1, 3.2);
    gable.quadraticCurveTo(-0.78, 3.58, 0, 3.6);
    gable.quadraticCurveTo(0.78, 3.58, 1.1, 3.2);
    gable.closePath();
    k.profile(P.navy, gable, 0.05, -8.13);

    // The great headlamp
    k.box(P.iron, 0.24, 0.12, 0.2, -1.32, C + 0.9, 0);
    k.cylX(P.brass, 0.215, 0.34, -1.3, C + 1.13, 0, 28);
    k.lathe(P.brass, [[0, 0.16], [0.06, 0.15], [0.09, 0.05], [0.16, 0]], -1.3, C + 1.31, 0, 16);
    k.torus(P.brass, 0.215, 0.03, -1.13, C + 1.13, 0, 0, Math.PI / 2, 0, 28);
    k.cylX(lamp("#ffd28a", 16), 0.185, 0.03, -1.135, C + 1.13, 0, 24);

    // Leading and trailing trucks
    k.box(P.iron, 1.95, 0.16, 0.5, -2.05, 0.52, 0);
    for (const z of [-0.5, 0.5]) k.box(P.iron, 2.1, 0.22, 0.06, -2.05, 0.44, z);
    k.box(P.iron, 1.5, 0.5, 0.9, -8.2, 0.9, 0);
    k.box(P.iron, 1.3, 0.26, 0.08, -9.1, 0.5, -0.86);
    k.box(P.iron, 1.3, 0.26, 0.08, -9.1, 0.5, 0.86);
  });
  return k;
}

function buildTender() {
  const k = new Kit();
  const P = PAINT;
  const L = 5.2;
  k.box(P.iron, L, 0.34, 1.7, 0, 0.92, 0);
  const body = new THREE.Shape();
  body.moveTo(-1.12, 1.08);
  body.lineTo(1.12, 1.08);
  body.lineTo(1.12, 2.34);
  body.quadraticCurveTo(1.13, 2.52, 1.24, 2.62);
  body.lineTo(1.16, 2.66);
  body.quadraticCurveTo(1.02, 2.5, 1.0, 2.34);
  body.lineTo(-1.0, 2.34);
  body.quadraticCurveTo(-1.02, 2.5, -1.16, 2.66);
  body.lineTo(-1.24, 2.62);
  body.quadraticCurveTo(-1.13, 2.52, -1.12, 2.34);
  body.closePath();
  k.profile(P.navy, body, L - 0.1, -L / 2 + 0.05, 0, 0, 0.5, 6);
  for (const x of [-L / 2 + 0.09, L / 2 - 0.09]) k.box(P.navy, 0.08, 0.36, 2.1, x, 2.42, 0);
  for (const sd of [-1, 1]) {
    const z = sd * 1.126;
    for (const y of [1.26, 2.18]) k.box(P.gold, 4.5, 0.018, 0.012, 0, y, z);
    for (const x of [-2.25, 2.25]) k.box(P.gold, 0.018, 0.92, 0.012, x, 1.72, z);
    k.rod(P.gold, [-2.52, 2.64, sd * 1.21], [2.52, 2.64, sd * 1.21], 0.018);
    k.box(P.iron, 4.9, 0.05, 0.22, 0, 1.06, sd * 1.1);
    for (const x of [-1.6, 0, 1.6]) {
      k.chamfer(P.black, 0.3, 0.34, 0.14, 0.03, x, 0.5, sd * 0.86);
      for (let i = 0; i < 4; i++) k.box(P.iron, 0.78 - i * 0.13, 0.04, 0.09, x, 0.74 + i * 0.045, sd * 0.87);
    }
    k.box(P.iron, 4.4, 0.12, 0.06, 0, 0.5, sd * 0.82);
    k.rod(P.brass, [2.62, 1.2, sd * 1.06], [2.62, 2.2, sd * 1.06], 0.018);
  }
  // Coal, heaped by hand
  const coal = new THREE.PlaneGeometry(4.4, 1.98, 30, 14).rotateX(-Math.PI / 2);
  const cp = coal.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i);
    const z = cp.getZ(i);
    const e = Math.max(0, 1 - Math.pow(Math.abs(z) / 1.0, 3)) * Math.max(0, 1 - Math.pow(Math.abs(x) / 2.24, 4));
    cp.setY(i, 2.4 + e * (0.42 + x * 0.07) + noise3(x * 3.4, z * 3.4, 2) * 0.13 + noise3(x * 8, z * 8, 5) * 0.08);
  }
  const flat = coal.toNonIndexed();
  flat.computeVertexNormals();
  k.geo(surf("#1b1d24", 0.42, 0.35), flat);
  for (const z of [-0.5, 0.5]) k.rod(P.steel, [-2.68, 0.9, z], [-2.68, 2.5, z], 0.016);
  for (let y = 1.1; y < 2.5; y += 0.27) k.rod(P.steel, [-2.68, y, -0.5], [-2.68, y, 0.5], 0.014);
  return k;
}

/* ------------------------------------------------------------------ coaches */

const L = 9.2;
const HW = 1.15;
const FLOOR = 1.0;
const WAIST = 1.62;
const BELT = 2.76;
const EAVE = 3.08;
const DOOR = { w: 1.12, sill: 1.02, spring: 2.42, rise: 0.26 };
const WIN = { w: 0.8, sill: 1.72, spring: 2.36, rise: 0.24, xs: [-3.72, -2.64, -1.56, 1.56, 2.64, 3.72] };

function coachSide(k: Kit, paint: Surf, sd: -1 | 1) {
  const P = PAINT;
  const T = 0.08;
  const z0 = sd < 0 ? -HW : HW - T;
  const zo = sd * (HW + 0.008);
  const d2 = DOOR.w / 2;

  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -L / 2 : d2;
    k.extrude(paint, rectShape(x0, FLOOR, x0 + L / 2 - d2, WAIST), T, 0, 0, z0);
    // Gold lining and a small enamel crest on the lower panel
    const cx = s * (L / 4 + d2 / 2);
    const hw = L / 4 - d2 / 2 - 0.2;
    for (const y of [1.14, 1.5]) k.box(P.gold, hw * 2, 0.013, 0.012, cx, y, zo);
    for (const e of [-1, 1]) k.box(P.gold, 0.013, 0.373, 0.012, cx + e * hw, 1.32, zo);
    k.cylZ(P.gold, 0.15, 0.03, cx, 1.32, zo, 24);
    k.cylZ(paint, 0.125, 0.045, cx, 1.32, zo, 24);
    for (let i = 0; i < 4; i++) k.box(P.gold, 0.02, 0.2, 0.055, cx, 1.32, zo, 0, 0, (i * Math.PI) / 4);
    // Waist rail and letterboard mouldings
    k.box(P.gold, L / 2 - d2, 0.03, 0.03, s * (L / 4 + d2 / 2), WAIST, zo);
    // Lantern and handrail beside the door
    k.rod(P.brass, [s * 0.71, 1.22, sd * (HW + 0.07)], [s * 0.71, 2.2, sd * (HW + 0.07)], 0.018);
    for (const y of [1.24, 2.18]) k.sphere(P.brass, 0.03, s * 0.71, y, sd * (HW + 0.05), 8);
    k.box(P.brass, 0.03, 0.03, 0.16, s * 0.9, 2.62, sd * (HW + 0.08));
    k.chamfer(lamp("#ffbe68", 7), 0.1, 0.16, 0.1, 0.015, s * 0.9, 2.48, sd * (HW + 0.14));
    k.cyl(P.brass, 0.02, 0.09, 0.07, s * 0.9, 2.59, sd * (HW + 0.14), 8);
    k.box(P.brass, 0.13, 0.02, 0.13, s * 0.9, 2.39, sd * (HW + 0.14));
  }

  const mid = new THREE.Shape();
  mid.moveTo(-L / 2, WAIST);
  mid.lineTo(-d2, WAIST);
  mid.lineTo(-d2, DOOR.spring);
  mid.absellipse(0, DOOR.spring, d2, DOOR.rise, Math.PI, 0, true, 0);
  mid.lineTo(d2, WAIST);
  mid.lineTo(L / 2, WAIST);
  mid.lineTo(L / 2, BELT);
  mid.lineTo(-L / 2, BELT);
  mid.closePath();
  for (const x of WIN.xs) mid.holes.push(arch(new THREE.Path(), WIN.w, WIN.sill, WIN.spring, WIN.rise, x));
  k.extrude(P.cream, mid, T, 0, 0, z0, { crease: 0.4, curve: 12 });
  k.box(paint, L, EAVE - BELT, T, 0, (EAVE + BELT) / 2, z0 + T / 2);
  for (const y of [BELT, EAVE - 0.03]) k.box(P.gold, L, 0.026, 0.028, 0, y, zo);
  k.box(P.gold, L, 0.02, 0.02, 0, FLOOR + 0.02, zo);

  for (const x of WIN.xs) {
    k.extrude(P.brass, archFrame(WIN.w, WIN.sill, WIN.spring, WIN.rise, 0.042, x), 0.05, 0, 0, sd < 0 ? -HW - 0.028 : HW - 0.022, { curve: 12 });
    k.box(P.brass, WIN.w, 0.02, 0.03, x, WIN.spring - 0.06, sd * (HW - 0.02));
    k.chamfer(P.brass, WIN.w + 0.14, 0.035, 0.07, 0.01, x, WIN.sill - 0.05, sd * (HW + 0.02));
  }
  for (const x of [-4.36, -3.18, -2.1, -1.02, 1.02, 2.1, 3.18, 4.36]) k.box(P.gold, 0.012, 0.98, 0.012, x, 2.19, zo);
  k.extrude(P.gold, archFrame(DOOR.w, DOOR.sill, DOOR.spring, DOOR.rise, 0.05), 0.06, 0, 0, sd < 0 ? -HW - 0.036 : HW - 0.024, { curve: 14 });
}

function doorLeaf(k: Kit, s: 1 | -1, z = 0) {
  const P = PAINT;
  const w = DOOR.w / 2 - 0.008;
  const shape = new THREE.Shape();
  if (s > 0) {
    shape.moveTo(0, DOOR.sill);
    shape.lineTo(w, DOOR.sill);
    shape.lineTo(w, DOOR.spring + DOOR.rise);
    shape.absellipse(w, DOOR.spring, w, DOOR.rise, Math.PI / 2, Math.PI, false, 0);
  } else {
    shape.moveTo(0, DOOR.sill);
    shape.lineTo(0, DOOR.spring);
    shape.absellipse(-w, DOOR.spring, w, DOOR.rise, 0, Math.PI / 2, false, 0);
    shape.lineTo(-w, DOOR.sill);
  }
  shape.closePath();
  const cx = (s * w) / 2;
  const hole = new THREE.Path();
  hole.absellipse(cx, 2.1, 0.15, 0.28, 0, Math.PI * 2, false, 0);
  shape.holes.push(hole);
  k.extrude(P.mahogany, shape, 0.05, 0, 0, z, { crease: 0.4, curve: 12 });
  const oval = new THREE.Shape();
  oval.absellipse(cx, 2.1, 0.155, 0.285, 0, Math.PI * 2, false, 0);
  k.extrude(lamp("#ffac52", 1.5), oval, 0.012, 0, 0, z + 0.02, { curve: 14 });
  const ring = new THREE.Shape();
  ring.absellipse(cx, 2.1, 0.185, 0.315, 0, Math.PI * 2, false, 0);
  const rh = new THREE.Path();
  rh.absellipse(cx, 2.1, 0.15, 0.28, 0, Math.PI * 2, false, 0);
  ring.holes.push(rh);
  k.extrude(P.brass, ring, 0.09, 0, 0, z - 0.02, { curve: 14 });
  for (const f of [-0.02, 0.058]) {
    for (const y of [1.18, 1.62]) k.box(P.gold, w - 0.16, 0.014, 0.012, cx, y, z + f + 0.006);
    for (const x of [0.08, w - 0.08]) k.box(P.gold, 0.014, 0.45, 0.012, s * x, 1.4, z + f + 0.006);
  }
  k.rod(P.brass, [s * (w - 0.055), 1.62, z - 0.06], [s * (w - 0.055), 1.86, z - 0.06], 0.017);
  for (const y of [1.64, 1.84]) k.box(P.brass, 0.022, 0.022, 0.07, s * (w - 0.055), y, z - 0.03);
}

function buildCoach(i: number) {
  const k = new Kit();
  const P = PAINT;
  const paint = surf(LIVERY[i], 0.4);
  coachSide(k, paint, -1);
  coachSide(k, paint, 1);
  k.at(-DOOR.w / 2, 0, 0, 0, 1, () => doorLeaf(k, 1, HW - 0.06));
  k.at(DOOR.w / 2, 0, 0, 0, 1, () => doorLeaf(k, -1, HW - 0.06));

  // Ends and the leather gangway between coaches
  for (const s of [-1, 1]) {
    const x = s * (L / 2 - 0.04);
    k.box(paint, 0.08, WAIST - FLOOR, HW * 2 - 0.02, x, (WAIST + FLOOR) / 2, 0);
    k.box(P.cream, 0.08, BELT - WAIST, HW * 2 - 0.02, x, (WAIST + BELT) / 2, 0);
    k.box(paint, 0.08, EAVE - BELT + 0.3, HW * 2 - 0.02, x, (EAVE + BELT) / 2 + 0.12, 0);
    for (let j = 0; j < 4; j++) k.box(P.leather, 0.045, 2.0 - (j % 2) * 0.12, 1.05 - (j % 2) * 0.12, s * (L / 2 + 0.03 + j * 0.068), 2.02, 0);
    for (const z of [-0.72, 0.72]) {
      k.cylX(P.iron, 0.09, 0.22, s * (L / 2 + 0.1), 1.0, z, 12);
      k.cylX(P.steel, 0.17, 0.04, s * (L / 2 + 0.22), 1.0, z, 18);
    }
  }

  // Clerestory roof with its row of small lit panes
  const roof = new THREE.Shape();
  roof.moveTo(-1.24, EAVE - 0.05);
  roof.lineTo(1.24, EAVE - 0.05);
  roof.lineTo(1.25, EAVE + 0.02);
  roof.quadraticCurveTo(1.1, EAVE + 0.3, 0.68, EAVE + 0.38);
  roof.lineTo(-0.68, EAVE + 0.38);
  roof.quadraticCurveTo(-1.1, EAVE + 0.3, -1.25, EAVE + 0.02);
  roof.closePath();
  k.profile(P.roof, roof, L + 0.16, -L / 2 - 0.08, 0, 0, 0.6, 10);
  k.rod(P.gold, [-L / 2 - 0.08, EAVE, -1.25], [L / 2 + 0.08, EAVE, -1.25], 0.02);
  k.rod(P.gold, [-L / 2 - 0.08, EAVE, 1.25], [L / 2 + 0.08, EAVE, 1.25], 0.02);
  const top = new THREE.Shape();
  top.moveTo(-0.74, EAVE + 0.62);
  top.lineTo(0.74, EAVE + 0.62);
  top.lineTo(0.75, EAVE + 0.66);
  top.quadraticCurveTo(0.42, EAVE + 0.8, 0, EAVE + 0.81);
  top.quadraticCurveTo(-0.42, EAVE + 0.8, -0.75, EAVE + 0.66);
  top.closePath();
  k.box(paint, 8.2, 0.26, 1.24, 0, EAVE + 0.49, 0);
  k.profile(P.roof, top, 8.5, -4.25, 0, 0, 0.6, 8);
  for (let j = 0; j < 11; j++)
    for (const z of [-0.625, 0.625]) {
      k.box(lamp("#ffb45e", 1.9), 0.54, 0.13, 0.02, -3.65 + j * 0.73, EAVE + 0.5, z);
      k.box(P.gold, 0.58, 0.012, 0.03, -3.65 + j * 0.73, EAVE + 0.43, z);
    }
  for (const x of [-3.6, -1.2, 1.2, 3.6])
    for (const z of [-0.98, 0.98]) k.lathe(P.iron, [[0.13, 0], [0.1, 0.05], [0.12, 0.07], [0.07, 0.13], [0, 0.14]], x, EAVE + 0.2, z, 12);

  // Underframe
  k.box(P.iron, L, 0.16, 2.12, 0, 0.92, 0);
  k.box(paint, L, 0.05, 2.2, 0, 0.975, 0);
  for (const sd of [-1, 1]) {
    k.chamfer(P.black, 1.05, 0.34, 0.42, 0.04, 0.95, 0.66, sd * 0.78);
    k.chamfer(P.black, 0.8, 0.3, 0.42, 0.04, -0.95, 0.68, sd * 0.78);
    k.tube(P.iron, [[-2.05, 0.82, sd * 0.94], [-1.1, 0.42, sd * 0.94], [1.1, 0.42, sd * 0.94], [2.05, 0.82, sd * 0.94]], 0.022, 18, 5, 0.1);
    for (const [y, z] of [[0.74, 1.24], [0.44, 1.4]]) {
      k.chamfer(P.mahogany, 1.3, 0.05, 0.26, 0.012, 0, y, sd * z);
      k.box(P.brass, 1.3, 0.018, 0.012, 0, y + 0.02, sd * (z + 0.13));
    }
    for (const x of [-0.6, 0.6]) k.rod(P.iron, [x, 0.9, sd * 1.08], [x, 0.42, sd * 1.42], 0.022);
    // Bogies
    for (const bx of [-2.98, 2.98]) {
      k.box(P.iron, 2.25, 0.13, 0.08, bx, 0.55, sd * 0.84);
      k.box(P.iron, 0.5, 0.32, 0.1, bx, 0.66, sd * 0.84);
      for (const w of [-0.76, 0.76]) {
        k.chamfer(P.black, 0.26, 0.3, 0.14, 0.03, bx + w, 0.42, sd * 0.88);
        k.cylZ(P.brass, 0.055, 0.03, bx + w, 0.42, sd * 0.96, 10);
      }
      for (let j = 0; j < 4; j++) k.box(P.steel, 0.92 - j * 0.16, 0.03, 0.07, bx, 0.36 + j * 0.036, sd * 0.88);
    }
  }
  for (const bx of [-2.98, 2.98]) k.box(P.iron, 0.5, 0.2, 1.6, bx, 0.76, 0);

  // The vestibule behind the door
  const wood = surf("#6d3318", 0.45, 0, 0.42);
  const wall = surf("#d9a35c", 0.6, 0, 0.55);
  for (const s of [-1, 1]) {
    k.box(wood, 0.04, 0.72, 1.92, s * 0.64, 1.38, -0.1);
    k.box(wall, 0.04, 1.1, 1.92, s * 0.64, 2.28, -0.1);
    k.box(P.gold, 0.05, 0.025, 1.92, s * 0.635, 1.75, -0.1);
    k.chamfer(lamp("#ffc877", 6), 0.07, 0.15, 0.08, 0.015, s * 0.58, 2.28, -0.25);
    k.box(P.brass, 0.05, 0.05, 0.03, s * 0.6, 2.16, -0.25);
  }
  k.box(surf("#7c1f1b", 0.95, 0, 0.35), 0.86, 0.03, 1.9, 0, 1.04, -0.1);
  k.box(surf("#c8993f", 0.8, 0, 0.3), 1.24, 0.02, 1.9, 0, 1.035, -0.1);
  k.box(surf("#f3e2ba", 0.8, 0, 0.5), 1.3, 0.04, 1.94, 0, 2.84, -0.1);
  k.box(wood, 1.3, 1.9, 0.03, 0, 1.92, 0.9);
  k.extrude(P.gold, archFrame(0.98, 1.1, 2.36, 0.3, 0.05), 0.06, 0, 0, 0.8);
  return k;
}

/** Panes for one coach: six a side, plus the vista at the back of the doorway. */
function panes() {
  const pos: number[] = [];
  const win: number[] = [];
  const idx: number[] = [];
  const add = (shape: THREE.Shape, z: number, w: [number, number, number, number]) => {
    const g = new THREE.ShapeGeometry(shape, 12);
    const p = g.attributes.position;
    const b = pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), z);
      win.push(...w);
    }
    for (let i = 0; i < g.index!.count; i++) idx.push(b + g.index!.getX(i));
  };
  for (const z of [-(HW - 0.05), HW - 0.05])
    for (const x of WIN.xs)
      add(arch(new THREE.Shape(), WIN.w, WIN.sill, WIN.spring, WIN.rise, x), z, [x, 2.12, WIN.w / 2, 0]);
  add(arch(new THREE.Shape(), 0.98, 1.1, 2.36, 0.3, 0), 0.84, [0, 1.92, 0.6, 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("win", new THREE.Float32BufferAttribute(win, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/* ---------------------------------------------------------------- the train */

export interface Coach {
  group: THREE.Group;
  uniforms: PortalUniforms;
  leaves: [THREE.Object3D, THREE.Object3D];
  /** 0 closed, 1 wide open. `open` eases toward `want`. */
  open: number;
  want: number;
  ajar: number;
  wake: number;
  wakeTo: number;
  hit: THREE.Mesh;
}

interface Car {
  group: THREE.Group;
  offset: number;
  pivot: number;
}

const _a = makeFrame();
const _b = makeFrame();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _w = new THREE.Matrix4();
const _r = new THREE.Matrix4();
const _v = new THREE.Vector3();

export class Train {
  group = new THREE.Group();
  coaches: Coach[] = [];
  loco: Car;
  headlamp = new THREE.Object3D();
  headTarget = new THREE.Object3D();
  cone: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  s = 0;
  private cars: Car[] = [];
  private drivers: THREE.Mesh[] = [];
  private couplers: THREE.Mesh[] = [];
  private mains: THREE.Mesh[] = [];
  private heads: THREE.Mesh[] = [];
  private wheels: THREE.InstancedMesh;
  private seats: { car: Car; x: number; r: number }[] = [];
  private puff = 0;
  private wisp = 0;
  private dust = rng(5);

  constructor(letters: Lettering) {
    this.loco = this.car(OFFSET.loco, 3.1, buildLocomotive());
    const tender = this.car(OFFSET.tender, 1.6, buildTender());

    const text = (car: Car, items: Parameters<Lettering["geometry"]>[0]) => {
      const m = new THREE.Mesh(letters.geometry(items), letters.material);
      m.renderOrder = 2;
      car.group.add(m);
    };
    const both = (row: number, h: number, x: number, y: number, z: number) =>
      [
        { row, h, at: [x, y, -z], face: "near" },
        { row, h, at: [x, y, z], face: "far" },
      ] as Parameters<Lettering["geometry"]>[0];
    text(tender, both(ROW.tender, 0.44, 0, 1.72, 1.13));
    text(this.loco, [
      ...both(ROW.name, 0.125, DRIVERS[1], 1.64, 1.055),
      ...both(ROW.number, 0.42, 5.3 - 8.88, 1.57, 1.152),
      { row: ROW.number, h: 0.24, at: [5.3 - 0.525, 1.05, 0], face: "front" },
    ]);

    const glass = panes();
    const leafA = new Kit();
    doorLeaf(leafA, 1);
    const leafB = new Kit();
    doorLeaf(leafB, -1);
    const ga = leafA.build();
    const gb = leafB.build();
    const hitGeo = new THREE.BoxGeometry(L, 2.9, 2.5).translate(0, 2.3, 0);
    for (let i = 0; i < LIVERY.length; i++) {
      const car = this.car(OFFSET.coach(i), 2.98, buildCoach(i));
      const p = portalMaterial(i);
      const panesMesh = new THREE.Mesh(glass, p.mat);
      car.group.add(panesMesh);
      text(car, both(ROW.coach + i, 0.175, 0, (BELT + EAVE) / 2 - 0.004, HW + 0.004));
      const leaves = [ga, gb].map((g, j) => {
        const hinge = new THREE.Group();
        hinge.position.set((j ? 1 : -1) * (DOOR.w / 2 - 0.004), 0, -HW - 0.004);
        const m = new THREE.Mesh(g, M.train);
        m.castShadow = true;
        m.receiveShadow = true;
        hinge.add(m);
        car.group.add(hinge);
        return hinge;
      }) as unknown as [THREE.Object3D, THREE.Object3D];
      const hit = new THREE.Mesh(hitGeo);
      hit.visible = false;
      hit.userData.coach = i;
      car.group.add(hit);
      this.coaches.push({ group: car.group, uniforms: p.uniforms, leaves, open: 0, want: 0, ajar: 0, wake: 0, wakeTo: 0, hit });
    }

    // Driving wheels, with the far side set a quarter turn ahead
    const dk = new Kit();
    wheelDisc(dk, -0.66, -1, R, 15, 0);
    wheelDisc(dk, 0.66, 1, R, 15, Math.PI / 2);
    dk.cylZ(PAINT.iron, 0.08, 1.4, 0, 0, 0, 12);
    const dg = dk.build();
    for (const x of DRIVERS) {
      const m = new THREE.Mesh(dg, M.train);
      m.position.set(x, R, 0);
      m.castShadow = true;
      this.drivers.push(m);
      this.loco.group.add(m);
    }
    for (const sd of [-1, 1]) {
      const c = new Kit();
      c.chamfer(PAINT.steel, DRIVERS[0] - DRIVERS[2], 0.1, 0.05, 0.015, 0, 0, sd * 0.86);
      for (const x of DRIVERS) c.cylZ(PAINT.steel, 0.105, 0.08, x - DRIVERS[1], 0, sd * 0.86, 16);
      const cm = c.mesh(M.train);
      this.couplers.push(cm);
      this.loco.group.add(cm);
      const r = new Kit();
      r.chamfer(PAINT.steel, ROD, 0.11, 0.05, 0.015, -ROD / 2, 0, sd * 0.97);
      r.cylZ(PAINT.steel, 0.12, 0.08, -ROD, 0, sd * 0.97, 16);
      r.cylZ(PAINT.brass, 0.05, 0.1, -ROD, 0, sd * 0.98, 10);
      const rm = r.mesh(M.train);
      this.mains.push(rm);
      this.loco.group.add(rm);
      const h = new Kit();
      h.chamfer(PAINT.steel, 0.3, 0.3, 0.16, 0.03, 0, 0, sd * 0.98);
      h.cylX(PAINT.steel, 0.04, 1.0, 0.6, 0, sd * 0.98, 10);
      const hm = h.mesh(M.train);
      this.heads.push(hm);
      this.loco.group.add(hm);
    }

    const wk = new Kit();
    wheelDisc(wk, -0.66, -1, 0.42, 9, null);
    wheelDisc(wk, 0.66, 1, 0.42, 9, null);
    wk.cylZ(PAINT.iron, 0.055, 1.7, 0, 0, 0, 10);
    for (const x of [-1.35, -2.75]) this.seats.push({ car: this.loco, x: 5.3 + x, r: 0.42 });
    this.seats.push({ car: this.loco, x: 5.3 - 9.15, r: 0.48 });
    for (const x of [-1.6, 0, 1.6]) this.seats.push({ car: tender, x, r: 0.48 });
    for (const c of this.cars.slice(2))
      for (const b of [-2.98, 2.98]) for (const w of [-0.76, 0.76]) this.seats.push({ car: c, x: b + w, r: 0.42 });
    this.wheels = new THREE.InstancedMesh(wk.build(), M.train, this.seats.length);
    this.wheels.frustumCulled = false;
    this.wheels.castShadow = true;
    this.group.add(this.wheels);

    this.headlamp.position.set(5.3 - 1.1, 3.45, 0);
    this.headTarget.position.set(5.3 + 26, 0.6, 0);
    this.loco.group.add(this.headlamp, this.headTarget);
    this.cone = headBeam();
    this.cone.position.copy(this.headlamp.position);
    this.loco.group.add(this.cone);
    this.contactShadows();
  }

  private car(offset: number, pivot: number, kit: Kit): Car {
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    group.add(kit.mesh(M.train));
    this.group.add(group);
    const c = { group, offset, pivot };
    this.cars.push(c);
    return c;
  }

  private contactShadows() {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: atmosUniforms(),
      vertexShader:
        "varying vec2 vU; varying vec3 vWPos; void main(){ vU = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position, 1.0); vWPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `varying vec2 vU; varying vec3 vWPos; ${NOISE_PARS} ${ATMOS_PARS}
        void main(){
          vec2 a = 1.0 - smoothstep(vec2(0.55, 0.25), vec2(1.0), abs(vU));
          gl_FragColor = vec4(0.0, 0.0, 0.01, a.x * a.y * 0.72 * (1.0 - hazeAmount(vWPos)));
        }`,
    });
    this.cars.forEach((c, i) => {
      const len = i === 0 ? 10.8 : i === 1 ? 5.8 : 9.9;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.6).rotateX(-Math.PI / 2), mat);
      m.position.y = -0.1;
      m.renderOrder = 1;
      c.group.add(m);
    });
  }

  chimney(out: THREE.Vector3) {
    return out.set(5.3 - 1.95, 4.05, 0).applyMatrix4(this.loco.group.matrix);
  }

  /** Where the camera, the light and the traveller meet: just outside coach i's door. */
  doorway(i: number, out: THREE.Vector3, z = -HW - 0.1, y = 1.95) {
    return out.set(0, y, z).applyMatrix4(this.coaches[i].group.matrix);
  }

  update(s: number, dt: number, camera: THREE.Camera, steam: Steam, lit: number, restless: boolean) {
    const ds = s - this.s;
    this.s = s;
    for (const c of this.cars) {
      frameAt(s - c.offset + c.pivot, _a);
      frameAt(s - c.offset - c.pivot, _b);
      _x.subVectors(_a.pos, _b.pos).normalize();
      _z.set(-_x.z, 0, _x.x).normalize();
      _y.crossVectors(_z, _x).normalize();
      _v.addVectors(_a.pos, _b.pos).multiplyScalar(0.5);
      c.group.matrix.makeBasis(_x, _y, _z).setPosition(_v);
      c.group.matrixWorldNeedsUpdate = true;
    }

    const th = s / R;
    this.drivers.forEach((d) => (d.rotation.z = -th));
    for (let j = 0; j < 2; j++) {
      const a = -th + (j ? Math.PI / 2 : 0);
      const px = Math.cos(a) * CRANK;
      const py = Math.sin(a) * CRANK;
      this.couplers[j].position.set(DRIVERS[1] + px, R + py, 0);
      const drop = R + py - 0.95;
      const xc = DRIVERS[1] + px + Math.sqrt(ROD * ROD - drop * drop);
      this.heads[j].position.set(xc, 0.95, 0);
      this.mains[j].position.set(xc, 0.95, 0);
      this.mains[j].rotation.z = -Math.asin(drop / ROD);
    }
    this.seats.forEach((w, i) => {
      _w.makeTranslation(w.x, w.r, 0);
      _r.makeRotationZ(-s / w.r);
      _m.multiplyMatrices(w.car.group.matrix, _w).multiply(_r);
      _m.scale(_v.setScalar(w.r / 0.42));
      this.wheels.setMatrixAt(i, _m);
    });
    this.wheels.instanceMatrix.needsUpdate = true;

    this.coaches.forEach((c, i) => {
      c.open = damp(c.open, Math.max(c.want, c.ajar), 3.2, dt);
      c.wake = damp(c.wake, c.wakeTo, 2.4, dt);
      const ang = c.open * 1.92;
      c.leaves[0].rotation.y = ang;
      c.leaves[1].rotation.y = -ang;
      _m.copy(c.group.matrix).invert();
      c.uniforms.uCamL.value.copy(camera.position).applyMatrix4(_m);
      c.uniforms.uReveal.value = c.wake;
      c.uniforms.uDoorway.value = Math.min(1, c.open * 1.5);
      const flick = 1 + Math.sin(U.uTime.value * 7.1 + i * 2.3) * 0.012;
      c.uniforms.uLit.value = (lit * 0.85 + c.wake * 0.35) * flick;
      _v.set(0, 2.1, 0).applyMatrix4(c.group.matrix);
      U.uCar.value[i].set(_v.x, _v.y, _v.z, (0.55 + c.wake * 0.45) * lit);
      U.uCarDir.value[i].setFromMatrixColumn(c.group.matrix, 0);
    });
    _v.set(5.3 - 8.8, 1.9, 0).applyMatrix4(this.loco.group.matrix);
    U.uCar.value[6].set(_v.x, _v.y, _v.z, 0.32 * lit);
    U.uCarDir.value[6].setFromMatrixColumn(this.loco.group.matrix, 0).multiplyScalar(0.15);

    this.breathe(steam, ds, dt, restless);
  }

  /** Four beats to each turn of the wheels when moving, slow sighs at rest. */
  private breathe(steam: Steam, ds: number, dt: number, restless: boolean) {
    if (dt <= 0) return;
    const v = Math.min(Math.abs(ds) / dt, 60);
    const fx = this.loco.group.matrix.elements;
    const go = Math.sign(ds) || 1;
    this.puff += Math.min(Math.abs(ds), 14) / ((Math.PI * 2 * R) / 4);
    const vx = fx[0] * v * 0.12 * go;
    const vz = fx[2] * v * 0.12 * go;
    let n = 0;
    while (this.puff >= 1 && n < 5) {
      this.puff -= 1;
      n++;
      this.chimney(_v);
      _v.x -= fx[0] * ds * (n / 5);
      for (let j = 0; j < 2; j++)
        steam.emit(
          _v, vx + (this.dust() - 0.5) * 0.7, 4.4 + this.dust() * 1.8, vz + (this.dust() - 0.5) * 0.7,
          0.26 + this.dust() * 0.12, 2.2 + this.dust() * 1.5, 2.6 + this.dust() * 1.6, 0.6, 0.05,
        );
    }
    if (this.puff > 1) this.puff = 0;
    this.wisp += dt * (restless ? 9 : 4.6);
    while (this.wisp > 1) {
      this.wisp -= 1;
      this.chimney(_v);
      steam.emit(
        _v, (this.dust() - 0.5) * 0.35, 1.5 + this.dust() * 0.7, (this.dust() - 0.5) * 0.35,
        0.2, 1.5 + this.dust() * 1.0, 3.6 + this.dust() * 1.6, 0.4, 0.03,
      );
      if (this.dust() > 0.42) {
        const sd = this.dust() > 0.5 ? 1 : -1;
        _v.set(5.3 - 1.75 - this.dust() * 0.9, 0.55, sd * 1.12).applyMatrix4(this.loco.group.matrix);
        steam.emit(_v, vx + fx[8] * sd * 0.9, 0.15, vz + fx[10] * sd * 1.3, 0.16, 1.25, 2.4 + this.dust(), 0.3, 0.02);
      }
    }
  }

  /** A great release of steam from the cylinders and the whistle. */
  whistle(steam: Steam) {
    for (let i = 0; i < 26; i++) {
      const sd = i % 2 ? 1 : -1;
      _v.set(5.3 - 1.6 - Math.random() * 1.2, 0.6, sd * 1.15).applyMatrix4(this.loco.group.matrix);
      const e = this.loco.group.matrix.elements;
      steam.emit(_v, e[8] * sd * 2.4 + Math.random(), 0.3 + Math.random() * 0.6, e[10] * sd * 2.4, 0.2, 2.6 + Math.random(), 2.4 + Math.random() * 1.4, 0.5, 0.05);
    }
    for (let i = 0; i < 12; i++) {
      _v.set(5.3 - 7.6, 3.6, 0.24).applyMatrix4(this.loco.group.matrix);
      steam.emit(_v, (Math.random() - 0.5) * 0.4, 5 + Math.random() * 3, 0.4, 0.1, 1.5, 1.2 + Math.random(), 0.65);
    }
  }
}

/** The headlamp's beam, as light caught in mist. */
function headBeam() {
  const g = new THREE.CylinderGeometry(2.7, 0.19, 24, 40, 1, true);
  g.translate(0, 12, 0).rotateZ(-Math.PI / 2 - 0.075);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uNoise: U.uNoise, uPower: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vN, vV, vW;
      varying float vT;
      void main(){
        vT = uv.y;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPower;
      uniform sampler2D uNoise;
      varying vec3 vN, vV, vW;
      varying float vT;
      void main(){
        float f = pow(abs(dot(normalize(vN), normalize(vV))), 3.4) * smoothstep(1.5, 9.0, length(cameraPosition - vW));
        float n = texture2D(uNoise, vec2(vW.x * 0.03 - uTime * 0.02, vW.y * 0.06 + vW.z * 0.03)).r;
        float a = f * pow(1.0 - vT, 2.4) * (0.45 + 1.0 * n);
        gl_FragColor = vec4(vec3(1.0, 0.76, 0.42) * a * 0.3 * uPower, 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.renderOrder = 15;
  return m;
}
