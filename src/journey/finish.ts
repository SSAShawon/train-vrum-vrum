import * as THREE from "three";
import { BlendFunction, Effect } from "postprocessing";
import { air } from "./atmosphere";

/**
 * The film stock: tone curve, split toning, vignette and grain, folded into one
 * pass so the finish costs almost nothing.
 */
export class FilmEffect extends Effect {
  constructor() {
    super(
      "FilmEffect",
      /* glsl */ `
      uniform vec4 uTone;     // exposure, saturation, contrast, vignette
      uniform vec3 uShadow, uLight;
      uniform vec4 uVeil;     // colour, amount
      uniform float uGrain;
      uniform float uClock;

      vec3 curve(vec3 x){
        // Fitted ACES (Hill), slightly relaxed so whites roll off like film.
        const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        vec3 v = A * x;
        v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
        return clamp(B * v, 0.0, 1.0);
      }
      float grain(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec2 c = uv - 0.5;
        vec3 col = max(inputColor.rgb, 0.0) * uTone.x * 1.25;
        col = curve(col);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = mix(vec3(l), col, uTone.y);
        col += uShadow * (1.0 - smoothstep(0.0, 0.34, l)) * 0.32;
        col *= mix(vec3(1.0), uLight * 1.06, smoothstep(0.35, 1.0, l) * 0.6);
        col = (col - 0.18) * uTone.z + 0.18;
        float v = smoothstep(0.34, 0.92, length(c * vec2(1.0, 0.86)));
        col *= 1.0 - v * uTone.w * 1.25;
        col += (grain(uv * resolution + fract(uClock) * 311.0) - 0.5) * uGrain * (1.0 - l * 0.6);
        col = mix(col, uVeil.rgb, uVeil.a);
        outputColor = vec4(max(col, 0.0), 1.0);
      }`,
      {
        blendFunction: BlendFunction.SRC,
        uniforms: new Map<string, THREE.Uniform>([
          ["uTone", new THREE.Uniform(new THREE.Vector4(1, 1, 1, 0.3))],
          ["uShadow", new THREE.Uniform(new THREE.Color())],
          ["uLight", new THREE.Uniform(new THREE.Color())],
          ["uVeil", new THREE.Uniform(new THREE.Vector4(0, 0, 0, 0))],
          ["uGrain", new THREE.Uniform(0.009)],
          ["uClock", new THREE.Uniform(0)],
        ]),
      },
    );
  }

  sync(clock: number, veil: THREE.Color, amount: number) {
    const u = this.uniforms;
    (u.get("uTone")!.value as THREE.Vector4).set(air.exposure, air.sat, air.contrast, air.vignette);
    (u.get("uShadow")!.value as THREE.Color).copy(air.shadowTint);
    (u.get("uLight")!.value as THREE.Color).copy(air.lightTint);
    (u.get("uVeil")!.value as THREE.Vector4).set(veil.r, veil.g, veil.b, amount);
    u.get("uClock")!.value = clock;
  }
}
