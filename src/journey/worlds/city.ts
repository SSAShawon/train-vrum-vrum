import * as THREE from "three";
import { ATMOS_PARS, NOISE_PARS, atmosUniforms } from "../glsl";
import { Kit, surf } from "../kit";
import { spaced } from "../lettering";
import { M, surface } from "../materials";
import { lerp, rng, smooth } from "../math";
import { Glows, S, asKit, col, halt, instances, mist, motes, person, trackBed, type Item, type World } from "../scenery";
import { frameAtX, makeFrame, sweep, trackY, trackZ } from "../track";
import { stillWater, type Mirror } from "../water";

const SIGNS: [string, string, boolean][] = [
  ["HOTEL LUNA", "#ffb35a", true], ["NIGHT LINE", "#59d8f0", false], ["OPEN LATE", "#ff6f91", false], ["TEA HOUSE", "#ffd9a0", true],
  ["CINEMA", "#ff6f91", true], ["MOON & SONS", "#ffb35a", false], ["VACANCY", "#59d8f0", true], ["LAST DANCE", "#ffc97d", false],
];

/** Neon lettering on one sheet: tube colour, white-hot core, soft bleed. */
function neon(items: { sign: number; x: number; y: number; z: number; h: number; ry: number }[]) {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 1024;
  const c = cv.getContext("2d")!;
  c.textBaseline = "middle";
  const spans: number[] = [];
  SIGNS.forEach(([t, color], i) => {
    const y = i * 128 + 64;
    c.font = "78px Forum, serif";
    const w = spaced(c, t, 0, 0, 12, false);
    spans.push(w + 60);
    for (const [blur, a] of [[34, 0.8], [14, 0.9], [0, 1]]) {
      c.shadowBlur = blur;
      c.shadowColor = color;
      c.globalAlpha = a;
      c.fillStyle = color;
      spaced(c, t, 30, y, 12);
    }
    c.shadowBlur = 0;
    c.globalAlpha = 0.55;
    c.fillStyle = "#ffffff";
    spaced(c, t, 30, y, 12);
    c.globalAlpha = 1;
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const it of items) {
    const vertical = SIGNS[it.sign][2];
    const hh = it.h / 2;
    const hw = (hh * spans[it.sign]) / 128;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.ry + Math.PI);
    const b = pos.length / 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const v = new THREE.Vector3(sx * hw, sy * hh, 0);
      if (vertical) v.applyAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
      v.applyQuaternion(q);
      pos.push(it.x + v.x, it.y + v.y, it.z + v.z);
      uv.push(sx < 0 ? 0 : spans[it.sign] / 1024, 1 - (it.sign * 128 + (sy > 0 ? 0 : 128)) / 1024);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { ...atmosUniforms(), uMap: { value: tex } },
      vertexShader: "varying vec2 vU; varying vec3 vWPos; void main(){ vU = uv; vWPos = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 vU; varying vec3 vWPos; uniform sampler2D uMap; ${NOISE_PARS} ${ATMOS_PARS}
        void main(){
          vec4 t = texture2D(uMap, vU);
          float id = floor(vU.y * 8.0);
          float buzz = 0.86 + 0.14 * sin(uTime * 34.0 + id * 9.0) * step(0.93, hash12(vec2(floor(uTime * 7.0), id)));
          gl_FragColor = vec4(t.rgb * t.a * 2.1 * buzz * (1.0 - hazeAmount(vWPos) * 0.55), 1.0);
        }`,
    }),
  );
  m.renderOrder = 9;
  return m;
}

/** The Midnight City. It has a twin beneath the canal, whose lights come on first. */
export function city(mirror: Mirror): World {
  const group = new THREE.Group();
  const r = rng(909);
  const gl = new Glows();
  const k = new Kit();
  const TINT = ["#ffb35a", "#59d8f0", "#ff6f91", "#ffc97d"];
  const lit = (i: number, e = 3.4) => surf(TINT[i % 4], 1, 0, e);
  const steel = surf("#2a2f55", 0.38, 0.6);
  const dark = surf("#14173a", 0.5, 0.3);

  group.add(
    stillWater(mirror, { level: 0, x0: 1020, x1: 1420, z0: -190, z1: 330, deep: "#070820", shallow: "#1b1748", ripple: 0.075, gleam: "#c9b6ff" }),
  );

  // Towers: instanced blocks, stacked with setbacks, lit window by window
  const blocks: (Item & { seed: number })[] = [];
  const drums: (Item & { seed: number })[] = [];
  const block = (x: number, z: number, w: number, d: number, y0: number, h: number, seed: number, shade: number) =>
    blocks.push({ x, y: y0 + h / 2, z, sx: w, sy: h, sz: d, seed, c: col("#1c2150").lerp(col("#3a2558"), shade).multiplyScalar(0.8 + r() * 0.5) });
  const crown = (x: number, y: number, z: number, w: number, d: number, i: number) => {
    const s = lit(i, 3);
    for (const e of [-1, 1]) {
      k.box(s, w, 0.13, 0.13, x, y, z + (e * d) / 2);
      k.box(s, 0.13, 0.13, d, x + (e * w) / 2, y, z);
    }
  };
  const tower = (x: number, z: number, w: number, h: number) => {
    const seed = r();
    const shade = r();
    const kind = r();
    const i = Math.floor(r() * 4);
    if (kind < 0.18) {
      drums.push({ x, y: h / 2, z, sx: w * 0.55, sy: h, sz: w * 0.55, seed, c: col("#1f2656").multiplyScalar(0.8 + r() * 0.5) });
      for (const q of [0.55, 0.8, 1]) k.torus(lit(i, 2.6), +(w * 0.56).toFixed(2), 0.09, x, h * q, z, Math.PI / 2, 0, 0, 30, Math.PI * 2, 4);
    } else if (kind < 0.72) {
      let y = 0;
      let ww = w;
      let dd = w * (0.7 + r() * 0.5);
      const n = 2 + Math.floor(r() * 3);
      for (let j = 0; j < n; j++) {
        const hh = (h / n) * (j === 0 ? 1.25 : 0.9);
        block(x, z, ww, dd, y, hh, seed + j * 0.13, shade);
        y += hh;
        if (r() < 0.55) crown(x, y + 0.05, z, ww + 0.1, dd + 0.1, i);
        ww *= 0.72;
        dd *= 0.76;
      }
      if (r() < 0.6) {
        k.cyl(steel, 0.05, 0.16, 8, x, y + 4, z, 6);
        gl.add(x, y + 8.2, z, 2.2, "#ff4a4a", 0.8, 0.9);
      }
    } else {
      const d = w * 0.42;
      block(x, z, w * 1.2, d, 0, h, seed, shade);
      for (const e of [-1, 1]) k.box(lit(i, 2.4), 0.14, h, 0.14, x + e * w * 0.61, h / 2, z - d / 2 - 0.05);
      crown(x, h + 0.05, z, w * 1.2, d, i);
    }
  };

  const clear = (x: number, z: number) => Math.hypot(x - 1190, z - trackZ(1190) - 78) > 15 && Math.hypot(x - 1243, z - trackZ(1243) - 66) > 13;
  for (let row = 0; row < 7; row++) {
    const d = 27 + row * 17;
    for (let x = 1064 + (row % 2) * 7; x < 1372; x += 11.5 + r() * 6) {
      const z = trackZ(x) + d + (r() - 0.5) * 7;
      if (!clear(x, z)) continue;
      // Heights are set by eye from the platform: the skyline stays low enough to
      // leave the night above it, and a clear lane runs up to the paper moon.
      const lane = d < 90 && x > 1160 && x < 1208;
      const flank = smooth(14, 62, Math.abs(x - 1196));
      const rise = lerp(3.4, 8.6, r()) + flank * lerp(2, 8.5, r());
      const h = lane ? 4 + r() * 6 : Math.max(7, 16 + Math.hypot(x - 1201, d + 12) * Math.tan((rise * Math.PI) / 180) * (row === 0 ? 0.35 : 1));
      tower(x, z, 6 + r() * 4.5, h);
    }
  }
  // The landward bank, seen across the water when the camera swings round
  for (let x = 1070; x < 1366; x += 14 + r() * 8) tower(x, trackZ(x) - 74 - r() * 30, 7 + r() * 5, 14 + r() * 34);

  const tm = surface({ tower: true, trainLight: 0.7, params: { vertexColors: false, roughness: 0.42, metalness: 0.35 } });
  const inst = (g: THREE.BufferGeometry, list: (Item & { seed: number })[]) => {
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(list.map((b) => b.seed)), 1));
    group.add(instances(g, tm, list, false));
  };
  inst(new THREE.BoxGeometry(1, 1, 1), blocks);
  inst(new THREE.CylinderGeometry(1, 1, 1, 28), drums);

  // Quays, with a string of lamps along the water
  for (const [d, w] of [[21.5, 6], [-66, 10]]) {
    for (let x = 1066; x < 1370; x += 8) {
      k.chamfer(dark, 8.1, 2.6, w, 0.12, x, 0.2, trackZ(x) + d);
      k.box(lit(0, 2), 8.1, 0.07, 0.07, x, 1.2, trackZ(x) + d + (d > 0 ? -w / 2 - 0.03 : w / 2 + 0.03));
      if (d > 0) {
        k.cyl(S.iron, 0.05, 0.07, 2.6, x, 2.7, trackZ(x) + d - 2.3, 6);
        k.sphere(surf("#ffc37a", 1, 0, 6), 0.2, x, 4.1, trackZ(x) + d - 2.3, 8);
        gl.add(x, 4.1, trackZ(x) + d - 2.3, 2.6, "#ffb05a", 0.55, 0.06);
      }
    }
  }

  // Paper Moon: a lantern the size of a house, held up by three thin legs
  const mx = 1190;
  const mz = trackZ(mx) + 78;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    k.tube(steel, [[mx + Math.cos(a) * 8, 0, mz + Math.sin(a) * 8], [mx + Math.cos(a) * 3.4, 12, mz + Math.sin(a) * 3.4], [mx + Math.cos(a) * 1.4, 24, mz + Math.sin(a) * 1.4], [mx + Math.cos(a) * 3, 32.6, mz + Math.sin(a) * 3]], 0.42, 40, 8);
  }
  for (let i = 0; i < 8; i++) k.torus(lit(0, 2.6), 5.6 - i * 0.55, 0.1, mx, 4 + i * 2.8, mz, Math.PI / 2, 0, 0, 36, Math.PI * 2, 5);
  k.cyl(steel, 4.6, 3.4, 1.2, mx, 32.2, mz, 24);
  const moon = new Kit();
  moon.sphere(
    surf("#ffe2ac", 1, 0, 1.75, (x, y, z, _n, c) => {
      const lat = Math.abs(((y * 0.9) % 1) - 0.5);
      c.multiplyScalar(lat > 0.44 ? 0.62 : 1);
      const m = Math.sin(x * 0.7) * Math.cos(y * 0.9 + z * 0.4);
      if (m > 0.35) c.multiplyScalar(0.8);
    }),
    7.6, 0, 0, 0, 56,
  );
  moon.cyl(S.brass, 1.4, 1.7, 0.5, 0, 7.6, 0, 18);
  moon.cyl(S.brass, 1.7, 1.4, 0.5, 0, -7.6, 0, 18);
  const mm = moon.mesh(M.kit, false, false);
  mm.position.set(mx, 40.6, mz);
  group.add(mm);
  gl.add(mx, 40.6, mz, 28, "#ffd290", 0.4, 0.03);

  // The turning tower: a deck of slabs, each a few degrees on from the last
  for (let i = 0; i < 26; i++) {
    const a = i * 0.085;
    const w = 9.2 - Math.abs(i - 9) * 0.16;
    k.box(i % 2 ? dark : steel, w, 1.55, w, 1243, 1 + i * 2.05, trackZ(1243) + 66, 0, a);
    k.box(lit(i > 17 ? 1 : 0, 1.9), w + 0.12, 0.34, w + 0.12, 1243, 1.95 + i * 2.05, trackZ(1243) + 66, 0, a);
  }
  k.cyl(steel, 0.04, 0.3, 14, 1243, 60, trackZ(1243) + 66, 8);
  gl.add(1243, 67.4, trackZ(1243) + 66, 3.4, "#59d8f0", 1, 0.6);

  // Our own line: a steel ribbon on slim piers, edged in light
  const f = makeFrame();
  group.add(
    asKit(
      sweep([[-2.5, -0.62], [-2.5, -0.36], [2.5, -0.36], [2.5, -0.62], [1.1, -1.7], [-1.1, -1.7], [-2.5, -0.62]], 1082, 1358, 1.6, (_x, _k, c) => c.set("#2b3058")),
      steel, true,
    ),
  );
  group.add(asKit(sweep([[-2.62, -0.5], [-2.62, -0.36], [-2.5, -0.36]], 1082, 1358, 1.6, (_x, _k, c) => c.set("#ffb35a")), surf("#fff", 1, 0, 3)));
  group.add(asKit(sweep([[2.5, -0.36], [2.62, -0.36], [2.62, -0.5]], 1082, 1358, 1.6, (_x, _k, c) => c.set("#59d8f0")), surf("#fff", 1, 0, 2.6)));
  for (let x = 1088; x < 1352; x += 15) {
    frameAtX(x, f);
    const a = Math.atan2(-f.fwd.z, f.fwd.x);
    k.at(f.pos.x, 0, f.pos.z, a, 1, () => {
      const top = f.pos.y - 1.7;
      k.cyl(steel, 0.75, 1.15, top + 3, 0, top / 2 - 1.5, 0, 12);
      k.cyl(steel, 1.7, 0.75, 1.4, 0, top - 0.6, 0, 12);
      k.torus(lit(0, 3.4), 0.95, 0.06, 0, top - 1.8, 0, Math.PI / 2, 0, 0, 22, Math.PI * 2, 5);
      k.torus(lit(1, 3), 1.22, 0.06, 0, 0.6, 0, Math.PI / 2, 0, 0, 22, Math.PI * 2, 5);
    });
  }
  group.add(trackBed(1076, 1358, { bare: true, sleeper: "#2a2c48" }));

  // Other people's journeys: night trains on the upper lines
  const lines = [
    { d: 33, y: 23.4, v: 21, n: 6, o: 0 }, { d: 50, y: 27, v: -17, n: 7, o: 130 }, { d: 17.5, y: 7.5, v: 13, n: 4, o: 60 },
  ];
  const carKit = new Kit();
  carKit.chamfer(surf("#c9cfe8", 0.25, 0.7), 8.4, 1.7, 1.9, 0.42, 0, 0, 0);
  for (const e of [-1, 1]) {
    carKit.box(surf("#ffd9a0", 1, 0, 3.4), 7.4, 0.55, 0.05, 0, 0.18, e * 0.95);
    carKit.box(surf("#59d8f0", 1, 0, 3), 8.0, 0.08, 0.05, 0, -0.5, e * 0.96);
  }
  const cg = carKit.build();
  const runs = lines.map((l) => {
    group.add(
      asKit(sweep([[-0.6, -0.24], [-0.6, 0], [0.6, 0], [0.6, -0.24], [-0.6, -0.24]], 1050, 1355, 4, (_x, _k, c) => c.set("#262b52"), { offset: l.d, wobble: (x) => l.y - trackY(x) }), steel),
    );
    for (let x = 1078; x < 1355; x += 34) k.cyl(steel, 0.34, 0.5, l.y, x, l.y / 2 - 0.4, trackZ(x) + l.d, 8);
    const m = instances(cg, M.kit, Array.from({ length: l.n }, () => ({ x: 0, y: 0, z: 0 })), false, false);
    m.frustumCulled = false;
    group.add(m);
    return { ...l, m };
  });

  // Footbridges overhead, and signs on anything that will hold one
  for (const [x, y] of [[1160, 31], [1262, 30]]) {
    const z = trackZ(x);
    k.box(dark, 3.2, 2.4, 84, x, y, z + 2);
    for (const e of [-1, 1]) {
      k.box(surf("#ffcf94", 1, 0, 2.2), 0.06, 0.9, 82, x + e * 1.62, y + 0.1, z + 2);
      k.box(lit(e > 0 ? 1 : 2, 2.6), 0.1, 0.1, 84, x + e * 1.62, y - 1.22, z + 2);
    }
  }
  const z = (x: number, d: number) => trackZ(x) + d;
  group.add(
    neon([
      { sign: 0, x: 1183.6, y: 22, z: z(1184, 21.6), h: 2.3, ry: 0 }, { sign: 1, x: 1177, y: 18.2, z: z(1177, 22), h: 2.3, ry: 0.1 },
      { sign: 2, x: 1229, y: 17, z: z(1229, 21), h: 1.9, ry: -0.1 }, { sign: 3, x: 1164.5, y: 19, z: z(1164, 22), h: 2.2, ry: 0 },
      { sign: 4, x: 1238, y: 23, z: z(1238, 38), h: 3, ry: 0 }, { sign: 5, x: 1140, y: 15, z: z(1140, 21), h: 2.1, ry: 0 },
      { sign: 6, x: 1251, y: 22, z: z(1251, 24), h: 2.2, ry: 0 }, { sign: 7, x: 1272, y: 18, z: z(1272, 22), h: 2.2, ry: 0 },
      { sign: 0, x: 1126, y: 26, z: z(1126, 38), h: 3, ry: 0 }, { sign: 2, x: 1110, y: 14, z: z(1110, 21), h: 1.8, ry: 0 },
    ]),
  );

  // Paper boats of light on the canal
  for (let i = 0; i < 26; i++) {
    const x = 1100 + r() * 220;
    const zz = trackZ(x) + (r() < 0.6 ? -1 : 1) * (6 + r() * 11) - (r() < 0.3 ? 16 : 0);
    k.cyl(surf("#ffc27a", 1, 0, 3), 0.2, 0.14, 0.34, x, 0.2, zz, 6);
    gl.add(x, 0.35, zz, 1.7, "#ffab50", 0.6, 0.3);
  }

  group.add(
    halt(4, gl, {
      ground: () => 9, deck: surf("#3a3f6b", 0.5, 0.4),
      props: (h, y) => {
        h.box(lit(1, 1.2), 3.4, 0.03, 0.03, 0, y + 0.02, -3.36);
        h.chamfer(surf("#8e2f5a", 0.4), 0.62, 1.3, 0.5, 0.04, -1.25, y + 0.68, -2.95);
        h.box(surf("#ffe0b0", 1, 0, 2.4), 0.46, 0.7, 0.02, -1.25, y + 0.84, -3.21);
        for (let i = 0; i < 9; i++) h.box(surf(TINT[i % 4], 0.6, 0, 1), 0.1, 0.16, 0.02, -1.4 + (i % 3) * 0.15, y + 0.62 + Math.floor(i / 3) * 0.22, -3.23);
        person(h, 1.0, y + 0.03, -2.8, 1.1, "#2c2f6b", { hat: "#14173a", lantern: true });
      },
    }),
  );
  group.add(k.mesh(M.kit), gl.mesh());
  group.add(mist(Array.from({ length: 18 }, () => ({ x: 1080 + r() * 270, y: 2 + r() * 5, z: 8 + r() * 100, w: 26 + r() * 30, h: 2.4 + r() * 4, a: 0.42 })), { tint: "#e6dcff" }));
  group.add(motes({ count: 170, box: [50, 26, 50], velocity: [0.3, 0.32, 0.1], sway: 1.2, size: [0.02, 0.05], color: "#ffc47a", color2: "#7fe6ff", power: 3.4, blink: 0.7, soft: 0.5 }));

  const o = new THREE.Object3D();
  const fr = makeFrame();
  return {
    group, span: [1088.01, 1353], ground: () => 0.6, mirror: 0,
    view: {
      eye: [1229, 6.4, -47], look: [1194, 14.5, 20], fov: 50,
      spots: [[1190, 41, z(1190, 78)], [1236, 25, z(1236, 33)], [1192, 0.3, 9]],
    },
    update: (t) => {
      mm.rotation.y = t * 0.05;
      for (const l of runs) {
        for (let i = 0; i < l.n; i++) {
          const x = 1050 + ((((t * l.v + l.o - i * 9 * Math.sign(l.v)) % 420) + 420) % 420) - 40;
          frameAtX(x, fr);
          o.position.set(fr.pos.x, l.y + 0.95, fr.pos.z + l.d);
          o.rotation.set(0, Math.atan2(-fr.fwd.z, fr.fwd.x), 0);
          o.updateMatrix();
          l.m.setMatrixAt(i, o.matrix);
        }
        l.m.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
