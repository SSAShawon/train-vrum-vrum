import * as THREE from "three";
import { Kit, surf } from "../kit";
import { M, surface } from "../materials";
import { noise2 } from "../math";
import { Glows, S, land, type World } from "../scenery";
import { frameAtX, makeFrame, sweep, trackY, trackZ } from "../track";

export const BORE = { x0: 352, x1: 394, r: 6.6 };

/** The great tunnel. The mountain closes over the train and one world becomes another. */
export function tunnel(): World {
  const group = new THREE.Group();
  const gl = new Glows();
  const k = new Kit();
  const f = makeFrame();
  const { x0, x1, r } = BORE;

  const arc: [number, number][] = [[r, -0.6], [r, 0.4]];
  for (let i = 1; i < 16; i++) {
    const a = (i / 16) * Math.PI;
    arc.push([Math.cos(a) * r, 0.4 + Math.sin(a) * r]);
  }
  arc.push([-r, 0.4], [-r, -0.6]);
  const c1 = new THREE.Color("#8d8076");
  const lining = new THREE.Mesh(
    sweep(arc, x0, x1, 1.4, (x, i, c) => {
      const h = Math.abs(Math.sin(Math.floor(x / 1.4) * 12.98 + i * 78.2) * 43758.5) % 1;
      c.copy(c1).multiplyScalar(0.55 + h * 0.5);
    }),
    surface({ ground: { scale: 0.25, tint: 0.7, bump: 1.4 }, trainLight: 5, params: { roughness: 0.95, side: THREE.DoubleSide } }),
  );
  group.add(lining);
  const floor = new THREE.Mesh(
    sweep([[-r, -0.58], [-r / 2, -0.5], [r / 2, -0.5], [r, -0.58]], x0 - 1, x1 + 1, 1, (x, i, c) => c.set("#5e5248").multiplyScalar(0.8 + noise2(x * 1.7, i * 3) * 0.35)),
    surface({ ground: { scale: 0.4, tint: 0.9, bump: 1.6 }, trainLight: 4, params: { roughness: 1 } }),
  );
  group.add(floor);

  const block = surf("#a89c90", 0.95, 0, 0, (x, y, z, _n, c) => {
    const row = Math.floor(y / 0.8);
    const h = Math.abs(Math.sin(row * 127.1 + Math.floor(z / 1.5 + (row % 2) * 0.5) * 311.7 + Math.round(x) * 7) * 43758.5) % 1;
    c.multiplyScalar(0.72 + h * 0.4);
  });
  const trim = surf("#d2c4ae", 0.9);
  for (const [x, out] of [[x0, -1], [x1, 1]]) {
    frameAtX(x, f);
    const ang = Math.atan2(-f.fwd.z, f.fwd.x);
    k.at(f.pos.x, f.pos.y, f.pos.z, ang, 1, () => {
      const face = new THREE.Shape();
      face.moveTo(-14, -3);
      face.lineTo(-r, -3);
      face.lineTo(-r, 0.4);
      face.absarc(0, 0.4, r, Math.PI, 0, true);
      face.lineTo(r, -3);
      face.lineTo(14, -3);
      face.lineTo(14, 10.6);
      face.lineTo(-14, 10.6);
      face.closePath();
      k.profile(block, face, 1.6, out < 0 ? -1.6 : 0, 0, 0, 0.4, 22);
      const ring = new THREE.Shape();
      ring.absarc(0, 0.4, r + 0.95, 0, Math.PI, false);
      ring.absarc(0, 0.4, r, Math.PI, 0, true);
      ring.closePath();
      k.profile(trim, ring, 0.5, out < 0 ? -2.0 : 1.5, 0, 0, 0.4, 26);
      const ox = out * 1.9;
      k.box(trim, 0.9, 1.7, 1.2, ox, r + 1.0, 0);
      k.box(trim, 1.3, 0.55, 29, ox * 0.75, 10.8, 0);
      k.box(block, 1.0, 1.1, 28, ox * 0.6, 11.6, 0);
      for (const e of [-1, 1]) {
        k.box(trim, 1.8, 13.2, 2.0, ox * 0.85, 3.6, e * 9.4);
        k.box(trim, 2.2, 0.6, 2.5, ox * 0.85, 10.4, e * 9.4);
        k.cyl(S.iron, 0.05, 0.05, 1.0, ox + out * 0.5, 5.1, e * 8.0, 6, 0, 0, Math.PI / 2);
        k.cyl(S.lampGlass, 0.2, 0.14, 0.5, ox + out * 1.0, 4.9, e * 8.0, 8);
        k.cyl(S.iron, 0.04, 0.26, 0.2, ox + out * 1.0, 5.25, e * 8.0, 8);
        const p = new THREE.Vector3(ox + out * 1.0, 4.9, e * 8.0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang).add(f.pos);
        gl.add(p.x, p.y, p.z, 4, "#ffae55", 0.7, 0.12);
      }
    });
  }
  for (let x = x0 + 4; x < x1 - 2; x += 6.4) {
    frameAtX(x, f);
    for (const e of [-1, 1]) {
      const z = f.pos.z + e * (r - 0.55);
      k.box(S.iron, 0.1, 0.1, 0.5, x, f.pos.y + 3.2, z + e * 0.2);
      k.cyl(S.lampGlass, 0.13, 0.1, 0.34, x, f.pos.y + 3.0, z, 8);
      k.cyl(S.iron, 0.03, 0.17, 0.12, x, f.pos.y + 3.24, z, 8);
      gl.add(x, f.pos.y + 3.0, z, 3, "#ffa347", 0.6, 0.18);
    }
  }
  group.add(k.mesh(M.kit), gl.mesh());

  // The mountain over the bore
  const rock = new THREE.Color("#4a5468");
  const snow = new THREE.Color("#e9effb");
  const moss = new THREE.Color("#1f3d30");
  group.add(
    land({
      x0: x0 - 0.2, x1: x1 + 0.2, z0: trackZ(372) - 16, z1: trackZ(372) + 16, nx: 22, nz: 18, flat: true,
      height: (x, z) => trackY(x) + 11.6 + Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * 12 + noise2(x * 0.14, z * 0.14) * 3,
      material: surface({ params: { roughness: 1 } }),
      color: (x, _z, _y, up, c) => c.copy(rock).lerp(x < 374 ? snow : moss, up > 0.7 ? 0.9 : 0.3),
    }),
  );
  return { group, span: [286, 446], ground: () => -99 };
}
