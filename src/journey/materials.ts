import * as THREE from "three";
import { ATMOS_PARS, NOISE_PARS, TRAIN_LIGHT_PARS, U, atmosUniforms, trainLightUniforms } from "./glsl";

interface SurfaceOptions {
  /** Read metalness, roughness and glow from the `surf` vertex attribute. */
  kit?: boolean;
  physical?: boolean;
  /** Procedural ground detail: scale, colour variation, bump. */
  ground?: { scale: number; tint: number; bump: number; ripples?: number; sparkle?: number; strata?: number };
  /** Gentle movement in the wind, growing with height above the plant's base. */
  sway?: number;
  /** Lit windows drawn on the walls, for the city. */
  tower?: boolean;
  /** How strongly the train's windows light this surface. */
  trainLight?: number;
  /** Light passing through leaves and petals. */
  translucent?: number;
  params?: THREE.MeshPhysicalMaterialParameters;
}

export function surface(o: SurfaceOptions = {}) {
  const params: THREE.MeshPhysicalMaterialParameters = { vertexColors: true, roughness: 0.85, metalness: 0, ...o.params };
  const mat = o.physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  const glow = o.trainLight ?? 1;
  const f = (n: number) => n.toFixed(4);

  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, atmosUniforms(), glow > 0 ? trainLightUniforms() : {}, { uLamp: U.uLamp });

    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWPos;
        uniform float uTime;
        ${o.kit ? "attribute vec3 surf; varying vec3 vSurf;" : ""}
        ${o.tower ? "attribute float aSeed; varying float vSeed;" : ""}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        ${o.kit ? "vSurf = surf;" : ""}
        ${o.tower ? "vSeed = aSeed;" : ""}
        ${
          o.sway
            ? `{
          vec3 base = vec3(0.0);
          #ifdef USE_INSTANCING
            base = instanceMatrix[3].xyz;
          #endif
          float w = max(transformed.y, 0.0) * ${f(o.sway)};
          transformed.x += sin(uTime * 1.1 + base.x * 0.31 + base.z * 0.17) * w;
          transformed.z += cos(uTime * 0.83 + base.x * 0.23 + base.z * 0.29) * w * 0.7;
        }`
            : ""
        }`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          vec4 wp4 = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp4 = instanceMatrix * wp4;
          #endif
          vWPos = (modelMatrix * wp4).xyz;
        }`,
      );

    let fs = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWPos;
        uniform float uLamp;
        ${o.kit ? "varying vec3 vSurf;" : ""}
        ${o.tower ? "varying float vSeed;" : ""}
        ${NOISE_PARS}
        ${ATMOS_PARS}
        ${glow > 0 ? TRAIN_LIGHT_PARS : ""}`,
      )
      .replace("#include <fog_fragment>", "gl_FragColor.rgb = atmos(gl_FragColor.rgb, vWPos);");

    if (o.kit) {
      fs = fs
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * vSurf.y;")
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurf.x;");
      if (o.physical)
        fs = fs.replace(
          "#include <lights_physical_fragment>",
          "#include <lights_physical_fragment>\nmaterial.clearcoat *= smoothstep(0.58, 0.48, vSurf.y) * (1.0 - vSurf.x);",
        );
    }

    if (o.ground) {
      const g = o.ground;
      fs = fs
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          vec3 faceN = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
          float steep = smoothstep(0.45, 0.85, 1.0 - abs(faceN.y));
          vec2 guv = mix(vWPos.xz, vec2(vWPos.x + vWPos.z, vWPos.y * ${f(g.strata ? 1 + g.strata * 5 : 1)}), steep) * ${f(g.scale)};
          float gn = texture2D(uNoise, guv).r * 0.6 + texture2D(uNoise, guv * 5.3).g * 0.4;
          diffuseColor.rgb *= 1.0 + (gn - 0.5) * ${f(g.tint)} * (1.0 + steep);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          {
            vec3 wn = inverseTransformDirection(normal, viewMatrix);
            float near = 1.0 - smoothstep(20.0, 110.0, length(vWPos - cameraPosition));
            vec2 buv = guv * 3.1;
            float e = 0.006;
            float b0 = texture2D(uNoise, buv).g + texture2D(uNoise, buv * 0.37).r;
            float bx = texture2D(uNoise, buv + vec2(e, 0.0)).g + texture2D(uNoise, buv * 0.37 + vec2(e, 0.0)).r;
            float bz = texture2D(uNoise, buv + vec2(0.0, e)).g + texture2D(uNoise, buv * 0.37 + vec2(0.0, e)).r;
            vec3 bump = vec3(bx - b0, 0.0, bz - b0) * ${f(g.bump)} * (0.35 + 0.65 * near);
            ${
              g.ripples
                ? `{
              float warp = texture2D(uNoise, vWPos.xz * 0.013).r * 34.0;
              float ph = vWPos.x * 2.1 + vWPos.z * 5.4 + warp;
              bump.xz += vec2(2.1, 5.4) * cos(ph) * ${f(g.ripples)} * near * (1.0 - steep);
            }`
                : ""
            }
            wn = normalize(wn - bump);
            normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
          }`,
        );
    }

    let emissive = "#include <emissivemap_fragment>\n";
    if (o.kit) emissive += "totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * uLamp;\n";
    if (glow > 0)
      emissive += `{
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        totalEmissiveRadiance += diffuseColor.rgb * trainLight(vWPos, wn) * ${f(glow)};
      }\n`;
    if (o.translucent)
      emissive += `{
        vec3 vd = normalize(vWPos - cameraPosition);
        totalEmissiveRadiance += diffuseColor.rgb * uGlowColor * pow(clamp(dot(vd, uSunDir), 0.0, 1.0), 3.0) * ${f(o.translucent)};
      }\n`;
    if (o.ground?.sparkle)
      emissive += `{
        vec2 sp = floor(vWPos.xz * 16.0);
        float tw = hash12(sp);
        float near2 = 1.0 - smoothstep(6.0, 34.0, length(vWPos - cameraPosition));
        float fl = smoothstep(0.985, 1.0, sin(tw * 90.0 + dot(normalize(vWPos - cameraPosition), vec3(41.0, 27.0, 33.0)) * 3.0));
        totalEmissiveRadiance += vec3(1.0, 0.93, 0.85) * step(0.93, tw) * fl * near2 * ${f(o.ground.sparkle)};
      }\n`;
    if (o.tower)
      emissive += `{
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        float wall = step(abs(wn.y), 0.5);
        vec2 g = (abs(wn.x) > abs(wn.z) ? vec2(vWPos.z, vWPos.y) : vec2(vWPos.x, vWPos.y)) / vec2(0.62, 0.98);
        vec2 fw = fwidth(g);
        float detail = 1.0 - smoothstep(0.35, 0.95, max(fw.x, fw.y));
        vec2 id = floor(g);
        vec2 fr = fract(g);
        float r1 = hash12(id + vSeed * 91.7);
        float r2 = hash12(vec2(id.y, vSeed * 37.0));
        float lit = step(0.70 - 0.34 * step(0.80, r2), r1);
        float pane = smoothstep(0.10, 0.18, fr.x) * smoothstep(0.90, 0.82, fr.x) * smoothstep(0.20, 0.28, fr.y) * smoothstep(0.80, 0.72, fr.y);
        vec3 warm = mix(vec3(1.0, 0.55, 0.20), vec3(1.0, 0.78, 0.48), fract(r1 * 7.3));
        vec3 cool = mix(vec3(0.30, 0.75, 0.95), vec3(0.95, 0.42, 0.62), step(0.5, fract(r1 * 13.7)));
        vec3 wc = mix(warm, cool, step(0.91, fract(r1 * 23.1 + vSeed)));
        float amt = mix(0.085, lit * pane * (0.25 + 1.3 * fract(r1 * 31.0)), detail);
        totalEmissiveRadiance += wc * wall * amt * 1.05;
      }\n`;
    fs = fs.replace("#include <emissivemap_fragment>", emissive);

    sh.fragmentShader = fs;
  };

  const key = JSON.stringify([o.kit, o.physical, o.ground, o.sway, o.tower, glow, o.translucent]);
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Materials reused by every world. */
export const M = {
  /** Painted, metal and glowing objects: houses, lamps, stations, signals. */
  kit: surface({ kit: true, params: { roughness: 1 } }),
  /** Lacquered carriage paint. */
  train: surface({
    kit: true,
    physical: true,
    trainLight: 0,
    params: { roughness: 1, clearcoat: 0.85, clearcoatRoughness: 0.16, envMapIntensity: 1.15 },
  }),
  leaf: surface({ sway: 0.012, translucent: 0.5, params: { roughness: 0.92 } }),
  /** Massed foliage, broken up so it reads as leaves rather than clay. */
  canopy: surface({ sway: 0.012, translucent: 0.6, ground: { scale: 0.42, tint: 1.5, bump: 3.2 }, params: { roughness: 0.95 } }),
  /** Vertex-coloured matter with nothing special about it. */
  plain: surface({ params: { roughness: 0.9 } }),
  rock: surface({ ground: { scale: 0.09, tint: 0.5, bump: 0.5, strata: 0.6 }, params: { roughness: 0.95 } }),
};
