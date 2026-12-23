import gsap from "gsap";
import { BloomEffect, DepthOfFieldEffect, EffectComposer, EffectPass, RenderPass } from "postprocessing";
import * as THREE from "three";
import { air, applyAir, bakeReflections, breathe, makeSky, type AirName } from "./atmosphere";
import { FilmEffect } from "./finish";
import { U } from "./glsl";
import { Lettering } from "./lettering";
import { M } from "./materials";
import { clamp, damp, lerp, monotone, smooth } from "./math";
import type { World } from "./scenery";
import { LENGTH, SHOTS, STOPS, type Shot } from "./shots";
import { Sound } from "./sound";
import { Steam } from "./steam";
import { frameAtX, makeFrame, sOfX, trackY } from "./track";
import { Train } from "./train";
import { Mirror, NO_MIRROR } from "./water";
import { alpine } from "./worlds/alpine";
import { city } from "./worlds/city";
import { coast } from "./worlds/coast";
import { desert } from "./worlds/desert";
import { forest } from "./worlds/forest";
import { skyflower } from "./worlds/skyflower";
import { overture, type Signal } from "./worlds/overture";
import { terminus } from "./worlds/terminus";
import { tunnel } from "./worlds/tunnel";

const FIELDS = ["x", "a", "az", "el", "d", "y", "fx", "fov", "u", "v", "pd", "pv"] as const;
type Field = (typeof FIELDS)[number];

const curves = Object.fromEntries(
  FIELDS.map((k) => {
    const pick = (s: Shot) => s[k] ?? (k === "pd" ? 1.2 : k === "fov" ? 36 : k === "pv" ? (s.v ?? 0) : 0);
    return [k, monotone(SHOTS.map((s) => s.t), SHOTS.map(pick))];
  }),
) as Record<Field, (t: number) => number>;

/** Where one world gives way to the next. */
const BORDERS = [124, 372, 600, 851, 1088, 1353, 1593];
const DEG = Math.PI / 180;
const WHITE = new THREE.Color("#fff");
const UP = new THREE.Vector3(0, 1, 0);
const _f = makeFrame();
const _pivot = new THREE.Vector3();
const _off = new THREE.Vector3();
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _look = new THREE.Vector3();

interface Tier {
  pixel: number;
  dof: boolean;
  mirror: number;
  shadow: number;
}

/** Picture settings, richest first. The stage steps down if frames run late. */
const DESK: Tier[] = [
  { pixel: 1.35, dof: true, mirror: 0.45, shadow: 2048 },
  { pixel: 1.15, dof: true, mirror: 0.4, shadow: 1024 },
  { pixel: 1.0, dof: false, mirror: 0.35, shadow: 1024 },
  { pixel: 0.8, dof: false, mirror: 0.25, shadow: 1024 },
];
const HAND: Tier[] = [
  { pixel: 1.5, dof: false, mirror: 0.35, shadow: 1024 },
  { pixel: 1.25, dof: false, mirror: 0.3, shadow: 1024 },
  { pixel: 1.0, dof: false, mirror: 0.25, shadow: 1024 },
];

export interface Tour {
  i: number;
  /** 0 beside the train, 1 at the threshold. */
  k: number;
  out: boolean;
  dolly: number;
  yaw: number;
  pitch: number;
  toYaw: number;
  toPitch: number;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(35, 1, 0.3, 1100);
  readonly sound = new Sound();
  train!: Train;
  worlds: World[] = [];
  signal!: Signal;
  /** Scroll position in screens, already smoothed by the scroll driver. */
  beat = 0;
  /** 0 when the curtain lifts, 1 once the opening move has settled. */
  intro = 0;
  pointer = new THREE.Vector2();
  calm = false;
  cleared = false;
  eager = 0;
  tour: Tour | null = null;
  veil = { amount: 0, color: new THREE.Color("#ffe9c2") };
  /** Called after every frame, once the camera has settled for that frame. */
  onFrame: (() => void) | null = null;
  /** Called if the browser loses the WebGL context, so the page can recover. */
  onLost: (() => void) | null = null;
  private lost = false;
  adaptive = true;

  private pose = {} as Record<Field, number>;
  private composer!: EffectComposer;
  private dof!: DepthOfFieldEffect;
  private dofPass!: EffectPass;
  private bloom!: BloomEffect;
  private film = new FilmEffect();
  private mirror = new Mirror();
  private steam!: Steam;
  private sky!: THREE.Mesh;
  private sun = new THREE.DirectionalLight("#fff", 1);
  private fill = new THREE.DirectionalLight("#fff", 1);
  private hemi = new THREE.HemisphereLight("#fff", "#000", 1);
  private head = new THREE.SpotLight("#ffc27a", 220, 70, 0.34, 0.75, 1.6);
  private lamp = new THREE.PointLight("#ffb163", 0, 13, 1.7);
  private env!: Record<AirName, THREE.Texture>;
  private envName: AirName | null = null;
  private clock = 0;
  private drift = new THREE.Vector2();
  private near = { value: 6 };
  private farMax = { value: 0.6 };
  private arm = 0;
  private tiers = DESK;
  private tier = 0;
  private trial = 0;
  private late = 0;
  private count = 0;
  private raf = 0;
  private last = 0;
  private ray = new THREE.Raycaster();
  private dead = false;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor("#050a1e", 1);
    this.camera.near = 0.4;
    this.camera.far = 2600;
    this.camera.layers.enable(NO_MIRROR);
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    if (small || window.matchMedia("(pointer: coarse)").matches) this.tiers = HAND;
  }

  /* ---------------------------------------------------------------- building */

  /** Build the world piece by piece, letting the page breathe between pieces. */
  async build(step: (done: number, of: number) => void) {
    const rest = () => new Promise<void>((r) => setTimeout(r, 16));
    const add = (w: World) => {
      this.worlds.push(w);
      this.scene.add(w.group);
      return w;
    };
    let letters: Lettering;
    const jobs: (() => void | Promise<unknown>)[] = [
      () => {
        this.env = bakeReflections(this.renderer);
        this.sky = makeSky();
        this.steam = new Steam();
        this.scene.add(this.sky, this.steam.mesh, this.hemi, this.sun, this.sun.target, this.fill, this.fill.target, this.head, this.lamp);
        this.sun.castShadow = true;
        this.sun.shadow.bias = -0.0004;
        this.sun.shadow.normalBias = 0.05;
      },
      () => {
        letters = new Lettering();
        this.train = new Train(letters);
        this.scene.add(this.train.group);
        this.train.headTarget.add(this.head.target);
      },
      () => {
        const w = overture(this.mirror);
        this.signal = w.signal;
        add(w);
      },
      () => void add(alpine()),
      () => void add(tunnel()),
      () => void add(forest()),
      () => void add(coast()),
      () => void add(desert()),
      () => void add(city(this.mirror)),
      () => void add(skyflower()),
      () => void add(terminus(letters)),
      () => {
        this.compose();
        this.read();
        this.air();
        for (const w of this.worlds) w.group.visible = true;
        return this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
      },
      // Visit each place once at thumbnail size, so nothing stutters on arrival.
      ...[0, 4.5, 6.2, 8.4, 12.2, 15.8, 19.4, 22.9, 24.5, 26.7, 27.9].map((b) => () => {
        this.composer.setSize(96, 54, false);
        this.beat = b;
        this.frame(0);
      }),
    ];
    for (let i = 0; i < jobs.length; i++) {
      if (this.dead) return;
      await jobs[i]();
      step(i + 1, jobs.length);
      await rest();
    }
    // Put everything back as it was before the tour of inspection.
    this.beat = 0;
    this.cleared = false;
    this.arm = 0;
    for (const c of this.train.coaches) c.open = c.wake = c.want = c.wakeTo = 0;
    this.resize();
  }

  private compose() {
    // Multisampled HalfFloat targets are unsupported on many GPUs and can blank
    // the whole canvas; fall back to 8-bit buffers when float colour isn't available.
    const gl = this.renderer.getContext();
    const floatOk = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: floatOk ? THREE.HalfFloatType : THREE.UnsignedByteType,
      multisampling: 0,
    });
    this.dof = new DepthOfFieldEffect(this.camera, { focusDistance: 10, focusRange: 10, bokehScale: 3, resolutionScale: 0.5 });
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.35, intensity: 1, radius: 0.72 });

    // Separate near and far focus, and leave the sky sharp: stars should be points.
    const coc = this.dof.cocMaterial;
    coc.uniforms.uNear = this.near;
    coc.uniforms.uFarMax = this.farMax;
    coc.fragmentShader = coc.fragmentShader.replace(
      /void main\(\)\{[\s\S]*$/,
      `uniform float uNear, uFarMax;
      void main(){
        float depth = readDepth(vUv);
        float sd = -getViewZ(depth) - focusDistance;
        gl_FragColor.rg = vec2(smoothstep(0.0, uNear, -sd), smoothstep(0.0, focusRange, sd) * uFarMax * step(depth, 0.99999));
      }`,
    );
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.dofPass = new EffectPass(this.camera, this.dof);
    this.composer.addPass(this.dofPass);
    this.composer.addPass(new EffectPass(this.camera, this.bloom, this.film));
    this.settle();
  }

  private settle() {
    const t = this.tiers[this.tier];
    this.dofPass.enabled = t.dof;
    if (this.sun.shadow.mapSize.x !== t.shadow) {
      this.sun.shadow.mapSize.set(t.shadow, t.shadow);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const t = this.tiers[this.tier];
    const pixel = Math.min(window.devicePixelRatio || 1, t.pixel);
    this.renderer.setPixelRatio(pixel);
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h, false);
    this.mirror.resize(w * pixel * t.mirror, h * pixel * t.mirror);
    this.camera.aspect = w / h;
  }

  /* ----------------------------------------------------------------- running */

  run() {
    this.last = performance.now();
    const loop = (now: number) => {
      if (this.dead) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min((now - this.last) / 1000, 0.1);
      this.last = now;
      this.frame(dt);
      if (this.adaptive) this.watch(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Step the picture down a tier when frames keep arriving late. */
  private watch(dt: number) {
    if (dt >= 0.1 || document.hidden) return;
    this.count++;
    if (this.count <= 12) return;
    this.late += dt;
    if (this.count < 90) return;
    const mean = this.late / (this.count - 12);
    this.count = 0;
    this.late = 0;
    if (this.trial && mean > this.trial * 0.88) {
      // Lighter settings did not help, so the screen itself is the limit.
      this.tier--;
      this.adaptive = false;
    } else if (mean > 1 / 40 && this.tier < this.tiers.length - 1) {
      this.trial = mean;
      this.tier++;
    } else {
      this.trial = 0;
      return;
    }
    this.settle();
    this.resize();
  }

  private read() {
    for (const k of FIELDS) this.pose[k] = curves[k](this.beat);
  }

  private air() {
    const name = breathe(this.pose.x);
    applyAir(trackY(this.pose.x) - 1);
    this.sun.color.copy(air.sunColor);
    this.sun.intensity = air.sunInt;
    this.hemi.color.copy(air.hemiSky);
    this.hemi.groundColor.copy(air.hemiGround);
    this.hemi.intensity = air.hemi;
    this.scene.environmentIntensity = air.env;
    // A soft light from beside the camera, as a film crew would hang one.
    this.fill.color.copy(air.hemiSky).lerp(air.sunColor, 0.7).lerp(WHITE, 0.35);
    this.fill.intensity = air.fill;
    M.train.envMapIntensity = air.env * 1.5;
    if (name !== this.envName) {
      this.envName = name;
      this.scene.environment = this.env[name];
      M.train.envMap = this.env[name];
    }
  }

  frame(dt: number) {
    if (this.renderer.getContext().isContextLost()) {
      if (!this.lost) {
        this.lost = true;
        this.onLost?.();
      }
      return;
    }
    this.clock += dt;
    U.uTime.value = this.clock;
    this.read();
    const p = this.pose;
    const cam = this.camera;
    const wide = smooth(0.7, 1.45, cam.aspect);

    frameAtX(p.x, _f);
    const s = sOfX(p.x) + p.a;
    const speed = dt > 0 ? Math.abs(s - this.train.s) / dt : 0;
    this.air();

    let level: number | undefined;
    for (const w of this.worlds) {
      w.group.visible = p.x >= w.span[0] && p.x <= w.span[1];
      if (w.group.visible && w.mirror !== undefined) level = w.mirror;
    }

    /* Camera: orbit the subject, then slide the frame around it. */
    const ease = 1 - Math.pow(1 - this.intro, 3);
    const k = this.calm ? 0 : 1;
    this.drift.x = damp(this.drift.x, this.pointer.x, 2.2, dt);
    this.drift.y = damp(this.drift.y, this.pointer.y, 2.2, dt);
    const az = (p.az + this.drift.x * 3.4 * k + Math.sin(this.clock * 0.13) * 0.5 * k + (1 - ease) * 10) * DEG;
    const el = (p.el - this.drift.y * 1.6 * k + Math.sin(this.clock * 0.17 + 1) * 0.22 * k + (1 - ease) * 9) * DEG;
    const d = p.d * lerp(p.pd, 1, wide) * (1 + (1 - ease) * 1.3);
    _pivot.copy(_f.pos).addScaledVector(_f.fwd, p.fx);
    _pivot.y += p.y;
    _off
      .copy(_f.near)
      .multiplyScalar(Math.cos(az) * Math.cos(el))
      .addScaledVector(_v.set(_f.fwd.x, 0, _f.fwd.z).normalize(), Math.sin(az) * Math.cos(el));
    _off.y += Math.sin(el);
    cam.position.copy(_pivot).addScaledVector(_off, d);
    for (const w of this.worlds)
      if (w.group.visible) cam.position.y = Math.max(cam.position.y, w.ground(cam.position.x, cam.position.z) + 0.9);

    let u = p.u * wide;
    let v = lerp(p.pv, p.v, wide);
    let fov = p.fov + (1 - wide) * 13;
    let focus = d;
    let reach = clamp(d * 1.5, 16, 78);
    _look.copy(_pivot);
    this.farMax.value = 0.6;

    const t = this.tour;
    if (t && !t.out) {
      // Walk up to the door and through it.
      this.train.doorway(t.i, _a, -7, 2.25);
      this.train.doorway(t.i, _b, -0.2, 2.0);
      const q = t.k;
      cam.position.multiplyScalar((1 - q) * (1 - q)).addScaledVector(_a, 2 * q * (1 - q)).addScaledVector(_b, q * q);
      this.train.doorway(t.i, _v, 4, 1.95);
      _look.lerp(_v, smooth(0, 0.7, q));
      u *= 1 - q;
      v *= 1 - q;
      fov = lerp(fov, 50, q);
      focus = Math.max(1.5, cam.position.distanceTo(_v) - 3);
    } else if (t) {
      const view = this.worlds.find((w) => w.group.visible && w.view)?.view;
      if (view) {
        t.yaw = damp(t.yaw, t.toYaw, 5, dt);
        t.pitch = damp(t.pitch, t.toPitch, 5, dt);
        _a.fromArray(view.eye);
        _v.fromArray(view.look).sub(_a);
        const len = _v.length();
        const flat = Math.hypot(_v.x, _v.z);
        const yaw = Math.atan2(_v.x, _v.z) + (t.yaw - this.drift.x * 1.6 * k + Math.sin(this.clock * 0.09) * 0.6 * k) * DEG;
        const pitch = Math.atan2(_v.y, flat) + (t.pitch - this.drift.y * 1.2 * k) * DEG;
        _v.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
        cam.position.copy(_a).addScaledVector(_v, -t.dolly * 14);
        cam.position.y += t.dolly * 2;
        _look.copy(cam.position).addScaledVector(_v, len);
        u = v = 0;
        fov = (view.fov ?? 45) + (1 - wide) * 16;
        focus = 46;
        reach = 78;
        this.farMax.value = 0.14;
        _pivot.copy(cam.position).addScaledVector(_v, 44);
      }
    }
    cam.up.copy(UP);
    cam.lookAt(_look);
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -u;
    cam.projectionMatrix.elements[9] = -v;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();

    /* Coaches wake as the film reaches them. */
    this.lamp.distance = 13;
    this.train.coaches.forEach((c, i) => {
      const st = STOPS[i];
      c.wakeTo = this.beat > st.from && this.beat < st.to + 0.25 ? 1 : 0;
      c.want = (this.beat > st.open && this.beat < st.to) || t?.i === i ? 1 : 0;
      if (c.wakeTo) {
        this.train.doorway(i, this.lamp.position, -1.5, 2.1);
        this.lamp.intensity = 26 * c.open;
      }
    });
    if (this.beat < 3) {
      // Lantern light on the engine while it waits, warm against the moon.
      this.lamp.position.set(3.4, 4.6, -6.4).applyMatrix4(this.train.loco.group.matrix);
      this.lamp.intensity = 150 * (1 - smooth(1.4, 2.2, this.beat));
      this.lamp.distance = 20;
    } else if (this.beat > 22.4) {
      this.lamp.intensity = 0;
    }

    this.train.update(s, dt, cam, this.steam, 1, this.beat < 0.4 || this.beat > 24);
    this.train.loco.group.updateMatrixWorld(true);
    this.head.position.setFromMatrixPosition(this.train.headlamp.matrixWorld);
    const dim = clamp(1.25 - air.sunInt * 0.2, 0.25, 1);
    this.head.intensity = 220 * dim;
    this.train.cone.material.uniforms.uPower.value = dim;
    this.steam.update(dt);
    this.sound.update(s, speed, BORDERS.filter((x) => p.x > x).length);

    for (const w of this.worlds) {
      if (!w.group.visible) continue;
      w.update?.(this.clock, dt, p.x);
      if (w.smoke && dt > 0)
        for (const at of w.smoke)
          if (Math.random() < dt * 0.8) this.steam.emit(at, 0.25, 0.7, 0.1, 0.16, 1.5, 5, 0.32);
    }

    if (this.beat > 0.12) this.cleared = true;
    this.arm = damp(this.arm, this.cleared ? 1 : this.eager * 0.2, this.cleared ? 5 : 9, dt);
    this.signal.arm.rotation.x = this.arm * 0.82;
    this.signal.red.visible = this.arm < 0.55;
    this.signal.green.visible = this.arm >= 0.55;

    /* Light follows the subject. */
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -reach;
    sc.right = sc.top = reach;
    sc.near = 1;
    sc.far = 280;
    sc.updateProjectionMatrix();
    this.sun.target.position.copy(_pivot);
    this.sun.position.copy(_pivot).addScaledVector(air.sun, 140);
    this.fill.target.position.copy(_pivot);
    _v.set(-1, 0.62, 0.55).applyQuaternion(cam.quaternion);
    this.fill.position.copy(_pivot).addScaledVector(_v, 40);
    this.sky.position.copy(cam.position);
    this.scene.updateMatrixWorld();

    this.mirror.on.value = level === undefined ? 0 : 1;
    if (level !== undefined) this.mirror.render(this.renderer, this.scene, cam, level);

    const coc = this.dof.cocMaterial;
    coc.focusDistance = focus + 1.5;
    coc.focusRange = focus * 2.6 + 14;
    this.near.value = focus * 0.62;
    this.bloom.intensity = air.bloom;
    this.film.sync(this.clock, this.veil.color, this.veil.amount);
    this.composer.render(dt);
    this.onFrame?.();
  }

  /* ------------------------------------------------------------- interaction */

  /** Screen position of a point in the world, or null when it is out of view. */
  project(at: THREE.Vector3 | [number, number, number], out: { x: number; y: number }) {
    if (Array.isArray(at)) _v.fromArray(at);
    else _v.copy(at);
    _v.project(this.camera);
    if (_v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.05) return false;
    out.x = (_v.x * 0.5 + 0.5) * window.innerWidth;
    out.y = (-_v.y * 0.5 + 0.5) * window.innerHeight;
    return true;
  }

  doorPoint(i: number, out: { x: number; y: number }) {
    this.train.doorway(i, _a, -1.3, 1.02);
    return this.project(_a, out);
  }

  /** The coach under the pointer, or -1. */
  pick(x: number, y: number) {
    if (this.tour || !this.train) return -1;
    this.ray.setFromCamera(_mouse.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1), this.camera);
    const hit = this.ray.intersectObjects(this.train.coaches.map((c) => c.hit), false)[0];
    return hit && hit.distance < 90 ? (hit.object.userData.coach as number) : -1;
  }

  spots() {
    return this.worlds.find((w) => w.group.visible && w.view)?.view?.spots ?? [];
  }

  /** Through the door, and out into the world on the other side. */
  enter(i: number) {
    if (this.tour) return null;
    const t: Tour = (this.tour = { i, k: 0, out: false, dolly: 1, yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 });
    const q = this.calm ? 0.35 : 1;
    return gsap
      .timeline()
      .to(t, { k: 1, duration: 1.7 * q, ease: "power2.in" })
      .to(this.veil, { amount: 1, duration: 0.55 * q, ease: "power1.in" }, 1.15 * q)
      .add(() => (t.out = true))
      .to(this.veil, { amount: 0, duration: 1.3 * q, ease: "power2.out" }, ">0.05")
      .fromTo(t, { dolly: 1 }, { dolly: 0, duration: 2.8 * q, ease: "power3.out" }, "<");
  }

  leave() {
    const t = this.tour;
    if (!t || !t.out) return null;
    const q = this.calm ? 0.35 : 1;
    return gsap
      .timeline()
      .to(this.veil, { amount: 1, duration: 0.5 * q, ease: "power1.in" })
      .add(() => {
        t.out = false;
        t.k = 0.92;
      })
      .to(this.veil, { amount: 0, duration: 0.9 * q, ease: "power2.out" })
      .to(t, { k: 0, duration: 1.5 * q, ease: "power2.inOut" }, "<")
      .add(() => (this.tour = null));
  }

  whistle() {
    this.sound.whistle();
    this.train.whistle(this.steam);
  }

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.composer?.dispose();
    this.renderer.dispose();
  }
}

const _mouse = new THREE.Vector2();

export { LENGTH };
