import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ATMOS_PARS, NOISE_PARS, atmosUniforms } from "../glsl";
import { Kit, surf, type Surf } from "../kit";
import { M } from "../materials";
import { clamp, lerp, noise3, rng } from "../math";
import {
  Glows, S, asKit, birds, instances, lampPost, mist, motes, trackBed, tuft, viaduct, type Item, type World,
} from "../scenery";
import { sweep, trackY, trackZ } from "../track";

const START = 1353;
const END = 1593;
const CLOUD = 8;

/** Flattened floating rock, soft on top and ragged underneath. */
function islandGeo(seed: number) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 11);
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise3(v.x * 1.7 + seed, v.y * 1.7, v.z * 1.7) * 0.28 + noise3(v.x * 4.2 + seed, v.y * 4.2, v.z * 4.2) * 0.1;
    const flat = Math.hypot(v.x, v.z) * (1 + n);
    const yy = v.y > 0 ? v.y * 0.09 + n * 0.1 : -Math.pow(-v.y, 1.45) * 1.5 * (1 + n * 1.1);
    const s = flat / Math.max(Math.hypot(v.x, v.z), 1e-4);
    p.setXYZ(i, v.x * s, yy, v.z * s);
  }
  g.computeVertexNormals();
  return g;
}

function island(k: Kit, x: number, y: number, z: number, R: number, top: Surf, seed: number, dress?: (R: number) => void) {
  const rock: Surf = {
    ...surf("#8d7c92", 0.92),
    fn: (_x, _y, _z, ny, c) => {
      c.multiplyScalar(0.68 + clamp(ny + 0.6) * 0.5);
      c.lerp(top.c, clamp((ny - 0.45) * 6));
    },
  };
  k.at(x, y, z, seed, 1, () => {
    k.geo(rock, islandGeo(seed), 0, 0, 0, 0, 0, 0, R, R, R);
    dress?.(R);
  });
}

/** A giant blossom: curving stem, two rings of petals and a warm lantern heart. */
function flower(k: Kit, gl: Glows, x: number, y: number, z: number, s: number, petal: string, core: string, seed: number) {
  const stem = surf("#5d8a68", 0.75);
  const leaf = surf("#79aa7d", 0.72);
  const outer = surf(petal, 0.62, 0, 0.45);
  const inner = surf(petal, 0.55, 0, 0.8);
  const heart = surf(core, 0.45, 0, 3.2);
  const a = seed * 1.7;
  k.at(x, y, z, a, 1, () => {
    k.tube(stem, [[0, 0, 0], [0.8 * s, 2.6 * s, -0.4 * s], [0.2 * s, 5.6 * s, 0.6 * s], [0, 8.6 * s, 0]], 0.24 * s, 28, 7);
    k.sphere(leaf, 0.9 * s, 1.5 * s, 2.4 * s, -0.7 * s, 9, 1.4, 0.2, 0.6);
    k.sphere(leaf, 0.8 * s, -1.1 * s, 4.4 * s, 1.1 * s, 9, 1.3, 0.2, 0.6);
    k.at(0, 8.6 * s, 0, 0, s, () => {
      for (let i = 0; i < 7; i++) {
        k.at(0, 0, 0, (i * Math.PI * 2) / 7 + seed, 1, () => {
          k.sphere(outer, 1, 0, 0.25, 1.75, 10, 0.66, 0.16, 1.25);
          k.sphere(outer, 1, 0, 0.62, 1.0, 9, 0.45, 0.12, 0.8);
        }, -0.24);
      }
      for (let i = 0; i < 5; i++) {
        k.at(0, 0.42, 0, (i * Math.PI * 2) / 5 + seed + 0.3, 1, () => {
          k.sphere(inner, 1, 0, 0.12, 0.95, 9, 0.48, 0.16, 0.78);
        }, -0.45);
      }
      k.sphere(heart, 0.62, 0, 0.48, 0, 14);
      k.cyl(S.brass, 0.04, 1.35, 0, 1.0, 0, 6);
      k.sphere(heart, 0.14, 0, 1.72, 0, 8);
    });
    gl.add(0, 9.1 * s, 0, 5.5 * s, core, 0.45, 0.06);
  });
}

/** A ribbon of water falling off a floating island into the cloud floor. */
function cloudfall(x: number, y: number, z: number, height: number, width: number) {
  const g = new THREE.PlaneGeometry(width, height, 8, 28);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / width;
    const v = p.getY(i) / height;
    p.setXYZ(i, p.getX(i) + Math.sin(v * 5.0 + u * 3.0) * 0.45 + v * 1.8, p.getY(i), Math.sin(v * 4.0 + u * 6.0) * 0.35);
  }
  g.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { ...atmosUniforms(), uTint: { value: new THREE.Color("#d8f4ff") } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWPos;
      void main(){
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWPos = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWPos;
      uniform vec3 uTint;
      ${NOISE_PARS}
      ${ATMOS_PARS}
      void main(){
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float fall = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
        float streak = texture2D(uNoise, vec2(vUv.x * 4.5, vUv.y * 2.2 - uTime * 0.42)).r;
        float fine = texture2D(uNoise, vec2(vUv.x * 15.0, vUv.y * 5.0 - uTime * 0.7)).g;
        float a = edge * fall * (0.44 + streak * 0.42 + fine * 0.18);
        vec3 c = uTint * (0.85 + streak * 0.55);
        gl_FragColor = vec4(atmos(c, vWPos), a);
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y - height / 2, z);
  return m;
}

/** A slender arch of cream stone and lanterns joining two islands. */
function lanternBridge(k: Kit, gl: Glows, pts: [number, number, number][]) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const stone = surf("#f1dfc4", 0.82);
  const gilt = surf("#e0ad5e", 0.35, 0.8);
  const steps = 22;
  const samples = curve.getSpacedPoints(steps);
  for (let i = 0; i < steps; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const len = a.distanceTo(b);
    const m = new THREE.Matrix4().lookAt(b, a, new THREE.Vector3(0, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5));
    k.within(m, () => {
      k.box(stone, 2.4, 0.38, len + 0.12, 0, 0, 0);
      for (const e of [-1.05, 1.05]) k.box(gilt, 0.08, 0.08, len + 0.12, e, 0.3, 0);
    });
    if (i % 4 === 2) {
      k.cyl(gilt, 0.05, 1.35, 0, a.x, a.y + 0.85, a.z, 6);
      k.sphere(S.lampGlass, 0.19, a.x, a.y + 1.6, a.z, 8);
      gl.add(a.x, a.y + 1.6, a.z, 2.6, "#ffd08c", 0.55, 0.04);
    }
  }
}

export function skyflower(): World {
  const group = new THREE.Group();
  const r = rng(1408);
  const gl = new Glows();
  const k = new Kit();
  const meadow = surf("#92b87a", 0.9);
  const blossom = surf("#c5a17a", 0.9);
  const rose = surf("#9c788e", 0.9);

  // The rails climb out of the city on pale arches above a floor of cloud
  group.add(trackBed(1358, END, { ballast: "#e5d2b4" }));
  group.add(viaduct(1358, 1588, {
    bay: 12, ground: () => CLOUD, stone: surf("#f1dfc4", 0.88), trim: surf("#fff0d8", 0.84), width: 4.2,
  }));
  group.add(asKit(sweep([[-3.1, -0.46], [3.1, -0.46]], 1358, END, 4, (_x, _k, c) => c.set("#f3e5ca")), blossom));

  const crowns: Item[] = [];
  const banks: Parameters<typeof mist>[0] = [];

  /** An island with drifting blossom trees, and optionally something wonderful on it. */
  const isle = (x: number, d: number, y: number, R: number, seed: number, top: Surf, dress?: (R: number) => void) => {
    const z = trackZ(x) + d;
    island(k, x, y, z, R, top, seed, dress);
    for (let i = 0; i < Math.round(R * 0.55); i++) {
      const a = r() * 6.28;
      const q = Math.sqrt(r()) * R * 0.78;
      crowns.push({ x: x + Math.cos(a) * q, y: y + 0.5, z: z + Math.sin(a) * q, sx: 1.6 + r() * 2.2, sy: 1.1 + r() * 1.3, sz: 1.6 + r() * 2.2, ry: r() * 6 });
    }
    banks.push({ x, y: y - R * 0.95, z, w: R * 1.2, h: 3 + r() * 1.5, a: 0.28 });
    return { x, y, z };
  };

  // The three sights of the valley, placed where the coach window looks
  const moon = isle(1438, 46, trackY(1438) - 1.5, 15, 3.1, blossom, (R) => {
    flower(k, gl, -2, 0.3, 2, 1.35, "#ffc4d8", "#fff0be", 0.4);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.4;
      k.tube(surf("#8aa875", 0.85), [[0, 0, 0], [Math.cos(a) * R * 0.5, -R * 0.35, Math.sin(a) * R * 0.5], [Math.cos(a) * R * 0.75, -R * 0.85, Math.sin(a) * R * 0.75]], 0.22, 12, 5);
    }
  });
  const fall = isle(1492, 78, trackY(1492) + 4.5, 18, 5.3, rose, (R) => {
    flower(k, gl, 6, 0.3, -4, 0.95, "#e9c8ff", "#ffe4a8", 1.3);
    flower(k, gl, -7, 0.3, 5, 0.78, "#ffd9b8", "#fff2c8", 2.2);
    k.sphere(surf("#c9efff", 0.25, 0, 2), 1.3, 0, 0.35, R * 0.78, 12);
    gl.add(0, 1.2, R * 0.78, 4.5, "#bdeaff", 0.5, 0.08);
  });
  const bridge = isle(1408, 30, trackY(1408) - 3.5, 11, 7.2, meadow);
  // Everything on the visitor's side stays well back from the camera corridor.
  isle(1372, -88, trackY(1372) - 5, 11, 9.4, meadow);
  isle(1382, 72, trackY(1382) + 3, 13, 11.6, blossom, () => flower(k, gl, 0, 0.3, 0, 0.85, "#ffd7e6", "#fff1c2", 0.9));
  isle(1468, -92, trackY(1468) - 7, 14, 13.8, rose, () => flower(k, gl, 2, 0.3, -2, 1.0, "#f6d0ff", "#ffe6b4", 1.7));
  isle(1528, 38, trackY(1528) - 2, 12, 15.1, meadow, () => flower(k, gl, -3, 0.3, 0, 0.9, "#ffcfd4", "#fff0bc", 2.5));
  isle(1556, -96, trackY(1556) - 4, 15, 17.5, blossom);
  isle(1572, 92, trackY(1572) + 6, 18, 19.9, rose, () => flower(k, gl, 0, 0.3, 0, 1.1, "#ffd2e2", "#fff2c8", 0.2));
  isle(1362, 28, trackY(1362) - 6, 9, 21.2, meadow);
  isle(1510, -86, trackY(1510) - 11, 9, 23.7, blossom);

  // Water spilling off the cloudfall island, and a smaller one nearby
  group.add(cloudfall(fall.x, fall.y + 0.4, fall.z + 14.0, fall.y - CLOUD + 2, 5.2));
  group.add(cloudfall(fall.x - 5, fall.y + 0.3, fall.z + 13.4, fall.y - CLOUD + 1, 2.0));
  banks.push({ x: fall.x + 1, y: CLOUD - 1, z: fall.z + 16, w: 12, h: 3.5, a: 0.36 });

  // Arched bridge from the near island to the moonpetal island
  lanternBridge(k, gl, [
    [bridge.x + 4, bridge.y + 0.5, bridge.z + 7],
    [lerp(bridge.x, moon.x, 0.5), lerp(bridge.y, moon.y, 0.5) + 5.5, lerp(bridge.z, moon.z, 0.5)],
    [moon.x - 6, moon.y + 0.5, moon.z - 8],
  ]);

  // Lanterns along the rails where the coach comes to rest
  for (let x = 1396; x <= 1504; x += 18) {
    const y = trackY(x);
    const z = trackZ(x) - 4.4;
    lampPost(k, gl, x, y, z, 3.1, "#ffd196", 0.85);
    banks.push({ x, y: CLOUD - 1, z: z - 26, w: 22, h: 3, a: 0.2 });
  }

  // Cloud floor stays well below the rails and clear of the camera corridor
  for (let i = 0; i < 22; i++) {
    const x = START + r() * (END - START);
    const z = trackZ(x) + (r() < 0.5 ? -1 : 1) * (28 + r() * 120);
    banks.push({ x, y: CLOUD - 2 + r() * 2, z, w: 24 + r() * 26, h: 3 + r() * 2, a: 0.28 });
  }

  group.add(instances(tuft(7, "#d998b4", "#ffe0e8", 6, 2), M.canopy, crowns));
  group.add(mist(banks, { tint: "#ffe9e2", drift: 1.2 }));
  group.add(k.mesh(M.kit), gl.mesh());
  group.add(birds(Array.from({ length: 22 }, () => ({
    x: START + r() * (END - START), y: trackY(1450) + 8 + r() * 22, z: trackZ(1450) + (r() - 0.5) * 140,
    r: 7 + r() * 15, s: 0.45 + r() * 0.45,
  })), "#ffe2e8"));
  group.add(motes({ count: 160, box: [90, 40, 90], velocity: [0.35, -0.16, 0.12], sway: 1.4, size: [0.025, 0.055], color: "#ffd2e4", color2: "#fff2c8", power: 1.4, blink: 0.35, soft: 0.6 }));

  return {
    group,
    span: [1353.01, END],
    ground: () => CLOUD,
    view: {
      eye: [1446, trackY(1446) + 3.2, trackZ(1446) - 26],
      look: [1464, trackY(1464) + 2.5, trackZ(1464) + 52],
      fov: 52,
      spots: [
        [moon.x, moon.y + 11, moon.z + 2],
        [fall.x, fall.y + 2.5, fall.z + 14],
        [lerp(bridge.x, moon.x, 0.5), lerp(bridge.y, moon.y, 0.5) + 6, lerp(bridge.z, moon.z, 0.5)],
      ],
    },
  };
}
