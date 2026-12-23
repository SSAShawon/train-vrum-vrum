import * as THREE from "three";
import { rng } from "./math";

/** Tileable noise, packed RGBA: broad fbm, fine fbm, cells, very broad fbm. */
function noiseTexture() {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  const table = new Float32Array(4096 * 2);
  const r = rng(4242);
  for (let i = 0; i < 4096; i++) {
    const a = r() * Math.PI * 2;
    table[i * 2] = Math.cos(a);
    table[i * 2 + 1] = Math.sin(a);
  }
  const h = (x: number, y: number, s: number) =>
    ((Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(s + 1, 2147483647)) >>> 7) & 4095;
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (x: number, y: number, per: number, s: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const dot = (ix: number, iy: number, dx: number, dy: number) => {
      const k = h(((ix % per) + per) % per, ((iy % per) + per) % per, s) * 2;
      return table[k] * dx + table[k + 1] * dy;
    };
    const u = f(fx);
    const v = f(fy);
    const a = dot(xi, yi, fx, fy);
    const b = dot(xi + 1, yi, fx - 1, fy);
    const c = dot(xi, yi + 1, fx, fy - 1);
    const d = dot(xi + 1, yi + 1, fx - 1, fy - 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
  const fbm = (x: number, y: number, per: number, oct: number, s: number) => {
    let sum = 0;
    let amp = 0.7;
    for (let o = 0; o < oct; o++) {
      const p = per << o;
      sum += amp * perlin(x * p, y * p, p, s + o);
      amp *= 0.5;
    }
    return sum * 0.72 + 0.5;
  };
  const cells = 9;
  const px: number[] = [];
  for (let i = 0; i < cells * cells * 2; i++) px.push(r());
  const worley = (x: number, y: number) => {
    x *= cells;
    y *= cells;
    let d1 = 9;
    let d2 = 9;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const k = ((((cy + j) % cells) + cells) % cells) * cells + ((((cx + i) % cells) + cells) % cells);
        const dx = cx + i + px[k * 2] - x;
        const dy = cy + j + px[k * 2 + 1] - y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) d2 = d;
      }
    return d2 - d1;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      const i = (y * n + x) * 4;
      data[i] = Math.max(0, Math.min(255, fbm(u, v, 4, 5, 1) * 255));
      data[i + 1] = Math.max(0, Math.min(255, fbm(u, v, 11, 4, 9) * 255));
      data[i + 2] = Math.max(0, Math.min(255, worley(u, v) * 255));
      data[i + 3] = Math.max(0, Math.min(255, fbm(u, v, 2, 3, 23) * 255));
    }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
const col = (c: string) => ({ value: new THREE.Color(c) });

/** One set of uniforms, shared by reference by every material in the world. */
export const U = {
  uTime: { value: 0 },
  uNoise: { value: noiseTexture() as THREE.Texture },
  uSkyTop: col("#000"),
  uSkyMid: col("#000"),
  uSkyLow: col("#000"),
  uGlowColor: col("#000"),
  uGlow: { value: new THREE.Vector2() },
  uSunDir: v3(0, 1, 0),
  uSunColor: col("#fff"),
  uFogColor: col("#000"),
  /** density, ground-fog density, ground-fog falloff, tint toward uFogColor */
  uFog: { value: new THREE.Vector4(0.003, 0.01, 0.1, 0) },
  uFogBase: { value: 0 },
  uLamp: { value: 1 },
  uCar: { value: Array.from({ length: 7 }, () => new THREE.Vector4()) },
  uCarDir: { value: Array.from({ length: 7 }, () => new THREE.Vector3(1, 0, 0)) },
  uCarTint: col("#ffb35c"),
};

export type Uniforms = Record<string, THREE.IUniform>;

export const NOISE_PARS = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

/**
 * Sky gradient and aerial haze. Distant objects dissolve into the exact colour
 * of the sky behind them, which is what makes the world feel deep.
 */
export const ATMOS_PARS = /* glsl */ `
uniform vec3 uSkyTop, uSkyMid, uSkyLow, uGlowColor, uSunDir, uFogColor;
uniform vec2 uGlow;
uniform vec4 uFog;
uniform float uFogBase;
vec3 skyBase(vec3 rd){
  float h = max(rd.y, -0.04);
  vec3 c = mix(uSkyLow, uSkyMid, smoothstep(0.0, 0.24, h));
  c = mix(c, uSkyTop, smoothstep(0.10, 0.72, h));
  float sd = clamp(dot(rd, uSunDir), 0.0, 1.0);
  return c + uGlowColor * (pow(sd, 5.0) * uGlow.x + pow(sd, 42.0) * uGlow.y);
}
float hazeAmount(vec3 wp){
  vec3 v = wp - cameraPosition;
  float t = length(v);
  float ry = v.y / max(t, 1e-3);
  float k = uFog.z;
  float ky = k * ry;
  float integ = abs(ky) < 1e-4 ? t : (1.0 - exp(-clamp(t * ky, -8.0, 40.0))) / ky;
  float low = uFog.y * exp(-k * max(cameraPosition.y - uFogBase, -4.0)) * integ;
  return 1.0 - exp(-(t * uFog.x + max(low, 0.0)));
}
vec3 hazeColor(vec3 wp){
  vec3 rd = normalize(wp - cameraPosition);
  vec3 c = skyBase(normalize(vec3(rd.x, max(rd.y * 0.45, 0.0) + 0.012, rd.z)));
  return mix(c, uFogColor, uFog.w);
}
vec3 atmos(vec3 col, vec3 wp){ return mix(col, hazeColor(wp), hazeAmount(wp)); }
`;

/** Each lit coach behaves like a strip light, so passing windows warm the land. */
export const TRAIN_LIGHT_PARS = /* glsl */ `
uniform vec4 uCar[7];
uniform vec3 uCarDir[7];
uniform vec3 uCarTint;
vec3 trainLight(vec3 p, vec3 n){
  float sum = 0.0;
  for(int i = 0; i < 7; i++){
    vec3 c = uCar[i].xyz;
    vec3 l = c + uCarDir[i] * clamp(dot(p - c, uCarDir[i]), -4.3, 4.3) - p;
    float d2 = dot(l, l);
    float nl = max(dot(n, l * inversesqrt(d2 + 1e-3)), 0.0) * 0.85 + 0.15;
    sum += uCar[i].w * nl / (1.0 + d2 * 0.30 + d2 * d2 * 0.004);
  }
  return uCarTint * sum;
}
`;

export const atmosUniforms = (): Uniforms => ({
  uTime: U.uTime,
  uNoise: U.uNoise,
  uSkyTop: U.uSkyTop,
  uSkyMid: U.uSkyMid,
  uSkyLow: U.uSkyLow,
  uGlowColor: U.uGlowColor,
  uGlow: U.uGlow,
  uSunDir: U.uSunDir,
  uFogColor: U.uFogColor,
  uFog: U.uFog,
  uFogBase: U.uFogBase,
});

export const trainLightUniforms = (): Uniforms => ({
  uCar: U.uCar,
  uCarDir: U.uCarDir,
  uCarTint: U.uCarTint,
});
