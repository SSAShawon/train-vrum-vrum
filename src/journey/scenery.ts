import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ATMOS_PARS, NOISE_PARS, U, atmosUniforms } from "./glsl";
import { Kit, paint, rectShape, surf, type Surf } from "./kit";
import { clamp, fbm, lerp, noise2, noise3, rng, smooth } from "./math";
import { M, surface } from "./materials";
import { STOP_X, frameAtX, makeFrame, sweep, trackY, trackZ } from "./track";
import { NO_MIRROR } from "./water";

export interface World {
  group: THREE.Group;
  /** Drawn while the traveller's place on the line is inside this span. */
  span: [number, number];
  ground: (x: number, z: number) => number;
  update?: (t: number, dt: number, x: number) => void;
  /** Height of still water that should reflect the scene. */
  mirror?: number;
  /** Chimneys and fires that send up a thread of smoke. */
  smoke?: THREE.Vector3[];
  /** Where the visitor stands after stepping through the coach, and what is worth finding. */
  view?: { eye: [number, number, number]; look: [number, number, number]; fov?: number; spots: [number, number, number][] };
}

export const col = (h: string) => new THREE.Color(h);

/* ------------------------------------------------------------------ ground */

/** Ease natural ground into the level shelf the track needs. */
export const bed = (x: number, d: number, natural: number, flat = 2.9, ease = 6, drop = 0.52) =>
  lerp(trackY(x) - drop, natural, smooth(flat, flat + ease, Math.abs(d)));

/** Keep the visitor's side of the line low enough for the camera to travel along it. */
export const lookout = (x: number, d: number, h: number) =>
  d < 0 ? Math.min(h, trackY(x) + 0.3 + smooth(26, 80, -d) * 9) : h;

export function terrain(o: {
  x0: number;
  x1: number;
  near: number;
  far: number;
  nx: number;
  nz: number;
  power?: number;
  height: (x: number, z: number, d: number) => number;
  color: (x: number, z: number, d: number, y: number, up: number, c: THREE.Color) => void;
  material: THREE.Material;
  flat?: boolean;
  cast?: boolean;
}) {
  const p = o.power ?? 1.7;
  const nNear = Math.round((o.nz * Math.pow(o.near, 0.6)) / (Math.pow(o.near, 0.6) + Math.pow(o.far, 0.6)));
  const rows: number[] = [];
  for (let j = 0; j <= o.nz; j++) {
    const t = j <= nNear ? -(1 - j / nNear) : (j - nNear) / (o.nz - nNear);
    rows.push(t < 0 ? -Math.pow(-t, p) * o.near : Math.pow(t, p) * o.far);
  }
  const pos = new Float32Array((o.nx + 1) * (o.nz + 1) * 3);
  const ds = new Float32Array((o.nx + 1) * (o.nz + 1));
  let k = 0;
  for (let i = 0; i <= o.nx; i++) {
    const x = o.x0 + ((o.x1 - o.x0) * i) / o.nx;
    const cz = trackZ(x);
    for (let j = 0; j <= o.nz; j++) {
      const d = rows[j];
      pos[k * 3] = x;
      pos[k * 3 + 1] = o.height(x, cz + d, d);
      pos[k * 3 + 2] = cz + d;
      ds[k++] = d;
    }
  }
  const idx: number[] = [];
  const w = o.nz + 1;
  for (let i = 0; i < o.nx; i++)
    for (let j = 0; j < o.nz; j++) {
      const a = i * w + j;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  let g: THREE.BufferGeometry = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const N = g.attributes.normal;
  const cs = new Float32Array(pos.length);
  const c = new THREE.Color();
  for (let i = 0; i < ds.length; i++) {
    c.setRGB(1, 1, 1);
    o.color(pos[i * 3], pos[i * 3 + 2], ds[i], pos[i * 3 + 1], N.getY(i), c);
    cs[i * 3] = c.r;
    cs[i * 3 + 1] = c.g;
    cs[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(cs, 3));
  if (o.flat) {
    g = g.toNonIndexed();
    g.computeVertexNormals();
  }
  const m = new THREE.Mesh(g, o.material);
  m.receiveShadow = true;
  m.castShadow = o.cast ?? false;
  return m;
}

/** Open country away from the line: far shores, hills, mountain ranges. */
export function land(o: {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  nx: number;
  nz: number;
  height: (x: number, z: number) => number;
  color: (x: number, z: number, y: number, up: number, c: THREE.Color) => void;
  material: THREE.Material;
  flat?: boolean;
  cast?: boolean;
}) {
  let g: THREE.BufferGeometry = new THREE.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0, o.nx, o.nz).rotateX(-Math.PI / 2);
  g.translate((o.x0 + o.x1) / 2, 0, (o.z0 + o.z1) / 2);
  g.deleteAttribute("uv");
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, o.height(P.getX(i), P.getZ(i)));
  g.computeVertexNormals();
  if (o.flat) {
    g = g.toNonIndexed();
    g.computeVertexNormals();
  }
  const Q = g.attributes.position;
  const N = g.attributes.normal;
  const cs = new Float32Array(Q.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < Q.count; i++) {
    c.setRGB(1, 1, 1);
    o.color(Q.getX(i), Q.getZ(i), Q.getY(i), N.getY(i), c);
    cs[i * 3] = c.r;
    cs[i * 3 + 1] = c.g;
    cs[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(cs, 3));
  const m = new THREE.Mesh(g, o.material);
  m.receiveShadow = true;
  m.castShadow = o.cast ?? false;
  return m;
}

/* --------------------------------------------------------------- instancing */

export interface Item {
  x: number;
  y: number;
  z: number;
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  ry?: number;
  rx?: number;
  rz?: number;
  c?: THREE.Color;
}

export function instances(g: THREE.BufferGeometry, mat: THREE.Material, items: Item[], cast = true, receive = true) {
  const m = new THREE.InstancedMesh(g, mat, Math.max(1, items.length));
  m.count = items.length;
  const o = new THREE.Object3D();
  o.rotation.order = "YXZ";
  items.forEach((it, i) => {
    const s = it.s ?? 1;
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
    o.scale.set(it.sx ?? s, it.sy ?? s, it.sz ?? s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (it.c) m.setColorAt(i, it.c);
  });
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (items.length) m.computeBoundingSphere();
  return m;
}

/* ------------------------------------------------------------------- plants */

/** One fir, a unit tall. Star-shaped tiers with drooping tips. */
export function fir(seed: number, snow: number, tiers = 6, seg = 9, dark = "#12302b", light = "#2f5a45") {
  const r = rng(seed);
  const pos: number[] = [];
  const cs: number[] = [];
  const D = col(dark);
  const G = col(light);
  const S = col("#f4f6ff");
  const tmp = new THREE.Color();
  const tri = (a: number[], b: number[], c: number[], ca: THREE.Color, cb: THREE.Color, cc: THREE.Color) => {
    pos.push(...a, ...b, ...c);
    for (const q of [ca, cb, cc]) cs.push(q.r, q.g, q.b);
  };
  const bark = col("#3a281f");
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2;
    const a1 = ((i + 1) / 6) * Math.PI * 2;
    const p = (a: number, y: number, q: number) => [Math.cos(a) * q, y, Math.sin(a) * q];
    tri(p(a0, 0, 0.032), p(a0, 0.3, 0.022), p(a1, 0, 0.032), bark, bark, bark);
    tri(p(a1, 0, 0.032), p(a0, 0.3, 0.022), p(a1, 0.3, 0.022), bark, bark, bark);
  }
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y0 = 0.13 + Math.pow(t, 0.92) * 0.66;
    const rad = lerp(0.27, 0.055, Math.pow(t, 0.85)) * (0.94 + r() * 0.12);
    const h = lerp(0.27, 0.21, t);
    const off = r() * 6;
    const n = seg * 2;
    const ring = Array.from({ length: n }, (_, k) => {
      const a = off + (k / n) * Math.PI * 2;
      const tip = k % 2 === 0;
      const q = rad * (tip ? 1 + (r() - 0.5) * 0.2 : 0.66);
      return [Math.cos(a) * q, y0 - (tip ? 0.035 : 0) + (r() - 0.5) * 0.012, Math.sin(a) * q];
    });
    const apex = [0, y0 + h, 0];
    const mid = [0, y0 + 0.05, 0];
    const base = tmp.copy(D).lerp(G, 0.25 + t * 0.55).clone();
    const tipC = base.clone().lerp(S, snow * (0.35 + r() * 0.2));
    const inC = base.clone().multiplyScalar(0.72).lerp(S, snow * 0.42);
    const topC = base.clone().lerp(S, snow * 0.95);
    const under = D.clone().multiplyScalar(0.42);
    for (let k = 0; k < n; k++) {
      const a = ring[k];
      const b = ring[(k + 1) % n];
      const ca = k % 2 === 0 ? tipC : inC;
      const cb = k % 2 === 0 ? inC : tipC;
      tri(a, apex, b, ca, topC, cb);
      tri(b, mid, a, under, under, under);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cs, 3));
  g.computeVertexNormals();
  return g;
}

/** A weathered boulder. `cap` paints whatever settles on top: snow, moss, sand. */
export function boulder(seed: number, base: string, cap: string, capAt = 0.45, detail = 3, squash = 0.72) {
  let ico: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail + 2);
  ico.deleteAttribute("uv");
  ico.deleteAttribute("normal");
  ico = mergeVertices(ico, 1e-4);
  const p = ico.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise3(v.x * 1.1 + seed, v.y * 1.1, v.z * 1.1) * 0.42 + noise3(v.x * 2.9, v.y * 2.9 + seed, v.z * 2.9) * 0.16;
    // Shelves and planes, so faces break like stone rather than dough.
    const q = (n + 0.5) * 5;
    const ledge = Math.floor(q) + smooth(0.62, 0.98, q - Math.floor(q));
    v.multiplyScalar(0.88 + lerp(n, ledge / 5 - 0.5, 0.7));
    p.setXYZ(i, v.x, Math.max(v.y * squash, -0.4), v.z);
  }
  ico.computeVertexNormals();
  const B = col(base);
  const C = col(cap);
  return paint(ico, (x, y, z, ny, c) => {
    c.copy(B).multiplyScalar(0.72 + 0.4 * clamp(y + 0.5) + noise3(x * 5, y * 5, z * 5) * 0.2);
    c.lerp(C, smooth(capAt, capAt + 0.25, ny + noise3(x * 4, y * 4, z * 4) * 0.3));
  });
}

/** Rounded foliage: bushes, olives, distant canopies. */
export function tuft(seed: number, dark: string, light: string, lobes = 5, detail = 2) {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < lobes; i++) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const a = (i / lobes) * Math.PI * 2 + r();
    const q = i === 0 ? 0 : 0.5;
    const s = i === 0 ? 0.72 : 0.42 + r() * 0.2;
    const p = g.attributes.position;
    const ox = Math.cos(a) * q;
    const oz = Math.sin(a) * q;
    const oy = i === 0 ? 0.55 : 0.32 + r() * 0.3;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k);
      const y = p.getY(k);
      const z = p.getZ(k);
      const f = s * (1 + noise3(x * 2.6 + seed + i, y * 2.6, z * 2.6) * 0.42);
      p.setXYZ(k, x * f + ox, Math.max(y * f * 0.92 + oy, 0), z * f + oz);
    }
    parts.push(g);
  }
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const arr = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    arr.set(g.attributes.position.array, o);
    o += g.attributes.position.array.length;
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  g = mergeVertices(g, 1e-3);
  g.computeVertexNormals();
  const D = col(dark);
  const L = col(light);
  return paint(g, (x, y, z, ny, c) =>
    c.copy(D).lerp(L, clamp(y * 0.62 + ny * 0.3 + noise3(x * 6, y * 6, z * 6) * 0.35)),
  );
}

/* ------------------------------------------------------------ track and stone */

const railMat = surface({ params: { metalness: 0.9, roughness: 0.34 } });
const ballastMat = surface({ ground: { scale: 0.42, tint: 1.1, bump: 1.6 }, params: { roughness: 1 } });
const SLEEPER = paint(new THREE.BoxGeometry(0.27, 0.14, 2.35), (_x, y, _z, _n, c) =>
  c.setRGB(1, 1, 1).multiplyScalar(y > 0 ? 1 : 0.5),
);

export function trackBed(x0: number, x1: number, o: { ballast?: string; sleeper?: string; bare?: boolean } = {}) {
  const g = new THREE.Group();
  const steel = col("#aab0bb");
  const rust = col("#5d4336");
  const stones = col(o.ballast ?? "#6f6a66");
  const wood = col(o.sleeper ?? "#4b382c");
  const chunk = 60;
  for (let a = x0; a < x1; a += chunk) {
    const b = Math.min(a + chunk, x1);
    for (const off of [-0.65, 0.65]) {
      const rail = new THREE.Mesh(
        sweep([[-0.045, -0.17], [-0.045, 0], [0.045, 0], [0.045, -0.17]], a, b, 1.5, (_x, k, c) =>
          c.copy(k === 1 || k === 2 ? steel : rust), { offset: off }),
        railMat,
      );
      rail.receiveShadow = true;
      g.add(rail);
    }
    if (!o.bare) {
      const bal = new THREE.Mesh(
        sweep(
          [[-2.7, -0.72], [-1.62, -0.24], [-0.4, -0.2], [0.4, -0.2], [1.62, -0.24], [2.7, -0.72]],
          a, b, 0.8,
          (x, k, c) => c.copy(stones).multiplyScalar(0.8 + noise2(x * 1.9, k * 3.1) * 0.3),
          { wobble: (x, k) => (k === 0 || k === 5 ? 0 : noise2(x * 1.3, k * 7) * 0.05) },
        ),
        ballastMat,
      );
      bal.receiveShadow = true;
      g.add(bal);
    }
    const items: Item[] = [];
    const f = makeFrame();
    for (let x = a; x < b; x += 0.66) {
      frameAtX(x, f);
      items.push({
        x, y: f.pos.y - 0.235, z: f.pos.z,
        ry: Math.atan2(-f.fwd.z, f.fwd.x),
        c: wood.clone().multiplyScalar(0.8 + noise2(x * 7.7, 1) * 0.35),
      });
    }
    g.add(instances(SLEEPER, M.plain, items, false, true));
  }
  return g;
}

/** Dress a swept profile as a kit surface, so it can shine or glow. */
export function asKit(g: THREE.BufferGeometry, o: Surf, cast = false) {
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([o.m, o.r, o.e], i * 3);
  g.setAttribute("surf", new THREE.BufferAttribute(a, 3));
  const m = new THREE.Mesh(g, M.kit);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

/** Arched stone viaduct following the curve of the line. */
export function viaduct(
  x0: number,
  x1: number,
  o: { bay: number; ground: (x: number, z: number) => number; stone: Surf; trim: Surf; width?: number; parapet?: boolean },
) {
  const k = new Kit();
  const W = o.width ?? 3.9;
  const n = Math.max(1, Math.round((x1 - x0) / o.bay));
  const f = makeFrame();
  const stone: Surf = {
    ...o.stone,
    fn: (x, y, z, _n, c) => {
      const row = Math.floor(y / 0.62);
      const brick = Math.floor((x + z * 0.7) / 1.25 + (row % 2) * 0.5);
      const h = Math.abs(Math.sin(row * 127.1 + brick * 311.7) * 43758.5453) % 1;
      c.multiplyScalar(0.8 + h * 0.34);
    },
  };
  for (let i = 0; i < n; i++) {
    const xa = lerp(x0, x1, i / n);
    const xb = lerp(x0, x1, (i + 1) / n);
    const xm = (xa + xb) / 2;
    const span = xb - xa;
    frameAtX(xm, f);
    const ang = Math.atan2(-f.fwd.z, f.fwd.x);
    const top = -0.55;
    const pier = 1.25;
    const r = (span - pier) / 2;
    const low = Math.min(o.ground(xa, trackZ(xa)), o.ground(xb, trackZ(xb)), o.ground(xm, trackZ(xm))) - 2;
    const depth = low - f.pos.y;
    const spring = top - 0.75 - r;
    const s = new THREE.Shape();
    const h = span / 2 + 0.02;
    s.moveTo(-h, top);
    s.lineTo(-h, depth);
    s.lineTo(-r, depth);
    s.lineTo(-r, spring);
    s.absarc(0, spring, r, Math.PI, 0, true);
    s.lineTo(r, depth);
    s.lineTo(h, depth);
    s.lineTo(h, top);
    s.closePath();
    const slope = Math.atan2(f.fwd.y, Math.hypot(f.fwd.x, f.fwd.z));
    k.at(xm, f.pos.y, f.pos.z, ang, 1, () => {
      k.extrude(stone, s, W, 0, 0, -W / 2, { crease: 0.4, curve: 14 });
      const ring = new THREE.Shape();
      ring.absarc(0, spring, r + 0.36, 0, Math.PI, false);
      ring.absarc(0, spring, r, Math.PI, 0, true);
      ring.closePath();
      k.extrude(o.trim, ring, W + 0.18, 0, 0, -W / 2 - 0.09, { crease: 0.4, curve: 14 });
      for (const e of [-1, 1]) k.box(o.trim, 0.16, 0.24, W + 0.26, e * (r + 0.08), spring, 0);
      k.box(o.trim, pier + 0.5, 0.34, W + 0.5, -span / 2, spring - 0.1, 0);
      k.box(stone, pier + 0.9, Math.max(1, (spring - depth) * 0.42), W + 1.0, -span / 2, depth + (spring - depth) * 0.2, 0);
    });
    k.at(xm, f.pos.y, f.pos.z, ang, 1, () => {
      k.box(o.trim, span + 0.1, 0.26, W + 0.7, 0, top + 0.04, 0, 0, 0, slope);
      if (o.parapet !== false)
        for (const e of [-1, 1]) {
          k.box(stone, span + 0.1, 0.5, 0.26, 0, top + 0.4, e * (W / 2 + 0.14), 0, 0, slope);
          k.box(o.trim, span + 0.1, 0.09, 0.4, 0, top + 0.68, e * (W / 2 + 0.14), 0, 0, slope);
        }
    });
  }
  return k.mesh(M.kit);
}

/* ------------------------------------------------------- light, mist, motes */

const quadGeo = (n: number) => {
  const g = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(2, 2);
  g.index = q.index;
  g.setAttribute("position", q.attributes.position);
  g.instanceCount = n;
  return g;
};

/** Soft halos around lamps, windows and lanterns. */
export class Glows {
  private p: number[] = [];
  private c: number[] = [];
  add(x: number, y: number, z: number, size: number, color: string, power = 1, flicker = 0.1) {
    this.p.push(x, y, z, size);
    const k = col(color).multiplyScalar(power);
    this.c.push(k.r, k.g, k.b, flicker);
    return this;
  }
  get count() {
    return this.p.length / 4;
  }
  mesh() {
    const g = quadGeo(this.count);
    g.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array(this.p), 4));
    g.setAttribute("aC", new THREE.InstancedBufferAttribute(new Float32Array(this.c), 4));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...atmosUniforms(), uLamp: U.uLamp },
        vertexShader: /* glsl */ `
          attribute vec4 aP, aC;
          varying vec2 vQ;
          varying vec3 vC, vWPos;
          uniform float uTime;
          void main(){
            vQ = position.xy;
            float ph = aP.x * 1.7 + aP.z * 2.3;
            vC = aC.rgb * (1.0 - aC.a * (0.5 + 0.5 * sin(uTime * 3.1 + ph) * sin(uTime * 1.3 + ph * 0.7)));
            vWPos = aP.xyz;
            vec4 mv = viewMatrix * vec4(aP.xyz, 1.0);
            // Pull the halo toward the eye so the lamp itself never clips it.
            mv.xyz += normalize(-mv.xyz) * min(aP.w * 0.35, 0.8);
            mv.xy += position.xy * aP.w;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vQ;
          varying vec3 vC, vWPos;
          uniform float uLamp;
          ${NOISE_PARS}
          ${ATMOS_PARS}
          void main(){
            float r = length(vQ);
            float a = pow(max(1.0 - r, 0.0), 2.6) * 0.55 + exp(-r * r * 60.0) * 0.8;
            gl_FragColor = vec4(vC * a * uLamp * (1.0 - hazeAmount(vWPos) * 0.8), 1.0);
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 12;
    return m;
  }
}

/** Banks of mist lying in hollows and over water. */
export function mist(
  items: { x: number; y: number; z: number; w: number; h: number; a: number }[],
  o: { tint?: string; drift?: number } = {},
) {
  const g = quadGeo(items.length);
  g.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => [i.x, i.y, i.z, i.a])), 4));
  g.setAttribute("aS", new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => [i.w, i.h])), 2));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...atmosUniforms(), uTint: { value: col(o.tint ?? "#ffffff") }, uDrift: { value: o.drift ?? 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 aP;
        attribute vec2 aS;
        varying vec2 vQ;
        varying vec3 vWPos;
        varying float vA;
        uniform float uTime, uDrift;
        void main(){
          vQ = position.xy;
          vec3 c = aP.xyz;
          c.x += sin(uTime * 0.05 * uDrift + aP.z) * 4.0;
          vec3 to = cameraPosition - c;
          vec3 side = normalize(vec3(to.z, 0.0, -to.x));
          vWPos = c + side * position.x * aS.x + vec3(0.0, position.y * aS.y, 0.0);
          vA = aP.w * smoothstep(5.0, 26.0, length(to));
          gl_Position = projectionMatrix * viewMatrix * vec4(vWPos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ;
        varying vec3 vWPos;
        varying float vA;
        uniform vec3 uTint;
        uniform float uDrift;
        ${NOISE_PARS}
        ${ATMOS_PARS}
        void main(){
          float n = texture2D(uNoise, vQ * vec2(0.24, 0.13) + vWPos.xz * 0.004 + vec2(uTime * 0.0045 * uDrift, 0.0)).r;
          float n2 = texture2D(uNoise, vQ * vec2(0.6, 0.3) + vWPos.zx * 0.006 - vec2(uTime * 0.007 * uDrift, 0.0)).g;
          float a = smoothstep(0.32, 0.78, n * 0.62 + n2 * 0.4);
          a *= smoothstep(1.0, 0.25, abs(vQ.x)) * smoothstep(1.0, 0.1, abs(vQ.y));
          gl_FragColor = vec4(hazeColor(vWPos) * uTint, a * vA);
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 10;
  m.layers.set(NO_MIRROR);
  return m;
}

/** Small drifting things that fill the air around the traveller: snow, fireflies, dust. */
export function motes(o: {
  count: number;
  box: [number, number, number];
  velocity: [number, number, number];
  sway: number;
  size: [number, number];
  color: string;
  color2?: string;
  power: number;
  blink?: number;
  streak?: number;
  soft?: number;
  additive?: boolean;
}) {
  const g = quadGeo(o.count);
  const r = rng(91);
  g.setAttribute("aR", new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: o.count * 4 }, () => r())), 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      uTime: U.uTime,
      uBox: { value: new THREE.Vector3(...o.box) },
      uVel: { value: new THREE.Vector3(...o.velocity) },
      uK: { value: new THREE.Vector4(o.sway, o.size[0], o.size[1], o.blink ?? 0) },
      uC1: { value: col(o.color).multiplyScalar(o.power) },
      uC2: { value: col(o.color2 ?? o.color).multiplyScalar(o.power) },
      uStreak: { value: o.streak ?? 1 },
      uSoft: { value: o.soft ?? 0.5 },
      uAmount: { value: 1 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aR;
      uniform vec3 uBox, uVel;
      uniform vec4 uK;
      uniform float uTime, uStreak, uAmount;
      varying vec2 vQ;
      varying float vA, vM;
      void main(){
        vQ = position.xy;
        vM = aR.w;
        vec3 p = aR.xyz * uBox + uVel * uTime * (0.7 + aR.w * 0.6);
        p += vec3(sin(uTime * 0.7 + aR.x * 40.0), sin(uTime * 0.9 + aR.y * 40.0) * 0.5, cos(uTime * 0.6 + aR.z * 40.0)) * uK.x;
        vec3 c = cameraPosition;
        p = mod(p - c + uBox * 0.5, uBox) - uBox * 0.5;
        vec3 q = abs(p) / (uBox * 0.5);
        float edge = 1.0 - smoothstep(0.72, 1.0, max(q.x, max(q.y, q.z)));
        float near = smoothstep(0.9, 3.4, length(p));
        float bl = uK.w > 0.0 ? smoothstep(0.1, 1.0, sin(uTime * (0.7 + aR.w) + aR.x * 60.0)) : 1.0;
        vA = edge * near * mix(1.0, bl, uK.w) * uAmount;
        float s = mix(uK.y, uK.z, aR.w * aR.w);
        vec4 mv = viewMatrix * vec4(p + c, 1.0);
        mv.xy += position.xy * vec2(s * uStreak, s);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uC1, uC2;
      uniform float uSoft;
      varying vec2 vQ;
      varying float vA, vM;
      void main(){
        float r = length(vQ);
        float a = smoothstep(1.0, 1.0 - uSoft * 2.0, r);
        vec3 c = mix(uC1, uC2, step(0.6, vM));
        ${o.additive === false ? "gl_FragColor = vec4(c, a * vA);" : "gl_FragColor = vec4(c * a * vA, 1.0);"}
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 14;
  m.layers.set(NO_MIRROR);
  return m;
}

/* ---------------------------------------------------------------- buildings */

export const S = {
  iron: surf("#1f232b", 0.6, 0.5),
  brass: surf("#d9a13c", 0.28, 1),
  wood: surf("#5b3b26", 0.85),
  plank: surf("#7a5537", 0.85),
  snow: surf("#eef2ff", 0.9),
  lampGlass: surf("#ffbf69", 1, 0, 8),
  window: surf("#ffb052", 1, 0, 2.6),
};

/** An iron lamp-post. Adds its own halo. */
export function lampPost(k: Kit, gl: Glows | null, x: number, y: number, z: number, h = 3.2, tint = "#ffb45e", power = 1) {
  k.at(x, y, z, 0, 1, () => {
    k.cyl(S.iron, 0.12, 0.17, 0.3, 0, 0.15, 0, 8);
    k.cyl(S.iron, 0.045, 0.065, h - 0.3, 0, h / 2 + 0.1, 0, 8);
    k.torus(S.iron, 0.07, 0.022, 0, h * 0.62, 0, Math.PI / 2, 0, 0, 12);
    k.cyl(S.iron, 0.17, 0.08, 0.06, 0, h, 0, 6);
    k.cyl(surf(tint, 1, 0, 7 * power), 0.15, 0.1, 0.3, 0, h + 0.18, 0, 6);
    k.cyl(S.iron, 0.03, 0.2, 0.16, 0, h + 0.41, 0, 6);
    k.sphere(S.brass, 0.035, 0, h + 0.52, 0, 6);
  });
  gl?.add(x, y + h + 0.18, z, 2.6, tint, 0.55 * power, 0.12);
}

export interface HouseOptions {
  w: number;
  d: number;
  h: number;
  roof: number;
  wall: Surf;
  tile: Surf;
  snow?: boolean;
  beams?: Surf;
  lit?: number;
  chimney?: boolean;
  balcony?: boolean;
  over?: number;
}

/** A gabled house with lit windows, eaves and a chimney. */
export function house(k: Kit, gl: Glows | null, x: number, y: number, z: number, ry: number, o: HouseOptions, r: () => number) {
  const over = o.over ?? 0.35;
  k.at(x, y, z, ry, 1, () => {
    k.box(o.wall, o.w, o.h + 2, o.d, 0, o.h / 2 - 1, 0);
    const g = new THREE.Shape();
    g.moveTo(-o.w / 2, 0);
    g.lineTo(o.w / 2, 0);
    g.lineTo(0, o.roof);
    g.closePath();
    k.extrude(o.beams ?? o.wall, g, o.d, 0, o.h, -o.d / 2);
    const len = Math.hypot(o.w / 2 + over, (o.roof * (o.w / 2 + over)) / (o.w / 2));
    const a = Math.atan2(o.roof, o.w / 2);
    for (const e of [-1, 1]) {
      const mx = (e * (o.w / 2 + over)) / 2;
      const my = o.h + o.roof - (o.roof * (o.w / 2 + over)) / o.w;
      k.box(o.tile, len, 0.12, o.d + over * 2, mx, my + 0.05, 0, 0, 0, -e * a);
      if (o.snow) k.chamfer(S.snow, +(len * 0.97).toFixed(2), 0.24, +(o.d + over * 2 - 0.08).toFixed(2), 0.09, mx, my + 0.22, 0, 0, 0, -e * a);
    }
    if (o.beams) {
      k.box(o.beams, o.w + 0.1, 0.12, o.d + 0.1, 0, o.h * 0.52, 0);
      for (const ex of [-1, 1]) for (const ez of [-1, 1]) k.box(o.beams, 0.13, o.h, 0.13, (ex * o.w) / 2, o.h / 2, (ez * o.d) / 2);
    }
    if (o.chimney !== false) {
      const cx = o.w * 0.22;
      k.box(surf("#77706c", 0.95), 0.34, 1.0, 0.34, cx, o.h + o.roof * 0.62 + 0.35, o.d * 0.18);
      if (o.snow) k.chamfer(S.snow, 0.42, 0.14, 0.42, 0.05, cx, o.h + o.roof * 0.62 + 0.9, o.d * 0.18);
    }
    const lit = o.lit ?? 0.7;
    const floors = Math.max(1, Math.floor(o.h / 1.35));
    const dark = surf("#20262f", 0.3, 0.2);
    const frame = o.beams ?? S.wood;
    for (let f = 0; f < floors; f++) {
      const wy = 0.78 + f * 1.3;
      const front = Math.max(1, Math.floor(o.w / 1.15));
      for (let i = 0; i < front; i++)
        for (const e of [-1, 1]) {
          const wx = ((i + 0.5) / front - 0.5) * o.w * 0.94;
          const on = r() < lit;
          k.box(frame, 0.5, 0.62, 0.06, wx, wy, (e * o.d) / 2);
          k.box(on ? S.window : dark, 0.36, 0.48, 0.08, wx, wy, (e * o.d) / 2);
        }
      const side = Math.max(1, Math.floor(o.d / 1.3));
      for (let i = 0; i < side; i++)
        for (const e of [-1, 1]) {
          const wz = ((i + 0.5) / side - 0.5) * o.d * 0.94;
          const on = r() < lit;
          k.box(frame, 0.06, 0.62, 0.5, (e * o.w) / 2, wy, wz);
          k.box(on ? S.window : dark, 0.08, 0.48, 0.36, (e * o.w) / 2, wy, wz);
        }
    }
    if (o.roof > 1) for (const e of [-1, 1]) k.box(S.window, 0.3, 0.36, 0.08, 0, o.h + o.roof * 0.32, (e * o.d) / 2);
    if (o.balcony)
      for (const e of [-1, 1]) {
        k.box(frame, o.w * 0.92, 0.07, 0.55, 0, o.h * 0.52 + 0.05, e * (o.d / 2 + 0.28));
        k.box(frame, o.w * 0.92, 0.07, 0.05, 0, o.h * 0.52 + 0.52, e * (o.d / 2 + 0.52));
        for (let i = 0; i <= 8; i++) k.box(frame, 0.05, 0.46, 0.04, (i / 8 - 0.5) * o.w * 0.9, o.h * 0.52 + 0.28, e * (o.d / 2 + 0.52));
      }
  });
  if (gl) gl.add(x, y + o.h * 0.5, z, Math.max(o.w, o.d) * 1.3, "#ff9d46", 0.2, 0.05);
}

/** Loose tufts of grass or reeds. */
export function grass(seed: number, dark: string, light: string, blades = 11, w = 0.03) {
  const r = rng(seed);
  const pos: number[] = [];
  const cs: number[] = [];
  const D = col(dark);
  const L = col(light);
  for (let i = 0; i < blades; i++) {
    const a = r() * 6.28;
    const q = r() * 0.22;
    const x = Math.cos(a) * q;
    const z = Math.sin(a) * q;
    const h = 0.45 + r() * 0.6;
    const bx = Math.cos(a) * (0.14 + r() * 0.24);
    const bz = Math.sin(a) * (0.14 + r() * 0.24);
    const px = -Math.sin(a) * w;
    const pz = Math.cos(a) * w;
    pos.push(x - px, 0, z - pz, x + px, 0, z + pz, x + bx, h, z + bz);
    for (const c of [D, D, L]) cs.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(cs, 3));
  g.computeVertexNormals();
  // Lean the normals skyward so the tufts light like ground cover, not paper.
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 1, n.getZ(i) * 0.3);
  return g;
}

/** Birds turning on the wind. */
export function birds(items: { x: number; y: number; z: number; r: number; s: number }[], color: string) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.16, 0, 0, -0.14, 1, 0, -0.05, 0, 0, 0.16, -1, 0, -0.05, 0, 0, -0.14, 0.05, 0, 0.1, -0.05, 0, 0.1, 0, 0, -0.42], 3));
  g.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => [i.x, i.y, i.z, i.r])), 4));
  g.setAttribute("aS", new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i, k) => [i.s, k * 1.7])), 2));
  g.instanceCount = items.length;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...atmosUniforms(), uCol: { value: col(color) } },
      vertexShader: /* glsl */ `
        attribute vec4 aP;
        attribute vec2 aS;
        uniform float uTime;
        varying vec3 vWPos;
        varying float vW;
        void main(){
          float a = aS.y + uTime * (0.10 + fract(aS.y) * 0.08);
          float glide = smoothstep(-0.2, 0.6, sin(uTime * 0.5 + aS.y * 3.0));
          float flap = sin(uTime * 7.0 + aS.y * 5.0) * 0.55 * glide + 0.16;
          vec3 p = position * aS.x;
          p.y += abs(position.x) * flap * aS.x;
          vec2 dir = vec2(-sin(a), cos(a));
          vec3 q = vec3(dir.y * p.x + dir.x * p.z, p.y, -dir.x * p.x + dir.y * p.z);
          vWPos = aP.xyz + vec3(cos(a) * aP.w, sin(uTime * 0.4 + aS.y) * 1.4, sin(a) * aP.w * 0.7) + q;
          vW = abs(position.x);
          gl_Position = projectionMatrix * viewMatrix * vec4(vWPos, 1.0);
        }`,
      fragmentShader: `varying vec3 vWPos; varying float vW; uniform vec3 uCol; ${NOISE_PARS} ${ATMOS_PARS}
        void main(){ gl_FragColor = vec4(atmos(uCol * (1.0 - vW * 0.5), vWPos), 1.0); }`,
    }),
  );
  m.frustumCulled = false;
  return m;
}

/** A turning beam, for lighthouses and searchlights. */
export function beam(len: number, r0: number, r1: number, color: string, power: number) {
  const g = new THREE.CylinderGeometry(r1, r0, len, 28, 1, true).translate(0, len / 2, 0).rotateZ(-Math.PI / 2);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: col(color).multiplyScalar(power) } },
      vertexShader: /* glsl */ `
        varying vec3 vN, vV;
        varying float vT;
        void main(){
          vT = uv.y;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: "uniform vec3 uC; varying vec3 vN, vV; varying float vT; void main(){ gl_FragColor = vec4(uC * pow(abs(dot(normalize(vN), normalize(vV))), 3.0) * pow(1.0 - vT, 1.8), 1.0); }",
    }),
  );
  m.renderOrder = 13;
  return m;
}

/** A small figure in a long coat. */
export function person(k: Kit, x: number, y: number, z: number, ry: number, coat: string, o: { hat?: string; s?: number; lantern?: boolean } = {}) {
  k.at(x, y, z, ry, o.s ?? 1, () => {
    const c = surf(coat, 0.9);
    const skin = surf("#d9a884", 0.8);
    for (const e of [-0.08, 0.08]) k.cyl(surf("#231d1c", 0.9), 0.05, 0.06, 0.4, 0, 0.2, e, 6);
    k.lathe(c, [[0.2, 0.3], [0.17, 0.6], [0.13, 0.95], [0.15, 1.16], [0.06, 1.26]], 0, 0, 0, 10);
    for (const e of [-1, 1]) k.rod(c, [0.02, 1.14, e * 0.14], [0.08, 0.72, e * 0.21], 0.045, 6);
    k.sphere(skin, 0.105, 0, 1.38, 0, 10);
    k.cyl(surf(o.hat ?? "#2a2430", 0.9), 0.09, 0.1, 0.13, 0, 1.5, 0, 10);
    k.cyl(surf(o.hat ?? "#2a2430", 0.9), 0.16, 0.16, 0.02, 0, 1.44, 0, 12);
    if (o.lantern) {
      k.cyl(S.lampGlass, 0.05, 0.05, 0.12, 0.1, 0.6, 0.24, 6);
      k.cyl(S.iron, 0.03, 0.07, 0.05, 0.1, 0.69, 0.24, 6);
    }
  });
}

/** Shafts of light falling through leaves or haze. */
export function shafts(items: { x: number; y: number; z: number; len: number; w: number; a: number }[], tint: string) {
  const g = quadGeo(items.length);
  g.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => [i.x, i.y, i.z, i.a])), 4));
  g.setAttribute("aS", new THREE.InstancedBufferAttribute(new Float32Array(items.flatMap((i) => [i.w, i.len])), 2));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { ...atmosUniforms(), uTint: { value: col(tint) } },
      vertexShader: /* glsl */ `
        attribute vec4 aP;
        attribute vec2 aS;
        uniform vec3 uSunDir;
        varying vec2 vQ;
        varying vec3 vWPos;
        varying float vA;
        void main(){
          vQ = position.xy;
          vec3 ax = normalize(uSunDir + vec3(0.0, 0.35, 0.0));
          vec3 side = normalize(cross(ax, cameraPosition - aP.xyz));
          vWPos = aP.xyz + ax * (position.y * 0.5 + 0.5) * aS.y + side * position.x * aS.x * (1.25 - position.y * 0.35);
          vA = aP.w * smoothstep(3.0, 18.0, length(cameraPosition - aP.xyz));
          gl_Position = projectionMatrix * viewMatrix * vec4(vWPos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ;
        varying vec3 vWPos;
        varying float vA;
        uniform vec3 uTint;
        ${NOISE_PARS}
        ${ATMOS_PARS}
        void main(){
          float n = texture2D(uNoise, vec2(vQ.x * 0.22 + vWPos.x * 0.01, uTime * 0.008)).r;
          float d = texture2D(uNoise, vWPos.xy * 0.05 - uTime * 0.012).g;
          float a = pow(1.0 - vQ.x * vQ.x, 2.0) * smoothstep(-1.0, -0.4, vQ.y) * smoothstep(1.0, 0.1, vQ.y);
          a *= smoothstep(0.3, 0.7, n) * (0.55 + 0.9 * d);
          gl_FragColor = vec4(uTint * a * vA * (1.0 - hazeAmount(vWPos) * 0.6), 1.0);
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 11;
  m.layers.set(NO_MIRROR);
  return m;
}

/** Telegraph poles beside the line, wires sagging between them. */
export function telegraph(k: Kit, x0: number, x1: number, d: number, gap: number, foot: (x: number, z: number) => number, h = 5.4) {
  const tops: THREE.Vector3[][] = [];
  const f = makeFrame();
  for (let x = x0; x <= x1; x += gap) {
    frameAtX(x, f);
    const z = f.pos.z + d;
    const y = foot(x, z);
    const top = f.pos.y + h;
    const lean = noise2(x * 0.3, 4) * 0.05;
    k.at(x, 0, z, 0, 1, () => {
      k.rod(S.wood, [0, y - 0.6, 0], [lean * 6, top, 0], 0.085, 7);
      for (const q of [0.35, 0.85]) {
        k.box(S.wood, 0.1, 0.1, 1.5, lean * 6, top - q, 0);
        for (const e of [-0.65, -0.3, 0.3, 0.65]) k.cyl(surf("#c9d6d2", 0.3), 0.035, 0.05, 0.12, lean * 6, top - q + 0.11, e, 6);
      }
    });
    tops.push([-0.65, -0.3, 0.3, 0.65].map((e) => new THREE.Vector3(x + lean * 6, top - 0.2, z + e)));
  }
  const pts: number[] = [];
  for (let i = 0; i < tops.length - 1; i++)
    for (let w = 0; w < 4; w++) {
      const a = tops[i][w];
      const b = tops[i + 1][w];
      let px = a.x;
      let py = a.y;
      let pz = a.z;
      for (let s = 1; s <= 8; s++) {
        const t = s / 8;
        const qx = lerp(a.x, b.x, t);
        const qy = lerp(a.y, b.y, t) - 4 * t * (1 - t) * 0.75;
        const qz = lerp(a.z, b.z, t);
        pts.push(px, py, pz, qx, qy, qz);
        px = qx;
        py = qy;
        pz = qz;
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: atmosUniforms(),
      vertexShader: "varying vec3 vWPos; void main(){ vWPos = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec3 vWPos; ${NOISE_PARS} ${ATMOS_PARS} void main(){ gl_FragColor = vec4(atmos(vec3(0.012, 0.014, 0.022), vWPos), 0.75); }`,
    }),
  );
}

/* ------------------------------------------------------------ station halts */

const NAMES = ["SILBERHORN", "LANTERN HOLLOW", "MARISOL", "THE LAST WELL", "PAPER MOON"];
const ENAMEL = ["#17406b", "#1b4a35", "#10636b", "#7d3216", "#231f5e"];
let signMat: THREE.MeshStandardMaterial | null = null;

function signs() {
  if (signMat) return signMat;
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 1024;
  const c = cv.getContext("2d")!;
  c.textAlign = "center";
  c.textBaseline = "middle";
  NAMES.forEach((n, i) => {
    const y = i * 200;
    c.fillStyle = "#f3e6c6";
    c.fillRect(0, y, 1024, 196);
    c.fillStyle = ENAMEL[i];
    c.fillRect(12, y + 12, 1000, 172);
    c.strokeStyle = "#f3e6c6";
    c.lineWidth = 4;
    c.strokeRect(26, y + 26, 972, 144);
    c.fillStyle = "#f6ebd0";
    let size = 104;
    do {
      c.font = `${size}px Forum, serif`;
      size -= 4;
    } while (c.measureText(n).width > 880);
    c.fillText(n, 512, y + 104);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  signMat = surface({
    trainLight: 0.6,
    params: { vertexColors: false, map: t, roughness: 0.4, emissiveMap: t, emissive: new THREE.Color("#fff"), emissiveIntensity: 0.18, side: THREE.DoubleSide },
  }) as THREE.MeshStandardMaterial;
  return signMat;
}

/** A tiny wooden halt where the coach door comes to rest. */
export function halt(i: number, gl: Glows, o: { deck?: Surf; ground: (x: number, z: number) => number; props?: (k: Kit, y: number) => void }) {
  const g = new THREE.Group();
  const x = STOP_X[i];
  const f = frameAtX(x, makeFrame());
  const k = new Kit();
  const deck = o.deck ?? S.plank;
  const ang = Math.atan2(-f.fwd.z, f.fwd.x);
  g.position.copy(f.pos);
  g.rotation.y = ang;
  const low = o.ground(x, f.pos.z - 3) - f.pos.y;
  const Y = 0.68;
  for (let j = 0; j < 9; j++) k.chamfer(deck, 3.5, 0.07, 0.17, 0.015, 0, Y, -1.78 - j * 0.185);
  for (const px of [-1.62, 0, 1.62]) {
    k.box(S.wood, 0.14, 0.12, 1.66, px, Y - 0.09, -2.52);
    for (const pz of [-1.85, -3.18]) k.box(S.wood, 0.14, Y - low + 0.4, 0.14, px, (Y + low) / 2 - 0.3, pz);
  }
  for (let j = 0; j < 3; j++) k.chamfer(deck, 0.3, 0.06, 1.2, 0.015, 1.92 + j * 0.27, Y - 0.2 - j * 0.2, -2.5);
  for (const e of [-1.62, 1.62]) {
    k.box(S.wood, 0.09, 0.85, 0.09, e, Y + 0.42, -3.24);
  }
  k.box(S.wood, 3.33, 0.08, 0.1, 0, Y + 0.84, -3.24);
  k.box(S.wood, 3.33, 0.06, 0.07, 0, Y + 0.45, -3.24);
  // The name board stands clear of the coach so it can be read on arrival.
  const sx = -3.9;
  for (const e of [-1.25, 1.25]) {
    k.box(S.wood, 0.11, 2.3 - low, 0.11, sx + e, (2.3 + low) / 2 - 0.65, -2.55);
    k.cyl(S.brass, 0.02, 0.075, 0.1, sx + e, 1.68, -2.55, 8);
  }
  k.chamfer(surf(ENAMEL[i], 0.4), 2.9, 0.62, 0.06, 0.02, sx, 1.24, -2.55);
  const board = new THREE.PlaneGeometry(2.78, 0.53).rotateY(Math.PI);
  const uv = board.attributes.uv;
  for (let j = 0; j < 4; j++) uv.setY(j, 1 - (i * 200 + (1 - uv.getY(j)) * 196) / 1024);
  const plate = new THREE.Mesh(board, signs());
  plate.position.set(sx, 1.24, -2.592);
  g.add(plate);
  lampPost(k, null, 2.1, Y - 1.2, -3.0, 3.4);
  o.props?.(k, Y);
  g.add(k.mesh(M.kit));
  const p = new THREE.Vector3(2.1, Y - 1.2 + 3.58, -3.0).applyEuler(g.rotation).add(g.position);
  gl.add(p.x, p.y, p.z, 2.8, "#ffb45e", 0.6, 0.12);
  return g;
}

export { fbm, rectShape };
