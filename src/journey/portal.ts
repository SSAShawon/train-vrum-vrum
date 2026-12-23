import * as THREE from "three";
import { ATMOS_PARS, NOISE_PARS, atmosUniforms } from "./glsl";

/**
 * Coach glass. At rest it shows a lamplit compartment; when the coach wakes the
 * condensation clears and the pane opens onto the world that coach belongs to.
 * Everything is layered in depth behind the glass, so it shifts as you move.
 */
const VISTAS = [
  // The Alpine Express
  /* glsl */ `
  vec3 vista(vec2 p, vec2 k){
    float y = p.y + k.y * 0.8;
    vec3 c = mix(vec3(1.55, 0.92, 0.66), vec3(0.30, 0.52, 1.0), smoothstep(-0.45, 0.7, y));
    c += vec3(1.3, 0.62, 0.3) * exp(-length(vec2(p.x * 0.35 + k.x * 7.0 - 0.8, y + 0.05)) * 2.2);
    for(int i = 0; i < 2; i++){
      float fi = float(i);
      float x = p.x + k.x * (20.0 - fi * 11.0) + fi * 9.0;
      float f = 0.085 + fi * 0.10;
      float h = 0.42 - fi * 0.42 + (jag(x, f, 0.2 + fi) - 0.42) * (0.95 - fi * 0.3);
      float side = jag(x + 0.09, f, 0.2 + fi) - jag(x - 0.09, f, 0.2 + fi);
      vec3 snow = mix(vec3(0.30, 0.44, 0.82), vec3(1.6, 1.12, 0.92), smoothstep(-0.02, 0.03, side + (h - y) * 0.03));
      snow = mix(snow, vec3(0.62, 0.70, 0.98), smoothstep(0.0, 1.0, h - y) * 0.6);
      c = mix(c, snow, smoothstep(0.012, -0.012, y - h));
    }
    float x3 = (p.x + k.x * 3.2) * 3.4;
    float id = floor(x3);
    float tr = abs(fract(x3) - 0.5) * 2.0;
    float th = -0.44 + (0.26 + 0.34 * hash12(vec2(id, 4.0))) * (1.0 - tr) - 0.03 * step(0.5, fract((p.y + 1.0) * 9.0));
    c = mix(c, vec3(0.10, 0.17, 0.30), smoothstep(0.02, -0.02, y - th));
    c = mix(c, vec3(0.92, 0.95, 1.2), smoothstep(0.03, -0.03, y + 0.50 + 0.05 * sin(p.x * 2.0)));
    for(int i = 0; i < 3; i++){
      float fi = float(i);
      vec2 s = (p + k * (0.6 + fi * 1.1)) * (3.6 - fi * 0.7) + vec2(uTime * 0.12 + fi * 3.0, uTime * (0.42 - fi * 0.08));
      vec2 o = vec2(hash12(floor(s)), hash12(floor(s) + 9.0)) * 0.6 + 0.2;
      c += vec3(1.3) * smoothstep(0.075, 0.0, length(fract(s) - o)) * 0.8;
    }
    return c;
  }`,
  // The Enchanted Forest
  /* glsl */ `
  vec3 vista(vec2 p, vec2 k){
    float y = p.y + k.y * 0.6;
    vec3 c = mix(vec3(0.05, 0.42, 0.34), vec3(0.42, 0.95, 0.62), smoothstep(0.9, -0.2, length(vec2(p.x * 0.5 + k.x * 5.0, y - 0.5))));
    c += vec3(0.7, 1.0, 0.55) * 0.35 * pow(max(0.0, sin((p.x + k.x * 6.0 + y * 0.5) * 3.2)), 5.0) * smoothstep(-0.7, 0.7, y);
    for(int i = 0; i < 4; i++){
      float fi = float(i);
      float x = (p.x + k.x * (11.0 - fi * 2.8)) * (0.85 - fi * 0.13) + fi * 3.7;
      float id = floor(x);
      float w = 0.10 + 0.13 * hash12(vec2(id, fi)) + 0.05 * exp(-(y + 0.75) * 3.0);
      float nx = (texture2D(uNoise, vec2(x * 0.2, y * 0.35 + fi)).g - 0.5) * 0.12;
      float trunk = smoothstep(0.02, -0.02, abs(fract(x) - 0.5 + nx) - w);
      vec3 tc = mix(vec3(0.07, 0.36, 0.30), vec3(0.008, 0.045, 0.04), fi / 3.0);
      c = mix(c, tc, trunk);
    }
    for(int i = 0; i < 3; i++){
      float fi = float(i);
      float x = (p.x + k.x * (5.0 - fi * 1.6)) * (1.7 - fi * 0.3) + fi * 5.3;
      float id = floor(x);
      float r = hash12(vec2(id, 7.0 + fi));
      float gy = -0.66 + 0.10 * r + fi * -0.03;
      vec2 q = vec2(fract(x) - 0.5, (y - gy - 0.18 - r * 0.12) * 1.7);
      float cap = smoothstep(0.02, -0.02, length(q * vec2(1.0, 1.5)) - 0.17 - 0.1 * r) * step(0.0, q.y + 0.03);
      float stem = smoothstep(0.012, -0.012, abs(q.x) - 0.022) * step(q.y, 0.0) * step(-0.5, q.y);
      vec3 mc = mix(vec3(0.35, 1.9, 1.5), vec3(2.3, 1.25, 0.42), step(0.62, r));
      c = mix(c, mc, max(cap, stem * 0.6) * step(0.3, r));
      c += mc * 0.10 * exp(-dot(q, q) * 9.0) * step(0.3, r);
    }
    for(int i = 0; i < 3; i++){
      float fi = float(i);
      vec2 s = (p + k * (1.0 + fi * 1.4)) * 2.3 + vec2(sin(uTime * 0.3 + fi) * 0.4, -uTime * 0.09 - fi * 2.0);
      vec2 id = floor(s);
      vec2 o = vec2(hash12(id), hash12(id + 5.0)) * 0.6 + 0.2;
      c += vec3(2.4, 1.9, 0.6) * smoothstep(0.07, 0.0, length(fract(s) - o)) * (0.5 + 0.5 * sin(uTime * 2.0 + hash12(id) * 40.0));
    }
    return c;
  }`,
  // The Coastal Line
  /* glsl */ `
  vec3 vista(vec2 p, vec2 k){
    float y = p.y + k.y * 0.8;
    float hz = -0.12;
    vec3 c = mix(vec3(1.9, 1.02, 0.42), vec3(0.42, 0.55, 0.95), smoothstep(hz, 0.95, y));
    vec2 sun = vec2(p.x * 0.42 + k.x * 9.0 - 0.45, y - 0.10);
    c += vec3(2.0, 0.85, 0.25) * exp(-length(sun) * 3.0);
    c = mix(c, vec3(4.2, 2.7, 1.2), smoothstep(0.20, 0.185, length(sun)));
    float cl = texture2D(uNoise, vec2((p.x + k.x * 14.0) * 0.05 + uTime * 0.002, y * 0.42)).r;
    c = mix(c, vec3(1.9, 0.95, 0.72), smoothstep(0.52, 0.74, cl) * smoothstep(hz + 0.08, 0.35, y) * 0.75);
    float sea = smoothstep(0.004, -0.004, y - hz);
    float dep = clamp((hz - y) * 1.7, 0.0, 1.0);
    vec2 sq = vec2((p.x + k.x * mix(24.0, 3.0, dep)) * mix(1.6, 0.6, dep), 0.30 / (dep + 0.05));
    float w = texture2D(uNoise, sq * vec2(0.22, 0.5) + vec2(uTime * 0.02, uTime * 0.035)).g;
    vec3 sc = mix(vec3(0.95, 0.70, 0.45), vec3(0.03, 0.55, 0.60), smoothstep(0.0, 0.35, dep));
    sc += vec3(3.2, 1.8, 0.75) * smoothstep(0.55, 0.72, w) * exp(-abs(sun.x) * (3.6 - dep * 1.8)) * 0.9;
    sc += vec3(0.6, 0.9, 0.85) * smoothstep(0.66, 0.74, w) * dep * 0.8;
    c = mix(c, sc, sea);
    for(int i = 0; i < 2; i++){
      float fi = float(i);
      float bx = p.x + k.x * (15.0 - fi * 7.0) - 1.4 + fi * 3.1 - mod(uTime * 0.03, 8.0);
      bx = mod(bx + 2.4, 4.8) - 2.4;
      vec2 b = vec2(bx, y - hz + 0.02 + fi * 0.06) / (0.11 + fi * 0.08);
      float sail = step(0.0, b.x + 0.02) * step(b.x, 0.8 * (1.0 - b.y / 2.4)) * step(0.0, b.y) * step(b.y, 2.4);
      sail += step(b.x, -0.08) * step(-0.55 * (1.0 - b.y / 2.0), b.x) * step(0.0, b.y) * step(b.y, 2.0);
      c = mix(c, vec3(1.7, 1.2, 0.85), clamp(sail, 0.0, 1.0));
      c = mix(c, vec3(0.16, 0.12, 0.18), step(abs(b.x), 0.75 + b.y * 0.5) * step(-0.34, b.y) * step(b.y, -0.04));
    }
    float cx = p.x + k.x * 7.0 + 2.2;
    float ch = 0.52 - abs(cx) * 0.42 + texture2D(uNoise, vec2(cx * 0.16, 0.3)).g * 0.3 - 0.1;
    c = mix(c, mix(vec3(0.30, 0.16, 0.20), vec3(0.95, 0.52, 0.34), smoothstep(-0.2, 0.5, y + (texture2D(uNoise, vec2(cx, y) * 0.5).g - 0.5))), smoothstep(0.015, -0.015, y - ch) * smoothstep(-0.55, -0.35, y));
    return c * 0.72;
  }`,
  // The Desert Route
  /* glsl */ `
  vec3 vista(vec2 p, vec2 k){
    float y = p.y + k.y * 0.8;
    vec3 c = mix(vec3(2.0, 0.98, 0.36), vec3(0.42, 0.20, 0.46), smoothstep(-0.25, 1.0, y));
    vec2 sun = vec2(p.x * 0.42 + k.x * 9.0 + 0.35, y - 0.16);
    c += vec3(1.5, 0.5, 0.12) * exp(-length(sun) * 2.0);
    c = mix(c, vec3(3.6, 2.0, 0.85), smoothstep(0.36, 0.345, length(sun)));
    float ax = (p.x + k.x * 15.0) * 0.5 - 0.5;
    float tw = max(0.0, 0.52 - abs(ax) * 1.5);
    tw = max(tw, step(abs(ax - 0.62), 0.05) * 0.46);
    tw = max(tw, step(abs(ax + 0.62), 0.07) * 0.32 + sqrt(max(0.0, 0.012 - (ax + 0.62) * (ax + 0.62))) * step(abs(ax + 0.62), 0.11));
    tw = floor(tw * 14.0) / 14.0;
    c = mix(c, vec3(0.78, 0.32, 0.20), smoothstep(0.008, -0.008, y + 0.22 - tw));
    for(int i = 0; i < 3; i++){
      float fi = float(i);
      float x = (p.x + k.x * (10.0 - fi * 3.4)) * (0.20 + fi * 0.09) + fi * 1.7;
      float cr = fract(x) < 0.68 ? fract(x) / 0.68 : (1.0 - fract(x)) / 0.32;
      float h = -0.30 - fi * 0.17 + (cr * cr * (3.0 - 2.0 * cr)) * 0.24;
      float lit = step(fract(x), 0.68);
      vec3 sand = mix(vec3(0.52, 0.17, 0.16), vec3(1.75, 0.85, 0.34), lit * (0.62 + 0.38 * cr));
      sand += vec3(1.2, 0.6, 0.2) * smoothstep(0.035, 0.0, h - y) * 0.7;
      sand *= 0.94 + 0.10 * sin((y * 60.0 + x * 9.0) + texture2D(uNoise, vec2(x, y) * 0.4).r * 14.0);
      c = mix(c, sand, smoothstep(0.008, -0.008, y - h));
    }
    return c * 0.68;
  }`,
  // The Midnight City
  /* glsl */ `
  vec3 vista(vec2 p, vec2 k){
    float y = p.y + k.y * 0.8;
    vec3 c = mix(vec3(0.72, 0.30, 0.74), vec3(0.03, 0.04, 0.22), smoothstep(-0.5, 0.75, y));
    vec2 mq = vec2(p.x * 0.42 + k.x * 9.0 - 0.3, y - 0.42);
    c = mix(c, vec3(2.4, 1.9, 1.25), smoothstep(0.17, 0.155, length(mq)));
    c += vec3(0.9, 0.6, 0.4) * exp(-length(mq) * 5.0) * 0.6;
    for(int i = 0; i < 3; i++){
      float fi = float(i);
      float x = (p.x + k.x * (13.0 - fi * 4.4)) * (3.1 - fi * 0.95) + fi * 11.0;
      float id = floor(x);
      float r = hash12(vec2(id, 21.0 + fi));
      float h = -0.46 + r * (1.05 - fi * 0.16) - fi * 0.10;
      float body = step(y, h) * step(0.04, fract(x)) * step(fract(x), 0.96);
      vec3 b = mix(vec3(0.17, 0.12, 0.40), vec3(0.02, 0.02, 0.09), fi / 2.0);
      vec2 g = vec2(fract(x) * (4.0 + fi * 2.0), y * (22.0 - fi * 5.0));
      float on = step(0.55, hash12(floor(g) + id * 3.1));
      float pane = step(0.22, fract(g.x)) * step(fract(g.x), 0.78) * step(0.3, fract(g.y)) * step(fract(g.y), 0.76);
      vec3 wc = mix(vec3(2.4, 1.35, 0.5), vec3(0.4, 1.7, 2.1), step(0.8, hash12(floor(g) + 40.0)));
      b += wc * on * pane * (0.45 + fi * 0.4);
      b += mix(vec3(0.3, 1.9, 2.2), vec3(2.4, 0.5, 1.1), step(0.5, r)) * smoothstep(0.022, 0.0, h - y) * step(0.45, r) * 1.3;
      c = mix(c, b, body);
    }
    float ry = -0.42;
    float tx = p.x + k.x * 5.0 + uTime * 0.9;
    float run = step(0.45, fract(tx * 0.11));
    c = mix(c, vec3(2.9, 1.9, 0.85) * (0.4 + 0.6 * step(0.25, fract(tx * 3.0))), run * smoothstep(0.035, 0.03, abs(y - ry)));
    c = mix(c, vec3(0.05, 0.05, 0.14), smoothstep(0.012, 0.008, abs(y - ry + 0.05)));
    return c;
  }`,
  // The Skyflower Valley
  /* glsl */ `
  vec3 vista(vec2 p, vec2 k){
    float y = p.y + k.y * 0.8;
    vec3 c = mix(vec3(0.96, 0.66, 0.72), vec3(0.34, 0.33, 0.72), smoothstep(-0.55, 0.85, y));
    vec2 sun = vec2(p.x * 0.42 + k.x * 8.0 - 0.2, y - 0.30);
    c += vec3(1.2, 0.75, 0.55) * exp(-length(sun) * 2.6);
    // Soft cloud floor
    float bank = -0.20 + 0.07 * sin((p.x + k.x * 6.0) * 3.2) + 0.03 * sin((p.x + k.x * 9.0) * 7.7);
    c = mix(c, vec3(1.45, 1.08, 1.08), smoothstep(0.018, -0.018, y - bank) * 0.85);
    // Drifting islands and luminous blossoms
    for(int i = 0; i < 3; i++){
      float fi = float(i);
      float x = (p.x + k.x * (11.0 - fi * 3.6)) * (0.55 + fi * 0.22) + fi * 2.3;
      float id = floor(x);
      float r = hash12(vec2(id, 44.0 + fi));
      float h = -0.26 + r * 0.42 - fi * 0.05;
      float w = 0.16 + 0.10 * r;
      float d = abs(fract(x) - 0.5) / w;
      float rock = smoothstep(1.0, 0.45, d + max(0.0, bank - y) * 2.5) * smoothstep(h - 0.13, h - 0.02, y) * step(y, h + 0.02);
      c = mix(c, vec3(0.42, 0.36, 0.56), rock);
      c = mix(c, vec3(0.58, 0.78, 0.52), rock * smoothstep(h - 0.04, h + 0.01, y));
      vec2 fl = vec2((fract(x) - 0.5) / w, (y - h - 0.14) * 5.0);
      float petal = smoothstep(0.55, 0.0, length(fl * vec2(1.0, 1.25))) * step(h, y);
      c += mix(vec3(1.6, 0.85, 1.15), vec3(1.7, 1.35, 0.75), r) * petal * 0.9;
      c += vec3(1.9, 1.5, 0.9) * exp(-length(fl) * 5.0) * step(h, y) * 0.6;
    }
    return c * 0.75;
  }`,
];

const COMMON = /* glsl */ `
float jag(float x, float f, float s){
  float a = abs(fract(x * f + s) - 0.5) * 2.0;
  float b = abs(fract(x * f * 2.7 + s * 1.7) - 0.5) * 2.0;
  float c = abs(fract(x * f * 6.1 + s * 0.6) - 0.5) * 2.0;
  float d = abs(fract(x * f * 14.3 + s * 3.1) - 0.5) * 2.0;
  return a * 0.55 + b * 0.27 + c * 0.12 + d * 0.06;
}
vec3 cabin(vec2 p, vec2 k, vec2 win){
  vec2 w = p + k * 1.9;
  vec3 c = mix(vec3(0.42, 0.13, 0.04), vec3(1.25, 0.62, 0.24), smoothstep(1.35, 2.5, w.y));
  c *= 0.82 + 0.18 * smoothstep(0.02, 0.05, abs(fract(w.x * 1.15) - 0.5));
  c = mix(c, vec3(0.30, 0.09, 0.03), smoothstep(0.02, 0.0, abs(w.y - 2.02) - 0.02));
  vec2 seat = p + k * 1.25;
  float sx = fract(seat.x * 0.93 + 0.2);
  float back = smoothstep(0.02, -0.02, seat.y - 1.98 + 0.9 * pow(abs(sx - 0.5), 3.0) * 4.0) * step(0.10, sx) * step(sx, 0.90);
  c = mix(c, vec3(0.32, 0.035, 0.03) * (0.7 + 0.5 * smoothstep(1.6, 2.0, seat.y)), back);
  float who = hash12(vec2(floor(win.x * 7.0), 3.0));
  if(who > 0.45){
    vec2 h = p + k * 0.95 - vec2(win.x + (who - 0.7) * 0.5, 2.06);
    float head = length(h * vec2(1.15, 1.0)) - 0.105;
    float body = length((h + vec2(0.0, 0.34)) * vec2(1.0, 0.95)) - 0.225;
    float hat = who > 0.8 ? length((h - vec2(0.0, 0.085)) * vec2(0.62, 2.6)) - 0.12 : 1.0;
    c = mix(c, vec3(0.16, 0.055, 0.035), smoothstep(0.012, -0.012, min(min(head, body), hat)));
  }
  vec2 l = p + k * 0.42 - vec2(win.x, 1.80);
  float shade = step(abs(l.x), 0.10 - (l.y - 0.08) * 0.42) * step(0.03, l.y) * step(l.y, 0.17);
  c += vec3(3.4, 1.7, 0.6) * shade + vec3(1.7, 0.75, 0.24) * exp(-dot(l, l) * 15.0);
  return c * 1.15;
}
`;

export interface PortalUniforms {
  uCamL: { value: THREE.Vector3 };
  uReveal: { value: number };
  uLit: { value: number };
  uDoorway: { value: number };
}

export function portalMaterial(world: number) {
  const own: PortalUniforms = {
    uCamL: { value: new THREE.Vector3() },
    uReveal: { value: 0 },
    uLit: { value: 1 },
    uDoorway: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...atmosUniforms(), ...own },
    vertexShader: /* glsl */ `
      attribute vec4 win;
      varying vec3 vP, vWPos;
      varying vec4 vWin;
      void main(){
        vP = position;
        vWin = win;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWPos = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vWPos;
      varying vec4 vWin;
      uniform vec3 uCamL;
      uniform float uReveal, uLit, uDoorway;
      ${NOISE_PARS}
      ${ATMOS_PARS}
      ${COMMON}
      ${VISTAS[world]}
      void main(){
        vec3 d = normalize(vP - uCamL);
        vec2 k = d.xy / max(abs(d.z), 0.22);
        float door = step(0.5, vWin.w);
        vec3 inside = cabin(vP.xy, k, vWin.xy);
        vec2 q = vP.xy - vec2(vWin.x, vWin.y);
        vec2 e = q / vWin.zz;

        float n = texture2D(uNoise, vP.xy * 0.42 + vWin.x * 0.13).r;
        float rv = mix(uReveal, uDoorway, door);
        float edge = length(e * vec2(0.8, 0.62)) * 0.55 + (n - 0.5) * 0.9 + 0.28;
        float m = smoothstep(edge - 0.10, edge + 0.06, rv * 1.5);
        float rim = smoothstep(edge - 0.22, edge, rv * 1.5) * (1.0 - m);

        vec2 vp = door > 0.5 ? q * 0.9 : vec2(vP.x * 0.8, q.y * 0.95);
        vec3 out3 = vista(vp, k * vec2(0.8, 1.0)) * mix(1.0, 1.18, door);
        vec3 c = mix(inside, out3, m);
        c += vec3(1.9, 1.35, 0.75) * rim * 0.8;

        float cu = abs(q.x) / vWin.z + 0.05 * sin(vP.y * 5.0 + 1.0);
        float drape = smoothstep(0.76, 0.84, cu) * (1.0 - door);
        vec3 dc = vec3(0.42, 0.07, 0.05) * (0.55 + 0.6 * abs(sin(q.x * 62.0)));
        c = mix(c, dc * (0.7 + 0.5 * uLit), drape * smoothstep(-0.1, 0.25, q.y + 0.35));

        c *= mix(uLit, 1.0, door);
        vec3 vd = normalize(vWPos - cameraPosition);
        float gl = smoothstep(0.42, 0.5, fract((vP.x + vP.y) * 0.55 + k.x * 0.4)) * smoothstep(0.62, 0.54, fract((vP.x + vP.y) * 0.55 + k.x * 0.4));
        c += skyBase(reflect(vd, vec3(0.0, 0.0, -1.0))) * (0.03 + 0.10 * gl) * (1.0 - door);
        gl_FragColor = vec4(atmos(c, vWPos), 1.0);
      }`,
  });
  return { mat, uniforms: own };
}
