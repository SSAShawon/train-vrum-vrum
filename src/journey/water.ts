import * as THREE from "three";
import { ATMOS_PARS, NOISE_PARS, U, atmosUniforms } from "./glsl";

/** Objects on this layer are left out of reflections. */
export const NO_MIRROR = 1;

const _q = new THREE.Vector4();
const _clip = new THREE.Vector4();
const _plane = new THREE.Plane();
const _n = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _t = new THREE.Vector3();

/** A true planar reflection, used where the train crosses still water. */
export class Mirror {
  readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
  readonly matrix = new THREE.Matrix4();
  readonly on = { value: 0 };
  private cam = new THREE.PerspectiveCamera();

  resize(w: number, h: number) {
    this.target.setSize(Math.max(4, Math.round(w)), Math.max(4, Math.round(h)));
  }

  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, level: number) {
    const v = this.cam;
    camera.updateMatrixWorld();
    _p.setFromMatrixPosition(camera.matrixWorld);
    if (_p.y <= level + 0.02) return;
    _t.set(0, 0, -1).transformDirection(camera.matrixWorld);
    v.position.set(_p.x, 2 * level - _p.y, _p.z);
    v.up.set(0, 1, 0).transformDirection(camera.matrixWorld).reflect(_n);
    _t.y *= -1;
    v.lookAt(_t.add(v.position));
    v.near = camera.near;
    v.far = camera.far;
    v.updateMatrixWorld();
    v.projectionMatrix.copy(camera.projectionMatrix);
    this.matrix
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(v.projectionMatrix)
      .multiply(v.matrixWorldInverse);

    // Tilt the near plane onto the water so nothing below the surface leaks in.
    _plane.setFromNormalAndCoplanarPoint(_n, _t.set(0, level - 0.04, 0)).applyMatrix4(v.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const e = v.projectionMatrix.elements;
    _q.set((Math.sign(_clip.x) + e[8]) / e[0], (Math.sign(_clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    e[2] = _clip.x;
    e[6] = _clip.y;
    e[10] = _clip.z + 1;
    e[14] = _clip.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();

    const auto = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(this.target);
    gl.clear();
    gl.render(scene, v);
    gl.setRenderTarget(null);
    gl.shadowMap.autoUpdate = auto;
  }
}

const VERT = /* glsl */ `
  varying vec3 vWPos;
  void main(){
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWPos = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/** Still water: a dark mirror with the faintest breath of wind on it. */
export function stillWater(
  mirror: Mirror,
  o: { level: number; x0: number; x1: number; z0: number; z1: number; deep: string; shallow: string; ripple: number; gleam: string },
) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...atmosUniforms(),
      uMirror: { value: mirror.target.texture },
      uMirrorMat: { value: mirror.matrix },
      uMirrorOn: mirror.on,
      uDeep: { value: new THREE.Color(o.deep) },
      uShallow: { value: new THREE.Color(o.shallow) },
      uGleam: { value: new THREE.Color(o.gleam) },
      uRipple: { value: o.ripple },
    },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      varying vec3 vWPos;
      uniform sampler2D uMirror;
      uniform mat4 uMirrorMat;
      uniform vec3 uDeep, uShallow, uGleam;
      uniform float uRipple, uMirrorOn;
      ${NOISE_PARS}
      ${ATMOS_PARS}
      void main(){
        vec2 p = vWPos.xz;
        float dist = length(vWPos - cameraPosition);
        vec3 V = (cameraPosition - vWPos) / dist;
        vec2 a = texture2D(uNoise, p * 0.019 + uTime * vec2(0.0042, 0.0029)).rg - 0.5;
        vec2 b = texture2D(uNoise, p * vec2(0.11, 0.17) - uTime * vec2(0.010, -0.007)).gr - 0.5;
        float calm = smoothstep(0.36, 0.62, texture2D(uNoise, p * 0.006 + uTime * 0.0012).a);
        vec2 g = (a * 0.7 + b * 0.55) * uRipple * (0.3 + 0.7 * calm);
        float fres = 0.22 + 0.78 * pow(1.0 - clamp(V.y, 0.0, 1.0), 2.6);
        vec4 q = uMirrorMat * vec4(vWPos, 1.0);
        vec2 uv = q.xy / q.w + g * vec2(0.55, 1.6) * (0.35 + 10.0 / (dist + 10.0));
        vec3 R = reflect(-V, normalize(vec3(g.x * 2.0, 1.0, g.y * 2.0)));
        R.y = abs(R.y);
        vec3 sky = skyBase(R);
        vec3 refl = mix(sky, texture2D(uMirror, clamp(uv, 0.002, 0.998)).rgb, uMirrorOn);
        vec3 base = mix(uDeep, uShallow, pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0) * 0.6);
        vec3 c = mix(base, refl, fres * 0.94);
        float gl = pow(clamp(dot(R, uSunDir), 0.0, 1.0), 240.0);
        float sp = smoothstep(0.60, 0.80, texture2D(uNoise, p * vec2(0.9, 1.5) + uTime * vec2(0.03, 0.05)).g);
        sp *= smoothstep(0.42, 0.62, texture2D(uNoise, p * 0.09 - uTime * 0.01).r);
        c += uGleam * (gl * 0.22 + sp * pow(clamp(dot(R, uSunDir), 0.0, 1.0), 70.0) * 0.55);
        gl_FragColor = vec4(atmos(c, vWPos), 1.0);
      }`,
  });
  const g = new THREE.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0).rotateX(-Math.PI / 2);
  g.translate((o.x0 + o.x1) / 2, o.level, (o.z0 + o.z1) / 2);
  const m = new THREE.Mesh(g, mat);
  m.layers.set(NO_MIRROR);
  return m;
}

/** Open sea: turquoise over sand, darker with depth, foam where it meets rock. */
export function openSea(o: {
  level: number; x0: number; x1: number; z0: number; z1: number; nx: number; nz: number;
  depth: (x: number, z: number) => number;
}) {
  const g = new THREE.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0, o.nx, o.nz).rotateX(-Math.PI / 2);
  g.translate((o.x0 + o.x1) / 2, o.level, (o.z0 + o.z1) / 2);
  const P = g.attributes.position;
  const d = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) d[i] = o.depth(P.getX(i), P.getZ(i));
  g.setAttribute("aDepth", new THREE.BufferAttribute(d, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...atmosUniforms(), uSunColor: U.uSunColor },
    vertexShader: /* glsl */ `
      attribute float aDepth;
      varying vec3 vWPos;
      varying float vD;
      uniform float uTime;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        float sw = smoothstep(0.5, 8.0, aDepth);
        w.y += (sin(w.x * 0.11 + uTime * 0.7) * 0.22 + sin(w.z * 0.17 - uTime * 0.9 + w.x * 0.05) * 0.2) * sw;
        vWPos = w.xyz;
        vD = aDepth;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWPos;
      varying float vD;
      uniform vec3 uSunColor;
      ${NOISE_PARS}
      ${ATMOS_PARS}
      void main(){
        vec2 p = vWPos.xz;
        float dist = length(vWPos - cameraPosition);
        vec3 V = (cameraPosition - vWPos) / dist;
        vec2 t1 = p * vec2(0.028, 0.045) + uTime * vec2(0.010, 0.013);
        vec2 t2 = p * vec2(0.095, 0.15) - uTime * vec2(0.017, -0.012);
        float far = smoothstep(40.0, 260.0, dist);
        vec2 g = ((texture2D(uNoise, t1).rg - 0.5) * 0.55 + (texture2D(uNoise, t2).gr - 0.5) * 0.42 * (1.0 - far * 0.6));
        vec3 N = normalize(vec3(g.x, 1.0, g.y));
        float dep = clamp(vD / 15.0, 0.0, 1.0);
        vec3 body = mix(vec3(0.16, 0.86, 0.80), vec3(0.01, 0.42, 0.50), smoothstep(0.02, 0.42, dep));
        body = mix(body, vec3(0.012, 0.13, 0.25), smoothstep(0.35, 1.0, dep));
        body += vec3(0.02, 0.10, 0.08) * (g.x + g.y);
        vec3 R = reflect(-V, N);
        R.y = abs(R.y) + 0.02;
        vec3 sky = skyBase(normalize(R));
        float fres = 0.03 + 0.52 * pow(1.0 - clamp(dot(V, N), 0.0, 1.0), 3.6);
        vec3 c = mix(body, sky, fres);
        float s = clamp(dot(normalize(R), uSunDir), 0.0, 1.0);
        float sp = texture2D(uNoise, p * vec2(0.17, 0.34) + uTime * vec2(0.02, 0.03)).g;
        c += uSunColor * (pow(s, 150.0) * 1.7 + pow(s, 22.0) * smoothstep(0.58, 0.72, sp) * 1.1);
        float edge = texture2D(uNoise, p * 0.12 + uTime * 0.012).r;
        float swell = sin(vD * 2.1 - uTime * 0.9 + edge * 5.0) * 0.5 + 0.5;
        float foam = smoothstep(1.5, 0.1, vD + (edge - 0.5) * 2.4) + smoothstep(0.86, 1.0, swell) * smoothstep(3.6, 0.4, vD) * smoothstep(0.42, 0.6, edge);
        c = mix(c, vec3(1.0, 0.90, 0.80) * (0.75 + 0.3 * uSunColor.r), clamp(foam, 0.0, 1.0) * 0.85);
        gl_FragColor = vec4(atmos(c, vWPos), 1.0);
      }`,
  });
  return new THREE.Mesh(g, mat);
}

/** A frozen lake: blue ice, old fractures, drifted snow. */
export function ice(o: { level: number; x0: number; x1: number; z0: number; z1: number }) {
  const g = new THREE.PlaneGeometry(o.x1 - o.x0, o.z1 - o.z0).rotateX(-Math.PI / 2);
  g.translate((o.x0 + o.x1) / 2, o.level, (o.z0 + o.z1) / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...atmosUniforms(), uSunColor: U.uSunColor },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
      varying vec3 vWPos;
      uniform vec3 uSunColor;
      ${NOISE_PARS}
      ${ATMOS_PARS}
      void main(){
        vec2 p = vWPos.xz;
        vec3 V = normalize(cameraPosition - vWPos);
        float warp = texture2D(uNoise, p * 0.02).r;
        float c1 = texture2D(uNoise, p * 0.011 + warp * 0.10).b;
        float c2 = texture2D(uNoise, p * 0.037 + warp * 0.16 + 0.4).b;
        float crack = smoothstep(0.05, 0.0, c1) + smoothstep(0.045, 0.0, c2) * 0.45;
        float cloud = texture2D(uNoise, p * 0.016 + 0.2).r;
        vec3 c = mix(vec3(0.16, 0.36, 0.56), vec3(0.40, 0.62, 0.78), smoothstep(0.3, 0.72, cloud));
        c = mix(c, vec3(0.86, 0.94, 1.0), clamp(crack, 0.0, 1.0) * 0.55);
        vec3 N = normalize(vec3((cloud - 0.5) * 0.06, 1.0, (warp - 0.5) * 0.06));
        vec3 R = reflect(-V, N);
        float fres = 0.12 + 0.72 * pow(1.0 - clamp(V.y, 0.0, 1.0), 2.4);
        c = mix(c, skyBase(normalize(vec3(R.x, abs(R.y) + 0.02, R.z))), fres);
        float drift = smoothstep(0.50, 0.70, texture2D(uNoise, p * vec2(0.010, 0.019) + 0.7).r + (texture2D(uNoise, p * 0.08).g - 0.5) * 0.22);
        c = mix(c, vec3(0.80, 0.86, 0.97) * (0.62 + 0.4 * uSunColor), drift * 0.9);
        gl_FragColor = vec4(atmos(c, vWPos), 1.0);
      }`,
  });
  return new THREE.Mesh(g, mat);
}

/** Falling or running water. `uv.y` runs with the flow, `uv.x` across it. */
export function flowing(g: THREE.BufferGeometry, o: { speed: number; stretch: [number, number]; body: string; foam: string; opacity: number; fall?: boolean }) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      ...atmosUniforms(),
      uBody: { value: new THREE.Color(o.body) },
      uFoam: { value: new THREE.Color(o.foam) },
      uK: { value: new THREE.Vector4(o.speed, o.stretch[0], o.stretch[1], o.opacity) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWPos;
      varying vec2 vU;
      void main(){
        vU = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWPos = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWPos;
      varying vec2 vU;
      uniform vec3 uBody, uFoam;
      uniform vec4 uK;
      ${NOISE_PARS}
      ${ATMOS_PARS}
      void main(){
        vec2 q = vec2(vU.x * uK.y, vU.y * uK.z);
        float a = texture2D(uNoise, q * vec2(1.0, 0.35) + vec2(0.0, uTime * uK.x)).r;
        float b = texture2D(uNoise, q * vec2(2.3, 0.6) + vec2(0.3, uTime * uK.x * 1.6)).g;
        float s = smoothstep(0.42, 0.74, a * 0.6 + b * 0.48);
        float edge = smoothstep(0.0, 0.16, vU.x + (a - 0.5) * 0.12) * smoothstep(1.0, 0.84, vU.x + (b - 0.5) * 0.12);
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 c = mix(uBody, uFoam, s);
        ${o.fall ? "c = mix(c, uFoam, smoothstep(0.75, 1.0, vU.y) * 0.5 + smoothstep(0.08, 0.0, vU.y) * 0.4);" : "c = mix(c, skyBase(reflect(-V, vec3(0.0, 1.0, 0.0))), 0.35);"}
        gl_FragColor = vec4(atmos(c, vWPos), edge * mix(uK.w, 1.0, s * 0.7));
      }`,
  });
  const m = new THREE.Mesh(g, mat);
  m.renderOrder = 3;
  return m;
}
