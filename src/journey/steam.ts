import * as THREE from "three";
import { ATMOS_PARS, NOISE_PARS, atmosUniforms } from "./glsl";
import { air } from "./atmosphere";

const MAX = 260;

/**
 * Steam as soft lit volumes. Each puff shades itself as a sphere, so it takes
 * moonlight on one side and firelight on the other.
 */
export class Steam {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private p = new Float32Array(MAX * 4);
  private q = new Float32Array(MAX * 4);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private age = new Float32Array(MAX).fill(99);
  private size = new Float32Array(MAX);
  private grow = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private next = 0;
  private aP: THREE.InstancedBufferAttribute;
  private aQ: THREE.InstancedBufferAttribute;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position);
    this.aP = new THREE.InstancedBufferAttribute(this.p, 4).setUsage(THREE.DynamicDrawUsage);
    this.aQ = new THREE.InstancedBufferAttribute(this.q, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aP", this.aP);
    g.setAttribute("aQ", this.aQ);
    g.instanceCount = MAX;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        ...atmosUniforms(),
        uLit: { value: new THREE.Color() },
        uDark: { value: new THREE.Color() },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aP, aQ;
        varying vec2 vQ;
        varying vec4 vI;
        varying vec3 vWPos, vR, vU, vF;
        void main(){
          vQ = position.xy;
          vI = aQ;
          vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vF = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          float a = aQ.y * 6.28 + aQ.w * (aQ.y - 0.5) * 0.7;
          vec2 r = vec2(position.x * cos(a) - position.y * sin(a), position.x * sin(a) + position.y * cos(a));
          vWPos = aP.xyz + (vR * r.x + vU * r.y) * aP.w;
          gl_Position = aQ.x <= 0.001 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(vWPos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLit, uDark;
        varying vec2 vQ;
        varying vec4 vI;
        varying vec3 vWPos, vR, vU, vF;
        ${NOISE_PARS}
        ${ATMOS_PARS}
        void main(){
          float r2 = dot(vQ, vQ);
          if(r2 > 1.0) discard;
          vec2 uv = vQ * 0.17 + vI.y * vec2(3.7, 7.1);
          float n = texture2D(uNoise, uv + vI.w * 0.012).r;
          float n2 = texture2D(uNoise, uv * 2.6 - vI.w * 0.02).g;
          float d = 1.0 - sqrt(r2) - (n - 0.5) * 1.1 - (n2 - 0.5) * 0.55;
          float a = smoothstep(0.02, 0.72, d) * smoothstep(1.0, 0.72, r2);
          vec2 w = vQ + vec2(n - 0.5, n2 - 0.5) * 1.3;
          vec3 nrm = normalize(vR * w.x + vU * w.y + vF * sqrt(max(1.0 - r2, 0.05)));
          float l = clamp(dot(nrm, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
          vec3 c = mix(uDark, uLit, smoothstep(0.12, 0.9, l * 0.85 + d * 0.18));
          vec3 vd = normalize(vWPos - cameraPosition);
          c += uGlowColor * pow(max(dot(vd, uSunDir), 0.0), 7.0) * (1.0 - a * 0.6) * 0.8;
          c += vec3(1.0, 0.46, 0.14) * vI.z * (0.6 - nrm.y * 0.5);
          gl_FragColor = vec4(atmos(c, vWPos), a * vI.x);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }

  emit(
    pos: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    grow: number,
    life: number,
    alpha: number,
    warm = 0,
  ) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.p[i * 4] = pos.x;
    this.p[i * 4 + 1] = pos.y;
    this.p[i * 4 + 2] = pos.z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.size[i] = size;
    this.grow[i] = grow;
    this.life[i] = life;
    this.age[i] = 0;
    this.alpha[i] = alpha;
    this.q[i * 4 + 1] = Math.random();
    this.q[i * 4 + 2] = warm;
  }

  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      const a = (this.age[i] += dt);
      if (a > this.life[i]) {
        this.q[i * 4] = 0;
        continue;
      }
      const t = a / this.life[i];
      const drag = Math.exp(-1.25 * dt);
      this.vel[i * 3] = this.vel[i * 3] * drag - 0.25 * dt;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag + 0.55 * dt;
      this.vel[i * 3 + 2] = this.vel[i * 3 + 2] * drag + 0.3 * dt;
      this.p[i * 4] += this.vel[i * 3] * dt;
      this.p[i * 4 + 1] += this.vel[i * 3 + 1] * dt;
      this.p[i * 4 + 2] += this.vel[i * 3 + 2] * dt;
      this.p[i * 4 + 3] = this.size[i] + this.grow[i] * Math.sqrt(t);
      this.q[i * 4] = this.alpha[i] * Math.min(1, t * 9) * Math.pow(1 - t, 1.35);
      this.q[i * 4 + 3] = a;
    }
    this.aP.needsUpdate = true;
    this.aQ.needsUpdate = true;
    this.mesh.material.uniforms.uLit.value.copy(air.steamLit);
    this.mesh.material.uniforms.uDark.value.copy(air.steamDark);
  }
}
