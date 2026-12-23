import * as THREE from "three";
import { ATMOS_PARS, NOISE_PARS, U, atmosUniforms } from "./glsl";
import { smooth } from "./math";

/** Everything that makes the air of a place feel like that place. */
const AIR = {
  overture: {
    top: "#050a1e", mid: "#0f2248", low: "#33527f", glow: "#7f9fd6", glowA: 0.2, glowB: 0.42,
    sun: [-0.83, 0.188, 0.49], sunColor: "#a9c3f2", sunInt: 1.9,
    hemiSky: "#4a6cae", hemiGround: "#16213a", hemi: 1.05,
    fog: "#223a66", haze: 0.0024, mist: 0.012, mistFall: 0.28, tint: 0.25,
    stars: 1, disc: 1.3, discSize: 0.047, discColor: "#f7ecd0",
    cloud: 0.42, cloudAmt: 0.5, cloudLit: "#6f8dc4", cloudDark: "#101d3c",
    env: 0.8, fill: 3.4, lamp: 1, exposure: 1.12, bloom: 1.05, sat: 1.05, contrast: 1.06,
    shadowTint: "#0a1430", lightTint: "#ffe9c4", vignette: 0.42, steamLit: "#a9bee6", steamDark: "#22345c",
  },
  alpine: {
    top: "#1d4a94", mid: "#7ea6da", low: "#ffc6a2", glow: "#ffb98a", glowA: 0.25, glowB: 0.3,
    sun: [0.62, 0.3, -0.6], sunColor: "#ffb67c", sunInt: 5.0,
    hemiSky: "#5c8ce0", hemiGround: "#7f9ad4", hemi: 0.78,
    fog: "#b4c4e8", haze: 0.0015, mist: 0.006, mistFall: 0.1, tint: 0.3,
    stars: 0.04, disc: 0, discSize: 0.03, discColor: "#fff2d8",
    cloud: 0.5, cloudAmt: 0.75, cloudLit: "#ffe0cc", cloudDark: "#8fa6cf",
    env: 0.95, fill: 0.35, lamp: 0.62, exposure: 0.74, bloom: 0.55, sat: 1.06, contrast: 1.09,
    shadowTint: "#1c3358", lightTint: "#fff1dc", vignette: 0.3, steamLit: "#ffeddd", steamDark: "#92a7cc",
  },
  tunnel: {
    top: "#050506", mid: "#070708", low: "#0a0908", glow: "#000000", glowA: 0, glowB: 0,
    sun: [0.1, 0.95, -0.2], sunColor: "#33405a", sunInt: 0.05,
    hemiSky: "#4a3c30", hemiGround: "#2a1a0e", hemi: 0.75,
    fog: "#0c0a09", haze: 0.0025, mist: 0, mistFall: 0.1, tint: 1,
    stars: 0, disc: 0, discSize: 0.03, discColor: "#ffffff",
    cloud: 0, cloudAmt: 0, cloudLit: "#000000", cloudDark: "#000000",
    env: 0.16, fill: 0.9, lamp: 1.2, exposure: 1.2, bloom: 1.2, sat: 1.05, contrast: 1.05,
    shadowTint: "#120c08", lightTint: "#ffdfb0", vignette: 0.55, steamLit: "#5b4a38", steamDark: "#1a1614",
  },
  forest: {
    top: "#05161b", mid: "#103840", low: "#3d8078", glow: "#9fe6b8", glowA: 0.22, glowB: 0.3,
    sun: [0.34, 0.62, 0.7], sunColor: "#a9e6c4", sunInt: 2.4,
    hemiSky: "#58a59c", hemiGround: "#1c3a2b", hemi: 1.25,
    fog: "#24606a", haze: 0.0062, mist: 0.018, mistFall: 0.16, tint: 0.66,
    stars: 0, disc: 0, discSize: 0.03, discColor: "#ffffff",
    cloud: 0, cloudAmt: 0, cloudLit: "#1c4a40", cloudDark: "#0a1f1b",
    env: 0.5, fill: 1.2, lamp: 1.1, exposure: 1.24, bloom: 1.15, sat: 0.98, contrast: 1.06,
    shadowTint: "#061a16", lightTint: "#f3ffd9", vignette: 0.46, steamLit: "#a8d8c2", steamDark: "#24483f",
  },
  coast: {
    top: "#1f4f97", mid: "#c48fa6", low: "#ffb066", glow: "#ff9a4a", glowA: 0.3, glowB: 0.62,
    sun: [0.2, 0.115, 0.97], sunColor: "#ffb570", sunInt: 4.6,
    hemiSky: "#8fa2e4", hemiGround: "#a08a86", hemi: 1.0,
    fog: "#e8b190", haze: 0.0011, mist: 0.004, mistFall: 0.12, tint: 0.15,
    stars: 0.05, disc: 3.0, discSize: 0.042, discColor: "#ffd08a",
    cloud: 0.56, cloudAmt: 0.85, cloudLit: "#ffc08a", cloudDark: "#8d7fa8",
    env: 0.95, fill: 1.3, lamp: 0.8, exposure: 0.74, bloom: 0.7, sat: 1.12, contrast: 1.08,
    shadowTint: "#2a2550", lightTint: "#fff0d2", vignette: 0.32, steamLit: "#ffdcb4", steamDark: "#a68fa8",
  },
  desert: {
    top: "#3b3170", mid: "#c4764f", low: "#ffb266", glow: "#ff9a4c", glowA: 0.34, glowB: 0.36,
    sun: [-0.3, 0.152, 0.94], sunColor: "#ffa05a", sunInt: 3.7,
    hemiSky: "#a892cc", hemiGround: "#b06a42", hemi: 0.95,
    fog: "#eba869", haze: 0.0019, mist: 0.009, mistFall: 0.14, tint: 0.3,
    stars: 0.35, disc: 1.7, discSize: 0.115, discColor: "#ffb45c",
    cloud: 0.4, cloudAmt: 0.55, cloudLit: "#ff9d66", cloudDark: "#7a4a66",
    env: 0.85, fill: 1.1, lamp: 0.85, exposure: 0.8, bloom: 0.72, sat: 1.0, contrast: 1.1,
    shadowTint: "#2c1838", lightTint: "#ffe9c2", vignette: 0.36, steamLit: "#ffd2a0", steamDark: "#9a6a72",
  },
  city: {
    top: "#040822", mid: "#12215a", low: "#4b4a96", glow: "#6f6ad8", glowA: 0.1, glowB: 0.2,
    sun: [-0.3, 0.55, 0.42], sunColor: "#8fa2ee", sunInt: 0.9,
    hemiSky: "#4666b8", hemiGround: "#3c3566", hemi: 1.0,
    fog: "#2c3f86", haze: 0.0052, mist: 0.007, mistFall: 0.12, tint: 0.35,
    stars: 0.65, disc: 0, discSize: 0.03, discColor: "#ffffff",
    cloud: 0.42, cloudAmt: 0.45, cloudLit: "#5a5aa4", cloudDark: "#14153c",
    env: 0.7, fill: 1.0, lamp: 1.1, exposure: 1.08, bloom: 0.95, sat: 1.08, contrast: 1.07,
    shadowTint: "#06102e", lightTint: "#ffe6c8", vignette: 0.42, steamLit: "#a79ad2", steamDark: "#2a2a5e",
  },
  veil: {
    top: "#33518c", mid: "#5f80b8", low: "#8ea8d4", glow: "#c4d4f2", glowA: 0.2, glowB: 0.2,
    sun: [-0.2, 0.4, -0.3], sunColor: "#c2d2f4", sunInt: 1.4,
    hemiSky: "#7f9bd2", hemiGround: "#5a6f9c", hemi: 1.2,
    fog: "#7c98c8", haze: 0.034, mist: 0.012, mistFall: 0.05, tint: 0.8,
    stars: 0, disc: 0, discSize: 0.04, discColor: "#ffffff",
    cloud: 0.4, cloudAmt: 0.25, cloudLit: "#c4d4f2", cloudDark: "#4a659c",
    env: 0.75, fill: 0.8, lamp: 1, exposure: 1.0, bloom: 0.85, sat: 1.03, contrast: 1.02,
    shadowTint: "#14264c", lightTint: "#fff0dc", vignette: 0.34, steamLit: "#c4d4f2", steamDark: "#4a659c",
  },
  flood: {
    top: "#d9a066", mid: "#f6c48a", low: "#ffe2ae", glow: "#fff0cc", glowA: 0.2, glowB: 0.2,
    sun: [0.25, 0.3, 0.92], sunColor: "#ffd9a0", sunInt: 3.2,
    hemiSky: "#ffdcae", hemiGround: "#c9a070", hemi: 1.4,
    fog: "#ffd49a", haze: 0.036, mist: 0.012, mistFall: 0.05, tint: 0.8,
    stars: 0, disc: 0, discSize: 0.04, discColor: "#ffffff",
    cloud: 0.4, cloudAmt: 0.25, cloudLit: "#fff0cc", cloudDark: "#c99a70",
    env: 0.75, fill: 0.8, lamp: 1, exposure: 0.95, bloom: 0.85, sat: 1.03, contrast: 1.02,
    shadowTint: "#40302c", lightTint: "#fff0dc", vignette: 0.34, steamLit: "#fff0cc", steamDark: "#c99a70",
  },
  dust: {
    top: "#b8603c", mid: "#e8985c", low: "#ffc382", glow: "#ffd09a", glowA: 0.2, glowB: 0.2,
    sun: [0, 0.2, 0.97], sunColor: "#ffb877", sunInt: 2.6,
    hemiSky: "#f0b48a", hemiGround: "#c98050", hemi: 1.3,
    fog: "#f2a566", haze: 0.036, mist: 0.012, mistFall: 0.05, tint: 0.8,
    stars: 0, disc: 0, discSize: 0.04, discColor: "#ffffff",
    cloud: 0.4, cloudAmt: 0.25, cloudLit: "#ffd09a", cloudDark: "#a86a56",
    env: 0.75, fill: 0.8, lamp: 1, exposure: 0.95, bloom: 0.85, sat: 1.03, contrast: 1.02,
    shadowTint: "#3a2030", lightTint: "#fff0dc", vignette: 0.34, steamLit: "#ffd09a", steamDark: "#a86a56",
  },
  dusk: {
    top: "#241a4a", mid: "#4f3070", low: "#7c4a80", glow: "#b98ac0", glowA: 0.2, glowB: 0.2,
    sun: [-0.3, 0.4, 0.6], sunColor: "#c7a0e0", sunInt: 1.2,
    hemiSky: "#8a6ab8", hemiGround: "#4a2f5c", hemi: 1.0,
    fog: "#54387a", haze: 0.034, mist: 0.012, mistFall: 0.05, tint: 0.8,
    stars: 0, disc: 0, discSize: 0.04, discColor: "#ffffff",
    cloud: 0.4, cloudAmt: 0.25, cloudLit: "#b98ac0", cloudDark: "#332456",
    env: 0.75, fill: 0.8, lamp: 1, exposure: 1.05, bloom: 0.85, sat: 1.03, contrast: 1.02,
    shadowTint: "#160f34", lightTint: "#fff0dc", vignette: 0.34, steamLit: "#b98ac0", steamDark: "#332456",
  },
  cloud: {
    top: "#6b6fae", mid: "#c5a2bd", low: "#e8bdb4", glow: "#ffd0a0", glowA: 0.3, glowB: 0.3,
    sun: [0.8, 0.2, 0.56], sunColor: "#ffd2ac", sunInt: 1.6,
    hemiSky: "#b7b2dc", hemiGround: "#c9a6b4", hemi: 1.3,
    fog: "#c3a8c6", haze: 0.05, mist: 0.04, mistFall: 0.02, tint: 0.75,
    stars: 0, disc: 0, discSize: 0.03, discColor: "#ffffff",
    cloud: 0.4, cloudAmt: 0.4, cloudLit: "#ffe0d0", cloudDark: "#a79ac4",
    env: 0.8, fill: 0.5, lamp: 1, exposure: 0.96, bloom: 0.8, sat: 1, contrast: 1,
    shadowTint: "#34305c", lightTint: "#fff0e0", vignette: 0.3, steamLit: "#ffe9dd", steamDark: "#a99cc2",
  },
  sky: {
    top: "#4a64c4", mid: "#d4a0c0", low: "#ffd2b4", glow: "#ffb492", glowA: 0.3, glowB: 0.4,
    sun: [0.74, 0.26, 0.62], sunColor: "#ffe0b8", sunInt: 2.6,
    hemiSky: "#e0c4ea", hemiGround: "#cfa4a4", hemi: 1.15,
    fog: "#f2c6c4", haze: 0.0026, mist: 0.014, mistFall: 0.04, tint: 0.22,
    stars: 0.16, disc: 1.6, discSize: 0.046, discColor: "#fff2dc",
    cloud: 0.55, cloudAmt: 0.7, cloudLit: "#ffe3d4", cloudDark: "#b398cc",
    env: 0.95, fill: 0.85, lamp: 0.9, exposure: 0.86, bloom: 0.95, sat: 1.1, contrast: 1.04,
    shadowTint: "#54447e", lightTint: "#fff1dc", vignette: 0.28, steamLit: "#ffe8dc", steamDark: "#b49bcb",
  },
  terminus: {
    top: "#2766c2", mid: "#c79fbe", low: "#ffcd9c", glow: "#ff9c62", glowA: 0.2, glowB: 0.5,
    sun: [0.86, 0.13, 0.5], sunColor: "#ffc27e", sunInt: 5.0,
    hemiSky: "#8ea6ea", hemiGround: "#c79aa0", hemi: 0.95,
    fog: "#ffceb0", haze: 0.0009, mist: 0.003, mistFall: 0.1, tint: 0.12,
    stars: 0.03, disc: 3, discSize: 0.05, discColor: "#fff0c4",
    cloud: 0.5, cloudAmt: 0.8, cloudLit: "#ffd3b6", cloudDark: "#a58fc0",
    env: 1, fill: 1.0, lamp: 0.8, exposure: 0.72, bloom: 0.8, sat: 1.12, contrast: 1.09,
    shadowTint: "#33305c", lightTint: "#fff3d8", vignette: 0.28, steamLit: "#fff0dc", steamDark: "#b9a4c0",
  },
};

export type AirName = keyof typeof AIR;
type Raw = (typeof AIR)["overture"];

const COLORS = [
  "top", "mid", "low", "glow", "sunColor", "hemiSky", "hemiGround", "fog", "discColor",
  "cloudLit", "cloudDark", "shadowTint", "lightTint", "steamLit", "steamDark",
] as const;
const NUMBERS = [
  "glowA", "glowB", "sunInt", "hemi", "haze", "mist", "mistFall", "tint", "stars", "disc", "discSize",
  "cloud", "cloudAmt", "env", "fill", "lamp", "exposure", "bloom", "sat", "contrast", "vignette",
] as const;

export type Air = Record<(typeof COLORS)[number], THREE.Color> &
  Record<(typeof NUMBERS)[number], number> & { sun: THREE.Vector3 };

const parse = (raw: Raw): Air => {
  const a = { sun: new THREE.Vector3(...(raw.sun as [number, number, number])).normalize() } as Air;
  for (const k of COLORS) a[k] = new THREE.Color(raw[k]);
  for (const k of NUMBERS) a[k] = raw[k];
  return a;
};

const PRESETS = Object.fromEntries(Object.entries(AIR).map(([k, v]) => [k, parse(v as Raw)])) as Record<AirName, Air>;

/** The day unrolls along the line: moonlight, dawn, green shade, sunset, dusk, midnight, sunrise. */
const LINE: [number, AirName][] = [
  [86, "overture"], [114, "veil"], [130, "veil"], [160, "alpine"], [344, "alpine"], [357, "tunnel"], [386, "tunnel"],
  [404, "forest"], [570, "forest"], [592, "flood"], [602, "flood"], [634, "coast"], [826, "coast"], [846, "dust"],
  [858, "dust"], [888, "desert"], [1054, "desert"], [1080, "dusk"], [1096, "dusk"], [1124, "city"], [1290, "city"],
  [1332, "sky"], [1550, "sky"],
  [1582, "cloud"], [1606, "cloud"], [1652, "terminus"],
];

export const air = parse(AIR.overture as Raw);

function mix(a: Air, b: Air, t: number) {
  for (const k of COLORS) air[k].lerpColors(a[k], b[k], t);
  for (const k of NUMBERS) air[k] = a[k] + (b[k] - a[k]) * t;
  air.sun.lerpVectors(a.sun, b.sun, t).normalize();
}

/** Blend the air for a place on the line. Returns the dominant preset. */
export function breathe(x: number): AirName {
  let i = 0;
  while (i < LINE.length - 1 && LINE[i + 1][0] <= x) i++;
  if (i === LINE.length - 1 || x <= LINE[0][0]) {
    const n = LINE[x <= LINE[0][0] ? 0 : LINE.length - 1][1];
    mix(PRESETS[n], PRESETS[n], 0);
    return n;
  }
  const t = smooth(LINE[i][0], LINE[i + 1][0], x);
  mix(PRESETS[LINE[i][1]], PRESETS[LINE[i + 1][1]], t);
  return LINE[t < 0.5 ? i : i + 1][1];
}

export const useAir = (name: AirName) => mix(PRESETS[name], PRESETS[name], 0);

const S = {
  uDisc: { value: new THREE.Vector4() },
  uDiscColor: { value: new THREE.Color() },
  uStars: { value: 1 },
  uCloud: { value: new THREE.Vector4() },
  uCloudLit: { value: new THREE.Color() },
  uCloudDark: { value: new THREE.Color() },
};

/** Push the current air into the shared shader uniforms. */
export function applyAir(groundY: number) {
  U.uSkyTop.value.copy(air.top);
  U.uSkyMid.value.copy(air.mid);
  U.uSkyLow.value.copy(air.low);
  U.uGlowColor.value.copy(air.glow);
  U.uGlow.value.set(air.glowA, air.glowB);
  U.uSunDir.value.copy(air.sun);
  U.uSunColor.value.copy(air.sunColor);
  U.uFogColor.value.copy(air.fog);
  U.uFog.value.set(air.haze, air.mist, air.mistFall, air.tint);
  U.uFogBase.value = groundY;
  U.uLamp.value = air.lamp;
  S.uDisc.value.set(air.discSize, air.disc, air.stars > 0.9 ? 1 : 0, 0);
  S.uDiscColor.value.copy(air.discColor);
  S.uStars.value = air.stars;
  S.uCloud.value.set(air.cloud, air.cloudAmt, 0.16, 0);
  S.uCloudLit.value.copy(air.cloudLit);
  S.uCloudDark.value.copy(air.cloudDark);
}

export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { ...atmosUniforms(), ...S },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vDir = w.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec4 uDisc, uCloud;
      uniform vec3 uDiscColor, uCloudLit, uCloudDark;
      uniform float uStars;
      ${NOISE_PARS}
      ${ATMOS_PARS}
      float stars(vec3 rd, float scale, float keep){
        vec2 uv = vec2(atan(rd.z, rd.x), asin(clamp(rd.y, -1.0, 1.0))) * scale;
        vec2 id = floor(uv);
        vec2 f = fract(uv) - 0.5;
        float r = hash12(id);
        vec2 o = (vec2(hash12(id + 3.1), hash12(id + 7.7)) - 0.5) * 0.7;
        vec2 d = (f - o) * vec2(max(cos(asin(clamp(rd.y, -1.0, 1.0))), 0.2), 1.0);
        float b = (r - keep) / (1.0 - keep);
        return step(keep, r) * smoothstep(0.02 + 0.09 * b, 0.0, length(d)) * (0.35 + b * b * 1.6)
          * (0.72 + 0.28 * sin(uTime * (1.0 + r * 2.0) + r * 90.0));
      }
      void main(){
        vec3 rd = normalize(vDir);
        vec3 c = skyBase(rd);
        float up = smoothstep(0.0, 0.16, rd.y);

        if(uStars > 0.01){
          float band = exp(-pow((dot(rd, normalize(vec3(0.42, 0.62, 0.66))) - 0.42) * 4.2, 2.0));
          float dust = texture2D(uNoise, rd.xz * 0.9 + rd.y * 0.4).r;
          float s = stars(rd, 62.0, 0.80) + stars(rd + 0.37, 118.0, 0.86 - band * 0.18) * 0.6;
          c += vec3(0.86, 0.90, 1.0) * s * uStars * up * 1.5;
          c += vec3(0.30, 0.40, 0.72) * band * smoothstep(0.38, 0.78, dust) * uStars * up * 0.20;
        }

        float ang = acos(clamp(dot(rd, uSunDir), -1.0, 1.0));
        if(uDisc.y > 0.01){
          vec3 r = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
          vec3 u = cross(r, uSunDir);
          vec2 m = vec2(dot(rd, r), dot(rd, u)) / uDisc.x;
          float maria = smoothstep(0.44, 0.60, texture2D(uNoise, m * 0.085 + 0.31).r) * 0.75 + smoothstep(0.5, 0.62, texture2D(uNoise, m * 0.24 + 0.7).g) * 0.35;
          float disc = smoothstep(uDisc.x, uDisc.x * 0.95, ang);
          float cool = uDisc.z;
          float shade = mix(mix(1.0, 0.62, smoothstep(0.5, -1.0, m.y)), (0.78 + 0.22 * sqrt(max(1.0 - dot(m, m), 0.0))) * (1.0 - 0.42 * maria), cool);
          c = mix(c, uDiscColor * uDisc.y * shade, disc * 0.96);
          c += uDiscColor * uDisc.y * 0.05 * exp(-ang / (uDisc.x * 1.6));
        }

        if(uCloud.y > 0.01){
          vec2 cp = rd.xz / max(rd.y + 0.14, 0.06) * uCloud.z;
          cp.x *= 0.62;
          float t = uTime * 0.0016;
          float n = texture2D(uNoise, cp + vec2(t, 0.0)).r * 0.62 + texture2D(uNoise, cp * 2.7 - vec2(t * 1.7, t)).g * 0.38;
          float n2 = texture2D(uNoise, cp + vec2(t, 0.0) + uSunDir.xz * 0.035).r;
          float m = smoothstep(1.0 - uCloud.x, 1.28 - uCloud.x, n) * uCloud.y * smoothstep(0.015, 0.13, rd.y) * smoothstep(1.0, 0.35, rd.y);
          vec3 cc = mix(uCloudDark, uCloudLit, clamp(0.55 + (n - n2) * 3.4 + rd.y * 0.2, 0.0, 1.0));
          cc += uGlowColor * pow(max(dot(rd, uSunDir), 0.0), 9.0) * 0.75;
          c = mix(c, cc, m);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(780, 40, 24), mat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  return sky;
}

/** Reflections for each preset: its own sky, plus softboxes that shape the brass. */
export function bakeReflections(renderer: THREE.WebGLRenderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const scene = new THREE.Scene();
  const sky = makeSky();
  sky.scale.setScalar(0.06);
  scene.add(sky);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(46, 24).rotateX(-Math.PI / 2).translate(0, -3, 0),
    new THREE.MeshBasicMaterial(),
  );
  scene.add(ground);
  const strip = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  for (const [w, h, x, y, z] of [
    [26, 3, 0, 15, -20], [26, 2, 0, 20, 14], [5, 12, 24, 7, -8], [5, 12, -24, 7, 8],
  ]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), strip);
    p.position.set(x, y, z);
    p.lookAt(0, 1, 0);
    scene.add(p);
  }
  const out = {} as Record<AirName, THREE.Texture>;
  for (const name of Object.keys(PRESETS) as AirName[]) {
    useAir(name);
    applyAir(0);
    ground.material.color.copy(air.hemiGround).multiplyScalar(0.35 * air.hemi);
    strip.color.copy(air.sunColor).lerp(air.hemiSky, 0.35).multiplyScalar(0.9 + air.sunInt * 0.5);
    out[name] = pm.fromScene(scene, 0.03, 0.1, 100, { size: 128 }).texture;
  }
  pm.dispose();
  return out;
}
