import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * A surface is a colour plus how it behaves in light. These values are written
 * per vertex, so paint, brass, steel and lamps can all live in one draw call.
 */
export interface Surf {
  c: THREE.Color;
  r: number;
  m: number;
  e: number;
  fn?: (x: number, y: number, z: number, ny: number, c: THREE.Color) => void;
}

export const surf = (
  color: THREE.ColorRepresentation,
  rough = 0.75,
  metal = 0,
  glow = 0,
  fn?: Surf["fn"],
): Surf => ({ c: new THREE.Color(color), r: rough, m: metal, e: glow, fn });

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _l = new THREE.Matrix4();
const _nm = new THREE.Matrix3();

const cache = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
};

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/** A box with every edge chamfered. The chamfers are what catch the light. */
export function chamferBox(w: number, h: number, d: number, b: number) {
  const x = w / 2 - b;
  const y = h / 2 - b;
  const k = b * 0.6;
  const s = new THREE.Shape();
  s.moveTo(-x + k, -y);
  s.lineTo(x - k, -y);
  s.lineTo(x, -y + k);
  s.lineTo(x, y - k);
  s.lineTo(x - k, y);
  s.lineTo(-x + k, y);
  s.lineTo(-x, y - k);
  s.lineTo(-x, -y + k);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: d - 2 * b,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    steps: 1,
    curveSegments: 1,
  });
  g.translate(0, 0, -(d - 2 * b) / 2);
  return g;
}

export class Kit {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private sur: number[] = [];
  private idx: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  get empty() {
    return this.pos.length === 0;
  }

  /** Run `fn` with everything it adds placed in a local frame. */
  at(x: number, y: number, z: number, ry: number, s: number, fn: () => void, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")),
      new THREE.Vector3(s, s, s),
    );
    return this.within(m, fn);
  }

  within(m: THREE.Matrix4, fn: () => void) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn();
    this.stack.pop();
    return this;
  }

  geo(
    s: Surf,
    g: THREE.BufferGeometry,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ) {
    _l.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    _m.multiplyMatrices(this.stack[this.stack.length - 1], _l);
    _nm.getNormalMatrix(_m);
    const flip = _m.determinant() < 0;
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const base = this.pos.length / 3;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      this.pos.push(_v.x, _v.y, _v.z);
      this.nor.push(_n.x, _n.y, _n.z);
      _c.copy(s.c);
      if (s.fn) s.fn(_v.x, _v.y, _v.z, _n.y, _c);
      this.col.push(_c.r, _c.g, _c.b);
      this.sur.push(s.m, s.r, s.e);
    }
    const I = g.index;
    const count = I ? I.count : P.count;
    for (let i = 0; i < count; i += 3) {
      const a = I ? I.getX(i) : i;
      const b = I ? I.getX(i + 1) : i + 1;
      const c = I ? I.getX(i + 2) : i + 2;
      if (flip) this.idx.push(base + a, base + c, base + b);
      else this.idx.push(base + a, base + b, base + c);
    }
    return this;
  }

  box(s: Surf, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.geo(s, UNIT_BOX, x, y, z, rx, ry, rz, w, h, d);
  }

  chamfer(
    s: Surf,
    w: number,
    h: number,
    d: number,
    b: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = cached(`ch${w}|${h}|${d}|${b}`, () => chamferBox(w, h, d, b));
    return this.geo(s, g, x, y, z, rx, ry, rz);
  }

  /** Upright cylinder or cone frustum. */
  cyl(
    s: Surf,
    rTop: number,
    rBot: number,
    h: number,
    x = 0,
    y = 0,
    z = 0,
    seg = 16,
    rx = 0,
    ry = 0,
    rz = 0,
    open = false,
  ) {
    const g = cached(
      `cy${rTop}|${rBot}|${h}|${seg}|${open}`,
      () => new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open),
    );
    return this.geo(s, g, x, y, z, rx, ry, rz);
  }

  /** Cylinder lying along the direction of travel. */
  cylX(s: Surf, r: number, len: number, x = 0, y = 0, z = 0, seg = 16, rBack = r) {
    return this.cyl(s, r, rBack, len, x, y, z, seg, 0, 0, -Math.PI / 2);
  }

  /** Cylinder lying across the track. */
  cylZ(s: Surf, r: number, len: number, x = 0, y = 0, z = 0, seg = 16) {
    return this.cyl(s, r, r, len, x, y, z, seg, Math.PI / 2, 0, 0);
  }

  sphere(s: Surf, r: number, x = 0, y = 0, z = 0, seg = 12, sx = 1, sy = 1, sz = 1) {
    const g = cached(`sp${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(6, seg * 0.65)));
    return this.geo(s, g, x, y, z, 0, 0, 0, r * sx, r * sy, r * sz);
  }

  torus(
    s: Surf,
    R: number,
    r: number,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    seg = 32,
    arc = Math.PI * 2,
    rad = 6,
  ) {
    const g = cached(
      `to${R}|${r}|${seg}|${arc}|${rad}`,
      () => new THREE.TorusGeometry(R, r, rad, seg, arc),
    );
    return this.geo(s, g, x, y, z, rx, ry, rz);
  }

  /** Revolve [radius, height] pairs around the vertical axis. */
  lathe(
    s: Surf,
    pts: [number, number][],
    x = 0,
    y = 0,
    z = 0,
    seg = 24,
    rx = 0,
    ry = 0,
    rz = 0,
    k = 1,
  ) {
    const g = cached(`la${pts.join(";")}|${seg}`, () =>
      new THREE.LatheGeometry(
        pts.map((p) => new THREE.Vector2(p[0], p[1])),
        seg,
      ),
    );
    return this.geo(s, g, x, y, z, rx, ry, rz, k, k, k);
  }

  tube(s: Surf, pts: [number, number, number][], r: number, seg = 24, rad = 6, tension = 0.5) {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      false,
      "catmullrom",
      tension,
    );
    return this.geo(s, new THREE.TubeGeometry(curve, seg, r, rad, false));
  }

  /** Straight rod between two points. */
  rod(s: Surf, a: [number, number, number], b: [number, number, number], r: number, seg = 6) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    return this.within(m, () => this.cyl(s, r, r, len, 0, 0, 0, seg));
  }

  /** Extrude a shape drawn in X/Y along +Z. */
  extrude(
    s: Surf,
    shape: THREE.Shape,
    depth: number,
    x = 0,
    y = 0,
    z = 0,
    opts: { ry?: number; rx?: number; rz?: number; bevel?: number; crease?: number; curve?: number } = {},
  ) {
    const b = opts.bevel ?? 0;
    let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: b > 0,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 1,
      curveSegments: opts.curve ?? 10,
      steps: 1,
    });
    if (opts.crease) g = toCreasedNormals(g, opts.crease);
    return this.geo(s, g, x, y, z, opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0);
  }

  /** Extrude a cross-section (drawn as across, up) along the direction of travel. */
  profile(s: Surf, shape: THREE.Shape, len: number, x0: number, y = 0, z = 0, crease = 0.7, curve = 10) {
    return this.extrude(s, shape, len, x0, y, z, { ry: Math.PI / 2, crease, curve });
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("surf", new THREE.Float32BufferAttribute(this.sur, 3));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : this.idx);
    g.computeBoundingSphere();
    this.pos = this.nor = this.col = this.sur = this.idx = [];
    return g;
  }

  mesh(material: THREE.Material, cast = true, receive = true) {
    const m = new THREE.Mesh(this.build(), material);
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  }
}

/** Outline of an arched opening, used for windows, doors and portals. */
export function arch<T extends THREE.Path>(
  path: T,
  w: number,
  sill: number,
  spring: number,
  rise: number,
  cx = 0,
): T {
  path.moveTo(cx - w / 2, sill);
  path.lineTo(cx + w / 2, sill);
  path.lineTo(cx + w / 2, spring);
  path.absellipse(cx, spring, w / 2, rise, 0, Math.PI, false, 0);
  path.lineTo(cx - w / 2, sill);
  return path;
}

export function archFrame(w: number, sill: number, spring: number, rise: number, t: number, cx = 0) {
  const s = arch(new THREE.Shape(), w + t * 2, sill - t, spring, rise + t, cx);
  s.holes.push(arch(new THREE.Path(), w, sill, spring, rise, cx));
  return s;
}

export function rectShape(x0: number, y0: number, x1: number, y1: number) {
  const s = new THREE.Shape();
  s.moveTo(x0, y0);
  s.lineTo(x1, y0);
  s.lineTo(x1, y1);
  s.lineTo(x0, y1);
  s.closePath();
  return s;
}

/** Give any geometry a flat vertex colour, or one computed per vertex. */
export function paint(
  g: THREE.BufferGeometry,
  fn: (x: number, y: number, z: number, ny: number, c: THREE.Color) => void,
) {
  const P = g.attributes.position;
  const N = g.attributes.normal;
  const out = new Float32Array(P.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < P.count; i++) {
    c.setRGB(1, 1, 1);
    fn(P.getX(i), P.getY(i), P.getZ(i), N ? N.getY(i) : 1, c);
    out[i * 3] = c.r;
    out[i * 3 + 1] = c.g;
    out[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(out, 3));
  return g;
}
