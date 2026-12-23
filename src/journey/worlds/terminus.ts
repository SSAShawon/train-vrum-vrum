import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ATMOS_PARS, NOISE_PARS, U, atmosUniforms } from "../glsl";
import { Kit, surf, type Surf } from "../kit";
import { M, surface } from "../materials";
import { clamp, lerp, noise3, ridged, rng } from "../math";
import { Glows, S, asKit, birds, boulder, fir, instances, lampPost, mist, motes, person, trackBed, tuft, viaduct, type Item, type World } from "../scenery";
import { ROW, type Lettering } from "../lettering";
import { sweep, trackY, trackZ } from "../track";
import { limb } from "./forest";

const LEVEL = 25;
const HALL = { x0: 1716, x1: 1800, half: 15.5, rise: 19 };

/** A floor of cloud lit from the side, folding slowly. */
function cloudSea() {
  const g = new THREE.PlaneGeometry(940, 860, 210, 190).rotateX(-Math.PI / 2);
  g.translate(1850, LEVEL, 170);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...atmosUniforms(), uSunColor: U.uSunColor },
    vertexShader: /* glsl */ `
      varying vec3 vWPos;
      varying vec3 vN;
      uniform sampler2D uNoise;
      uniform float uTime;
      float bank(vec2 p){
        float t = uTime * 0.0009;
        float a = texture2D(uNoise, p * 0.0031 + vec2(t, 0.0)).r;
        float b = texture2D(uNoise, p * 0.0088 - vec2(t * 1.6, t)).g;
        float c = texture2D(uNoise, p * 0.021 + vec2(0.0, t * 2.0)).r;
        return (a - 0.5) * 30.0 + (b - 0.5) * 13.0 + (c - 0.5) * 5.0;
      }
      void main(){
        vec3 p = position;
        float h = bank(p.xz);
        float e = 3.0;
        vN = normalize(vec3(h - bank(p.xz + vec2(e, 0.0)), e * 0.72, h - bank(p.xz + vec2(0.0, e))));
        // Keep the banks below the rails and out of the hall.
        float line = exp(-pow(p.z / 26.0, 2.0)) * smoothstep(1570.0, 1610.0, p.x);
        p.y += h - line * max(h + 5.0, 0.0);
        // Where the line is still climbing, the cloud hangs below it.
        p.y -= exp(-pow(p.z / 70.0, 2.0)) * (1.0 - smoothstep(1612.0, 1676.0, p.x)) * 24.0;
        // The sea of clouds opens out only after the Skyflower Valley.
        p.y -= (1.0 - smoothstep(1560.0, 1660.0, p.x)) * 34.0;
        vWPos = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWPos;
      varying vec3 vN;
      uniform vec3 uSunColor;
      ${NOISE_PARS}
      ${ATMOS_PARS}
      void main(){
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vWPos);
        float w = texture2D(uNoise, vWPos.xz * 0.012 + vWPos.y * 0.03).r;
        float l = clamp(dot(normalize(N + (w - 0.5) * 0.7), uSunDir) * 0.62 + 0.40, 0.0, 1.0);
        vec3 c = mix(vec3(0.30, 0.27, 0.52), vec3(0.94, 0.62, 0.56), smoothstep(0.08, 0.5, l));
        c = mix(c, uSunColor * 1.32, smoothstep(0.42, 0.95, l));
        c += uGlowColor * pow(clamp(dot(-V, uSunDir), 0.0, 1.0), 5.0) * 0.6;
        c += vec3(0.30, 0.20, 0.24) * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5) * 0.5;
        gl_FragColor = vec4(atmos(c, vWPos), 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  return m;
}

/** An island adrift above the clouds, carrying a memory of one of the worlds. */
function island(k: Kit, x: number, y: number, z: number, R: number, top: Surf, seed: number, dress: (R: number) => void) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 12);
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise3(v.x * 1.6 + seed, v.y * 1.6, v.z * 1.6) * 0.3 + noise3(v.x * 4 + seed, v.y * 4, v.z * 4) * 0.12;
    const flat = Math.hypot(v.x, v.z) * (1 + n);
    const yy = v.y > 0 ? v.y * 0.1 + n * 0.12 : -Math.pow(-v.y, 1.5) * 1.35 * (1 + n * 1.2);
    const s = flat / Math.max(Math.hypot(v.x, v.z), 1e-4);
    p.setXYZ(i, v.x * s, yy, v.z * s);
  }
  g.computeVertexNormals();
  const rock: Surf = {
    ...surf("#8a7a86", 0.95),
    fn: (_x, _y, _z, ny, c) => {
      c.multiplyScalar(0.7 + clamp(ny + 0.6) * 0.5);
      c.lerp(top.c, clamp((ny - 0.5) * 6));
    },
  };
  k.at(x, y, z, seed, 1, () => {
    k.geo(rock, g, 0, 0, 0, 0, 0, 0, R, R, R);
    dress(R);
  });
}

export function terminus(letters: Lettering): World {
  const group = new THREE.Group();
  const r = rng(1212);
  const gl = new Glows();
  const k = new Kit();
  const cream = surf("#e8d3b0", 0.85);
  const stone = surf("#cfb48f", 0.92);
  const gilt = surf("#d89a3e", 0.46, 1);
  const green = surf("#2f5a4b", 0.5, 0.2);
  const Y = 34;

  group.add(cloudSea());
  group.add(trackBed(1593, 1880, { ballast: "#c8b49c" }));
  group.add(viaduct(1626, 1714, { bay: 11, ground: () => 8, stone: surf("#ecd6b6", 0.9), trim: surf("#fbeed4", 0.85), width: 4.4 }));
  group.add(viaduct(1802, 1890, { bay: 11, ground: () => 8, stone: surf("#ecd6b6", 0.9), trim: surf("#fbeed4", 0.85), width: 4.4 }));

  const { x0, x1, half, rise } = HALL;
  const len = x1 - x0;
  const cx = (x0 + x1) / 2;
  // The rock the station stands on
  island(k, cx, Y - 8.2, 0, 56, surf("#7d9a5c", 0.95), 2.2, () => {});
  k.at(cx, Y, 0, 0, 1, () => {
    k.chamfer(stone, len + 10, 3, half * 2 + 14, 0.3, 0, -2.06, 0);
    k.box(cream, len + 11, 0.4, half * 2 + 15, 0, -0.72, 0);
    // Platforms either side of the line
    for (const e of [-1, 1]) {
      k.chamfer(stone, len + 2, 1.25, 7.2, 0.08, 0, 0.2, e * 5.6);
      const tiles = new THREE.PlaneGeometry(len + 2, 7.2, 72, 6).rotateX(-Math.PI / 2).toNonIndexed();
      const tone = [surf("#e2cda8", 0.5), surf("#b79f7c", 0.5), surf("#46665a", 0.45)];
      k.geo(
        { ...tone[0], fn: () => {} }, tiles, 0, 0.885, e * 5.6,
      );
      for (let i = 0; i < 72; i++)
        for (let j = 0; j < 6; j++) {
          const w = (len + 2) / 72;
          const edge = j === 0 || j === 5;
          if (edge ? i % 2 : (i + j) % 2) k.box(edge ? tone[2] : tone[1], w * 0.97, 0.02, 1.16, -(len + 2) / 2 + (i + 0.5) * w, 0.885, e * 5.6 + (j - 2.5) * 1.2);
        }
      k.box(gilt, len + 2, 0.05, 0.12, 0, 0.9, e * 2.2);
      for (let i = 0; i < 6; i++) k.box(cream, len + 2, 0.22, 0.6, 0, 0.72 - i * 0.24, e * (9.4 + i * 0.6));
    }
  });
  // Ribs of the great hall. Gold outside, cream within, open to the morning.
  const ribs = 13;
  for (let i = 0; i < ribs; i++) {
    const x = lerp(x0 + 1, x1 - 1, i / (ribs - 1));
    const rib = new THREE.Shape();
    rib.absellipse(0, 5.2, half + 0.42, rise - 5.2 + 0.42, 0, Math.PI, false, 0);
    rib.absellipse(0, 5.2, half - 0.12, rise - 5.2 - 0.12, Math.PI, 0, true, 0);
    rib.closePath();
    k.profile(gilt, rib, 0.36, x - 0.18, Y, 0, 0.5, 34);
    const inner = new THREE.Shape();
    inner.absellipse(0, 5.2, half - 1.3, rise - 5.2 - 1.3, 0, Math.PI, false, 0);
    inner.absellipse(0, 5.2, half - 1.5, rise - 5.2 - 1.5, Math.PI, 0, true, 0);
    inner.closePath();
    k.profile(green, inner, 0.14, x - 0.07, Y, 0, 0.5, 34);
    for (let j = 1; j < 18; j++) {
      const a = (j / 18) * Math.PI;
      const b = ((j + (j % 2 ? 0.5 : -0.5)) / 18) * Math.PI;
      k.rod(green, [x, Y + 5.2 + Math.sin(a) * (rise - 5.3), Math.cos(a) * (half - 0.1)], [x, Y + 5.2 + Math.sin(b) * (rise - 6.7), Math.cos(b) * (half - 1.5)], 0.045, 5);
    }
    for (const e of [-1, 1]) {
      const z = e * (half + 0.1);
      k.cyl(cream, 0.42, 0.5, 5.0, x, Y + 2.7, z, 16);
      k.cyl(gilt, 0.66, 0.42, 0.5, x, Y + 5.2, z, 16);
      k.chamfer(stone, 1.3, 0.8, 1.3, 0.08, x, Y + 0.3, z);
      if (i % 2 === 1) {
        k.rod(S.iron, [x, Y + 5.6, z - e * 0.4], [x, Y + 4.5, z - e * 2.4], 0.04, 5);
        k.sphere(surf("#ffd9a0", 1, 0, 5), 0.3, x, Y + 4.2, z - e * 2.4, 12);
        gl.add(x, Y + 4.2, z - e * 2.4, 3.4, "#ffc070", 0.5, 0.05);
      }
    }
  }
  for (let j = 0; j <= 20; j++) {
    const a = (j / 20) * Math.PI;
    k.rod(j % 5 === 0 ? gilt : green, [x0, Y + 5.2 + Math.sin(a) * (rise - 5.1), Math.cos(a) * (half + 0.1)], [x1, Y + 5.2 + Math.sin(a) * (rise - 5.1), Math.cos(a) * (half + 0.1)], j % 5 === 0 ? 0.13 : 0.06, 5);
  }
  for (const e of [-1, 1]) k.box(gilt, len, 0.5, 0.7, cx, Y + 5.55, e * (half + 0.1));

  // Glass: barely there, until the sun finds it
  {
    const g = new THREE.CylinderGeometry(1, 1, len, 48, 24, true, 0, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getY(i), p.getZ(i));
      p.setXYZ(i, p.getX(i) + cx, Y + 5.2 + Math.abs(Math.sin(a)) * (rise - 5.1), Math.cos(a) * (half + 0.14));
    }
    g.computeVertexNormals();
    const glass = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: atmosUniforms(),
        vertexShader: "varying vec3 vWPos; varying vec3 vN; void main(){ vWPos = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
        fragmentShader: `varying vec3 vWPos; varying vec3 vN; ${NOISE_PARS} ${ATMOS_PARS}
          void main(){
            vec3 V = normalize(vWPos - cameraPosition);
            vec3 N = normalize(vN);
            float f = pow(1.0 - abs(dot(N, V)), 2.4);
            vec3 R = reflect(V, faceforward(N, V, N));
            vec3 c = skyBase(normalize(vec3(R.x, abs(R.y), R.z)));
            float s = pow(clamp(dot(R, uSunDir), 0.0, 1.0), 30.0) + pow(clamp(dot(V, uSunDir), 0.0, 1.0), 8.0) * 0.5;
            vec2 pane = abs(fract(vec2(vWPos.x * 0.5, atan(vWPos.y - 39.2, vWPos.z) * 6.4)) - 0.5);
            float bar = smoothstep(0.47, 0.49, max(pane.x, pane.y));
            float tone = hash12(floor(vec2(vWPos.x * 0.5, atan(vWPos.y - 39.2, vWPos.z) * 6.4)));
            c = mix(c + uGlowColor * s * 2.0, vec3(0.16, 0.24, 0.20), bar);
            gl_FragColor = vec4(c, clamp(0.07 + tone * 0.07 + f * 0.42 + s * 0.35 + bar * 0.4, 0.0, 0.85));
          }`,
      }),
    );
    glass.renderOrder = 8;
    group.add(glass);
  }

  // Forward façade: a fan of glass round the great clock
  const clock = new THREE.Group();
  for (const [x, out] of [[x1 + 0.6, 1], [x0 - 0.6, -1]]) {
    const wall = new THREE.Shape();
    wall.moveTo(-half - 1.4, 0);
    wall.lineTo(half + 1.4, 0);
    wall.lineTo(half + 1.4, 6);
    wall.absellipse(0, 5.8, half + 1.4, rise - 4.0, 0, Math.PI, false, 0);
    wall.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-8.2, 0.01);
    hole.lineTo(8.2, 0.01);
    hole.lineTo(8.2, 4.6);
    hole.absellipse(0, 4.6, 8.2, 5.6, 0, Math.PI, false, 0);
    hole.closePath();
    wall.holes.push(hole);
    k.profile(cream, wall, 1.1, x - 0.55, Y, 0, 0.5, 30);
    const trim = new THREE.Shape();
    trim.absellipse(0, 4.6, 9.0, 6.4, 0, Math.PI, false, 0);
    trim.absellipse(0, 4.6, 8.2, 5.6, Math.PI, 0, true, 0);
    trim.closePath();
    k.profile(gilt, trim, 1.4, x - 0.7, Y, 0, 0.5, 26);
    // Stepped tiers, a sunburst over the arch, pilasters, and the company's name
    for (let i = 0; i < 3; i++) {
      const tier = new THREE.Shape();
      const o = half + 1.6 - i * 1.5;
      tier.absellipse(0, 5.8, o, rise - 3.8 - i * 1.35, 0, Math.PI, false, 0);
      tier.absellipse(0, 5.8, o - 0.42, rise - 4.2 - i * 1.35, Math.PI, 0, true, 0);
      tier.closePath();
      k.profile(i === 0 ? gilt : stone, tier, 1.5 + i * 0.16, x - 0.75 - i * 0.08, Y, 0, 0.5, 40);
    }
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * Math.PI;
      const r0 = [9.2, 6.7];
      const r1 = [11.0, 8.3];
      k.rod(i % 2 ? stone : gilt, [x + out * 0.6, Y + 4.6 + Math.sin(a) * r0[1], Math.cos(a) * r0[0]], [x + out * 0.6, Y + 4.6 + Math.sin(a) * r1[1], Math.cos(a) * r1[0]], i % 2 ? 0.09 : 0.13, 5);
    }
    for (const e of [-1, 1]) {
      for (const pz of [9.9, 12.4, 15.2]) {
        const ph = 5.8 + (rise - 5.6) * Math.sqrt(Math.max(0, 1 - Math.pow(pz / (half + 1.6), 2))) * 0.62;
        k.box(stone, 1.5, ph, 0.85, x, Y + ph / 2, e * pz);
        k.box(cream, 1.8, 0.5, 1.25, x, Y + ph, e * pz);
        k.box(gilt, 1.86, 0.14, 1.3, x, Y + ph + 0.32, e * pz);
        k.box(stone, 1.9, 1.0, 1.3, x, Y + 0.5, e * pz);
      }
      k.cylX(gilt, 0.95, 0.3, x + out * 0.6, Y + 10.6, e * 8.6, 28);
      k.cylX(surf("#2f5a4b", 0.5, 0.2), 0.74, 0.4, x + out * 0.6, Y + 10.6, e * 8.6, 28);
      for (let j = 0; j < 4; j++) k.box(gilt, 0.1, 1.2, 0.1, x + out * 0.82, Y + 10.6, e * 8.6, (j * Math.PI) / 4);
    }
    const face = Y + 14.9;
    k.cylX(surf("#fff3d8", 0.6, 0, 0.55), 2.3, 0.3, x + out * 0.72, face, 0, 48);
    k.torus(gilt, 2.42, 0.26, x + out * 0.8, face, 0, 0, Math.PI / 2, 0, 48);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.box(S.iron, 0.05, i % 3 ? 0.3 : 0.56, i % 3 ? 0.08 : 0.15, x + out * 0.9, face + Math.cos(a) * 1.86, Math.sin(a) * 1.86, -a);
    }
    for (const [l, w, sp] of [[1.2, 0.17, 1], [1.75, 0.1, 12]]) {
      const h = new Kit();
      h.box(S.iron, 0.05, l, w, 0, l / 2 - 0.2, 0);
      const m = h.mesh(M.kit, false, false);
      m.position.set(x + out * (0.94 + sp * 0.004), face, 0);
      m.userData.speed = sp * out;
      clock.add(m);
    }
    for (const e of [-1, 1]) {
      // Corner towers
      k.at(x - out * 0.6, Y, e * (half + 3.4), 0, 1, () => {
        k.chamfer(cream, 5.4, 17, 5.4, 0.2, 0, 7.6, 0);
        for (const y of [3.4, 10.4, 16]) k.box(gilt, 5.8, 0.34, 5.8, 0, y, 0);
        for (const f of [-1, 1])
          for (const y of [6.6, 13]) {
            k.box(S.window, 0.1, 2.6, 0.9, f * 2.72, y, 0);
            k.box(S.window, 0.9, 2.6, 0.1, 0, y, f * 2.72);
          }
        k.cyl(cream, 2.2, 2.4, 2.6, 0, 17.6, 0, 20);
        for (let i = 0; i < 8; i++) k.box(S.window, 0.5, 1.5, 0.5, Math.cos(i * 0.785) * 2.1, 17.6, Math.sin(i * 0.785) * 2.1, 0, -i * 0.785);
        k.lathe(green, [[2.7, 0], [2.6, 0.8], [2.1, 1.9], [1.2, 2.9], [0.4, 3.4], [0.3, 4.2], [0, 4.4]], 0, 18.9, 0, 26);
        k.sphere(gilt, 0.34, 0, 23.5, 0, 12);
        k.rod(gilt, [0, 23.4, 0], [0, 27.2, 0], 0.06);
        const flag = new THREE.PlaneGeometry(2.6, 1.1, 10, 1);
        const p = flag.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.4) * 0.16);
        flag.computeVertexNormals();
        k.geo(surf(e > 0 ? "#c4573a" : "#2b5f8f", 0.9, 0, 0.12), flag, -1.36, 26.5, 0);
        k.geo(surf(e > 0 ? "#c4573a" : "#2b5f8f", 0.9, 0, 0.12), flag, -1.36, 26.5, 0, 0, Math.PI, 0);
      });
    }
  }
  group.add(clock);
  const name = new THREE.Mesh(letters.geometry([{ row: ROW.railway, h: 0.62, at: [x1 + 1.36, Y + 11.85, 0], face: "front" }]), letters.material);
  name.renderOrder = 2;
  k.box(green, 1.5, 1.35, 15.4, x1 + 0.6, Y + 11.85, 0);
  k.box(gilt, 1.6, 0.12, 15.7, x1 + 0.6, Y + 12.58, 0);
  k.box(gilt, 1.6, 0.12, 15.7, x1 + 0.6, Y + 11.12, 0);
  group.add(name);

  // People meeting people
  const coats = ["#8e2f2a", "#e0a33e", "#2e5f57", "#35507e", "#b8643a", "#6a3f63", "#f1e2c2"];
  for (let i = 0; i < 46; i++) {
    const e = r() < 0.5 ? -1 : 1;
    const x = x0 + 4 + r() * (len - 8);
    const z = e < 0 ? -(2.9 + r() * 2.2) : 3.2 + r() * 5.2;
    person(k, x, Y + 0.88, z, r() * 6.3, coats[i % 7], { hat: r() < 0.3 ? "#e2c890" : undefined, s: 0.95 + r() * 0.15 });
    if (r() < 0.3) person(k, x + 0.5, Y + 0.88, z + 0.2, r() * 6.3, coats[(i + 3) % 7], { s: 0.66 });
    if (r() < 0.4) k.chamfer(surf(r() < 0.5 ? "#6a3b22" : "#8a5a34", 0.6), 0.6, 0.36, 0.28, 0.03, x - 0.5, Y + 1.06, z + 0.3, 0, r() * 3);
  }
  for (let i = 0; i < 8; i++) for (const e of [-1, 1]) lampPost(k, gl, x0 + 6 + i * 10.4, Y + 0.86, e * 8.3, 3.2, "#ffc070", 0.8);
  // Benches, flower stands, and a hanging clock halfway down the hall
  for (let i = 0; i < 6; i++)
    for (const e of [-1, 1]) {
      const x = x0 + 11 + i * 12.6;
      k.at(x, Y + 0.88, e * 9.0, 0, 1, () => {
        k.box(S.plank, 2.6, 0.08, 0.6, 0, 0.5, 0);
        k.box(S.plank, 2.6, 0.5, 0.07, 0, 0.85, e * 0.28);
        for (const q of [-1.1, 1.1]) k.box(S.iron, 0.08, 0.5, 0.5, q, 0.25, 0);
        k.lathe(stone, [[0.3, 0], [0.24, 0.2], [0.42, 0.62], [0.5, 0.7]], 3.4, 0, 0, 14);
        for (let j = 0; j < 9; j++) k.sphere(surf(["#e07a5f", "#f2b950", "#f6ebd2"][j % 3], 0.8), 0.16, 3.4 + Math.cos(j * 2.1) * 0.27, 0.82 + (j % 3) * 0.1, Math.sin(j * 2.1) * 0.27, 7);
      });
    }
  k.rod(S.iron, [cx + 14, Y + 17.4, 0], [cx + 14, Y + 11.4, 0], 0.07);
  k.cylX(surf("#fff3d8", 0.6, 0, 0.9), 1.15, 0.5, cx + 14, Y + 10.2, 0, 30);
  k.torus(gilt, 1.2, 0.14, cx + 13.8, Y + 10.2, 0, 0, Math.PI / 2, 0, 32);
  k.torus(gilt, 1.2, 0.14, cx + 14.2, Y + 10.2, 0, 0, Math.PI / 2, 0, 32);
  for (const e of [-1, 1]) {
    k.box(S.iron, 0.04, 0.72, 0.09, cx + 14 + e * 0.27, Y + 10.5, 0.02);
    k.box(S.iron, 0.04, 0.5, 0.1, cx + 14 + e * 0.27, Y + 10.14, 0.2, 1.2);
  }
  const trees: Item[] = [];
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.28;
    const q = 0.7 + r() * 0.24;
    const x = cx + Math.cos(a) * 56 * q;
    const z = Math.sin(a) * 56 * q;
    if (Math.abs(z) < half + 6 && Math.abs(x - cx) < len / 2 + 8) continue;
    if (Math.abs(z) < 5) continue;
    trees.push({ x, y: Y - 8.6 + 5.6 * Math.sqrt(1 - q * q), z, s: 1.7 + r() * 2.2, ry: r() * 6 });
  }

  // The worlds already crossed, and the lines that lead back out to them
  const isl = [
    { x: 1688, y: 34, z: 216, R: 27 }, { x: 1760, y: 33, z: 186, R: 20 }, { x: 1904, y: 40, z: 84, R: 20 }, { x: 1946, y: 48, z: 142, R: 23 }, { x: 1966, y: 40, z: 34, R: 22 },
  ];
  const firs: Item[] = [];
  island(k, isl[0].x, isl[0].y, isl[0].z, isl[0].R, surf("#f1f4ff", 0.9), 1, (R) => {
    const g = new THREE.ConeGeometry(R * 0.62, R * 1.5, 40, 22);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const e = 0.62 + ridged(x * 0.11 + 5, z * 0.11, 5) * 0.62;
      p.setXYZ(i, x * e, p.getY(i) + R * 0.72, z * e);
    }
    g.computeVertexNormals();
    k.geo(surf("#6b7694", 0.95, 0, 0, (_x, y, _z, ny, c) => { if (ny > 0.42 || y > isl[0].y + R * 1.05) c.set("#f3f6ff"); }), g, 0, 0, 3);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05;
      k.box(surf("#8a5a3a", 0.9, 0, 0.05), 2, 1.6, 2, Math.cos(a) * R * 0.72, 1.3, Math.sin(a) * R * 0.72);
      k.cyl(S.snow, 0, 1.75, 1.4, Math.cos(a) * R * 0.72, 2.8, Math.sin(a) * R * 0.72, 4, 0, Math.PI / 4);
      k.box(S.window, 2.05, 0.5, 0.5, Math.cos(a) * R * 0.72, 1.4, Math.sin(a) * R * 0.72);
    }
  });
  for (let i = 0; i < 60; i++) {
    const a = r() * 6.28;
    const q = isl[0].R * (0.6 + r() * 0.3);
    firs.push({ x: isl[0].x + Math.cos(a) * q, y: isl[0].y + 0.6, z: isl[0].z + Math.sin(a) * q, s: 2.6 + r() * 2.6, ry: r() * 6 });
  }
  island(k, isl[1].x, isl[1].y, isl[1].z, isl[1].R, surf("#4f8a55", 0.95), 2, () => {
    const bark = surf("#5a4536", 0.95);
    k.geo(bark, limb([[0, -1, 0], [0.6, 7, 0], [-0.4, 14, 0.4], [0, 20, 0]], 3.4, 1.5, 3, 30, 12));
    for (let i = 0; i < 6; i++) k.geo(bark, limb([[0, 13 + i, 0], [Math.cos(i * 1.1) * 5, 17 + i, Math.sin(i * 1.1) * 5], [Math.cos(i * 1.1) * 9, 20 + i * 0.7, Math.sin(i * 1.1) * 9]], 0.9, 0.3, i, 14, 7));
    for (let i = 0; i < 9; i++) {
      const a = i * 0.72;
      const s = 1 + (i % 3) * 0.7;
      k.cyl(surf("#e9f3dc", 0.7, 0, 0.4), 0.16 * s, 0.24 * s, 2.2 * s, Math.cos(a) * 12, 1.6 * s, Math.sin(a) * 12, 8);
      k.lathe(surf(i % 2 ? "#3fd9c0" : "#ffc46b", 0.5, 0, 0.9), [[1.2, 0], [1.25, 0.12], [0.9, 0.55], [0, 0.8]], Math.cos(a) * 12, 2.6 * s, Math.sin(a) * 12, 16, 0, 0, 0, s);
    }
  });
  const crowns: Item[] = [];
  for (let i = 0; i < 9; i++) crowns.push({ x: isl[1].x + Math.cos(i * 0.9) * (i ? 7 : 0), y: isl[1].y + 17 + (i % 3) * 2.4, z: isl[1].z + Math.sin(i * 0.9) * (i ? 7 : 0), sx: 6.5, sy: 4.6, sz: 6.5, ry: i });
  island(k, isl[2].x, isl[2].y, isl[2].z, isl[2].R, surf("#a9b06a", 0.95), 3, (R) => {
    const white = surf("#fbf0da", 0.7);
    for (let i = 0; i < 5; i++) k.cyl(i % 2 ? surf("#b5442f", 0.7) : white, 1.9 - (i + 1) * 0.14, 1.9 - i * 0.14, 3, -6, 2 + i * 3, -4, 20);
    k.cyl(surf("#ffd68a", 1, 0, 8), 1, 1, 1.8, -6, 17.6, -4, 14);
    k.lathe(surf("#b5442f", 0.7), [[1.5, 0], [0.6, 1.1], [0, 1.6]], -6, 18.5, -4, 16);
    const p = ["#f3dcb4", "#e6a583", "#e8c07a", "#d98a78", "#a9c4b4"];
    for (let i = 0; i < 16; i++) {
      const a = i * 0.9;
      const q = R * (0.25 + (i % 4) * 0.14);
      const h = 2.4 + (i % 3) * 1.2;
      k.box(surf(p[i % 5], 0.9), 2.5, h, 2.5, 4 + Math.cos(a) * q * 0.8, h / 2 + 0.6, Math.sin(a) * q);
      k.cyl(surf("#b4553a", 0.85), 0.1, 2.0, 0.9, 4 + Math.cos(a) * q * 0.8, h + 1.0, Math.sin(a) * q, 4, 0, Math.PI / 4);
      k.box(S.window, 2.55, 0.5, 0.4, 4 + Math.cos(a) * q * 0.8, h * 0.6 + 0.6, Math.sin(a) * q);
    }
  });
  island(k, isl[3].x, isl[3].y, isl[3].z, isl[3].R, surf("#efb56e", 0.95), 4, () => {
    for (let i = 0; i < 5; i++) k.box(surf("#e0a970", 0.95), 14 - i * 2.6, 2.4, 14 - i * 2.6, 6, 1.6 + i * 2.4, 2);
    k.lathe(gilt, [[1.8, 0], [1.5, 1.2], [0.4, 2.1], [0, 3]], 6, 13.6, 2, 18);
    k.torus(gilt, 8.5, 0.42, -8, 6, -3, 0.2, 0.7, 0, 64);
    k.torus(gilt, 6.8, 0.32, -8, 6, -3, 1.2, 0.2, 0, 56);
    k.sphere(surf("#ffcf80", 1, 0, 2.6), 1.2, -8, 6, -3, 16);
  });
  island(k, isl[4].x, isl[4].y, isl[4].z, isl[4].R, surf("#4b4a80", 0.6), 5, (R) => {
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4;
      const q = Math.sqrt(i / 22) * R * 0.72;
      const h = 6 + ((i * 7.3) % 11) + (1 - q / R) * 12;
      k.box(surf("#3a3f78", 0.4, 0.3), 2.8, h, 2.8, Math.cos(a) * q, h / 2, Math.sin(a) * q);
      for (let j = 1; j < h / 1.7; j++) k.box(surf(j % 4 ? "#ffc27a" : "#59d8f0", 1, 0, 1.6), 2.86, 0.4, 1.6, Math.cos(a) * q, j * 1.6, Math.sin(a) * q);
    }
    k.sphere(surf("#ffe2ac", 1, 0, 1.7), 3.4, -3, 27, 2, 26);
  });
  group.add(instances(fir(41, 0.5, 5, 7), M.leaf, firs, false));
  group.add(instances(tuft(8, "#2f6a45", "#9cc27a", 5, 2), M.canopy, crowns, false));
  group.add(instances(tuft(10, "#4b7a4a", "#b9c77e", 5, 1), M.canopy, trees));
  group.add(instances(boulder(6, "#8a7a86", "#9fb27a", 0.5), M.plain, trees.slice(0, 24).map((t) => ({ ...t, x: t.x + 2, s: 0.8 }))));
  for (const i of isl) gl.add(i.x, i.y + 8, i.z, 20, "#ffc68a", 0.06, 0.02);

  // Rails fanning out from the station toward every one of them
  const ways: [number, number, number][][] = isl.map((i) => [
    [1880, Y - 0.4, 0], [1896 + (i.x - 1840) * 0.1, Y, i.z * 0.12], [lerp(1890, i.x, 0.55), lerp(Y, i.y, 0.5) + 2, i.z * 0.5], [i.x - (i.x - 1880) * 0.08, i.y + 0.9, i.z - i.R * 0.8],
  ]);
  for (const w of ways) {
    const c = new THREE.CatmullRomCurve3(w.map((p) => new THREE.Vector3(...p)));
    const pts = c.getSpacedPoints(26);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const L = a.distanceTo(b);
      const m = new THREE.Matrix4().lookAt(b, a, new THREE.Vector3(0, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5));
      k.within(m, () => {
        k.box(cream, 2.6, 0.5, L + 0.1, 0, 0, 0);
        for (const e of [-0.55, 0.55]) k.box(gilt, 0.1, 0.12, L + 0.1, e, 0.3, 0);
      });
      if (i % 3 === 1) k.cyl(cream, 0.5, 0.9, 34, a.x, a.y - 17.2, a.z, 8);
      if (i % 4 === 2) {
        k.sphere(surf("#ffd08a", 1, 0, 4), 0.26, a.x, a.y + 1.7, a.z, 8);
        gl.add(a.x, a.y + 1.7, a.z, 3, "#ffc070", 0.5, 0.05);
      }
    }
  }
  group.add(asKit(sweep([[-3.2, -0.5], [3.2, -0.5]], 1876, 1900, 4, (_x, _k, c) => c.set("#f6e7cb")), cream));

  group.add(k.mesh(M.kit), gl.mesh());

  const banks: Parameters<typeof mist>[0] = [];
  for (let i = 0; i < 34; i++) {
    const x = 1610 + r() * 330;
    const zz = (r() < 0.35 ? -1 : 1) * (12 + r() * 120);
    banks.push({ x, y: LEVEL + 1 + r() * 5, z: zz, w: 26 + r() * 34, h: 4 + r() * 6, a: 0.7 });
  }
  for (const i of isl) for (let j = 0; j < 3; j++) banks.push({ x: i.x + (r() - 0.5) * i.R * 2, y: i.y - 6 - r() * 6, z: i.z - i.R * 0.8, w: 20 + r() * 12, h: 4 + r() * 3, a: 0.8 });
  group.add(mist(banks, { tint: "#fff0e4", drift: 1.6 }));
  group.add(birds(Array.from({ length: 26 }, () => ({ x: 1710 + r() * 150, y: 50 + r() * 26, z: -14 + r() * 110, r: 10 + r() * 22, s: 0.6 + r() * 0.5 })), "#fff2de"));
  group.add(motes({ count: 220, box: [70, 34, 70], velocity: [0.4, 0.2, 0.2], sway: 1, size: [0.02, 0.055], color: "#ffd9a0", power: 2.4, blink: 0.4, soft: 0.5 }));

  return {
    group, span: [1593.01, 2040],
    ground: (x, z) => (x > x0 - 8 && x < x1 + 8 && Math.abs(z) < half + 8 ? trackY(x) + 1 : LEVEL + 6 - Math.exp(-Math.pow((z - trackZ(x)) / 30, 2)) * 4),
    update: (t) => {
      for (const h of clock.children) h.rotation.x = t * 0.02 * h.userData.speed + 0.8;
    },
  };
}

export { surface };
