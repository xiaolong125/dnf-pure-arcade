// Zero-dependency WebGL2 Fullscreen Post-Processing Pipeline (Bloom + Shockwave Distortion + RGB Chromatic Aberration + LYGIA Heat Haze + Area Color Grading).
// Runs on the rendered 2D world frame right BEFORE HUD/Overlay so UI text stays 100% razor-sharp.
// Cleanly becomes a zero-cost no-op when WebGL2 is unavailable (e.g. headless Node tests), settings.postFx is false, or ?postfx=0 is set.
// 100% deterministic (never calls Math.random).

import { H, W } from "./config.js";
import { settings } from "./settings.js";
import { game } from "./state.js";

const MAX_SHOCKS = 4;
const MAX_HEAT = 4;
const BLOOM_DIV = 3; // 1/3 resolution bloom FBO for silky-wide halo at 60fps

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Pass 1: Threshold bright-pass + 9-tap Kawase-style spread into low-res FBO
const BLOOM_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uScene;
uniform vec2 uTexel;
uniform float uThreshold;

vec3 extractBright(vec2 uv) {
  vec3 c = texture(uScene, clamp(uv, 0.001, 0.999)).rgb;
  float mx = max(c.r, max(c.g, c.b));
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float energy = mix(lum, mx, 0.65);
  float knee = 0.22;
  float soft = clamp((energy - uThreshold + knee) / (2.0 * knee), 0.0, 1.0);
  float contrib = max(energy - uThreshold, 0.0) + soft * soft * knee * 0.55;
  return c * (contrib / max(energy, 0.001));
}

void main() {
  vec2 d1 = uTexel * 1.65;
  vec2 d2 = uTexel * 3.15;
  vec3 sum = extractBright(vUv) * 0.22;
  sum += extractBright(vUv + vec2( d1.x,  d1.y)) * 0.11;
  sum += extractBright(vUv + vec2(-d1.x,  d1.y)) * 0.11;
  sum += extractBright(vUv + vec2( d1.x, -d1.y)) * 0.11;
  sum += extractBright(vUv + vec2(-d1.x, -d1.y)) * 0.11;
  sum += extractBright(vUv + vec2( d2.x,  0.0)) * 0.085;
  sum += extractBright(vUv + vec2(-d2.x,  0.0)) * 0.085;
  sum += extractBright(vUv + vec2( 0.0,  d2.y)) * 0.085;
  sum += extractBright(vUv + vec2( 0.0, -d2.y)) * 0.085;
  outColor = vec4(sum, 1.0);
}
`;

// Pass 2: Composite Bloom + Radial Shockwave Distortion + RGB Chromatic Aberration + LYGIA Noise Heat Haze + Area Color Grading
const COMPOSITE_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uBloomTexel;
uniform float uTime;
uniform float uAspect;
uniform float uBloomStrength;
uniform float uChromatic;
uniform float uDesat;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;
uniform float uContrast;

uniform int uShockCount;
uniform vec4 uShocks[${MAX_SHOCKS}]; // (cx, cy, radius, strength)

uniform int uHeatCount;
uniform vec4 uHeats[${MAX_HEAT}]; // (cx, cy, radius, strength)

// LYGIA-inspired lightweight 2D value noise for rising volcanic heat shimmer
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = vUv;
  float shockChrom = 0.0;

  // 1. Radial impact shockwave rings (crits, part breaks, slams, awakenings)
  for (int i = 0; i < ${MAX_SHOCKS}; i++) {
    if (i >= uShockCount) break;
    vec4 sh = uShocks[i];
    vec2 delta = uv - sh.xy;
    vec2 scaled = vec2(delta.x * uAspect, delta.y);
    float dist = length(scaled);
    float band = abs(dist - sh.z);
    float width = 0.075;
    if (band < width && dist > 0.001) {
      float ring = 1.0 - band / width;
      float wave = sin(ring * 3.14159265);
      float push = wave * wave * sh.w * 0.018;
      uv -= (delta / max(dist, 0.001)) * push;
      shockChrom += wave * sh.w * 0.0048;
    }
  }

  // 2. Local rising heat-haze distortion above active lava vents
  for (int i = 0; i < ${MAX_HEAT}; i++) {
    if (i >= uHeatCount) break;
    vec4 ht = uHeats[i];
    vec2 d = vec2((uv.x - ht.x) * uAspect, uv.y - ht.y);
    // Concentrate above the vent (d.y <= 0.05) in a soft plume
    float rad = length(vec2(d.x * 1.45, (d.y + 0.08) * 0.85));
    if (rad < ht.z) {
      float mask = pow(1.0 - rad / ht.z, 1.6) * ht.w;
      float n1 = vnoise(vec2(uv.x * 34.0, uv.y * 22.0 + uTime * 5.2)) - 0.5;
      float n2 = vnoise(vec2(uv.x * 58.0 - uTime * 2.1, uv.y * 36.0 + uTime * 7.8)) - 0.5;
      uv.x += (n1 * 0.0042 + n2 * 0.0022) * mask;
      uv.y += n2 * 0.0018 * mask;
    }
  }

  // 3. Radial RGB Chromatic Aberration
  vec2 fromCenter = uv - vec2(0.5);
  float caAmt = uChromatic * 0.0075 + shockChrom;
  vec3 col;
  if (caAmt > 0.00025) {
    vec2 caDir = fromCenter * caAmt;
    col.r = texture(uScene, clamp(uv + caDir, 0.001, 0.999)).r;
    col.g = texture(uScene, clamp(uv, 0.001, 0.999)).g;
    col.b = texture(uScene, clamp(uv - caDir, 0.001, 0.999)).b;
  } else {
    col = texture(uScene, clamp(uv, 0.001, 0.999)).rgb;
  }

  // 4. Smooth 5-tap upsampled Bloom composite
  vec2 bt = uBloomTexel * 1.35;
  vec3 bloom = texture(uBloom, clamp(uv, 0.001, 0.999)).rgb * 0.36;
  bloom += texture(uBloom, clamp(uv + vec2( bt.x,  bt.y), 0.001, 0.999)).rgb * 0.16;
  bloom += texture(uBloom, clamp(uv + vec2(-bt.x,  bt.y), 0.001, 0.999)).rgb * 0.16;
  bloom += texture(uBloom, clamp(uv + vec2( bt.x, -bt.y), 0.001, 0.999)).rgb * 0.16;
  bloom += texture(uBloom, clamp(uv + vec2(-bt.x, -bt.y), 0.001, 0.999)).rgb * 0.16;
  col += bloom * uBloomStrength;

  // 5. Dynamic Area Color Grading (subtle shadow/highlight split-tone + micro-contrast)
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 graded = mix(col * uShadowTint, col * uHighTint, smoothstep(0.18, 0.85, lum));
  col = mix(col, graded, 0.36);
  col = (col - 0.5) * uContrast + 0.5;

  // 6. Awakening / Dramatic Slow-Mo Desaturation (keeps bright red/gold/cyan highlights vibrant!)
  if (uDesat > 0.005) {
    float g = dot(col, vec3(0.299, 0.587, 0.114));
    float hiPreserve = smoothstep(0.55, 0.92, max(col.r, max(col.g, col.b)));
    col = mix(col, vec3(g), uDesat * (1.0 - hiPreserve * 0.62));
  }

  // Soft filmic shoulder roll-off so intense overlapping blooms never harshly clip
  col = max(col, 0.0);
  col = col / (vec3(1.0) + max(col - vec3(0.88), vec3(0.0)) * 0.38);

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// Area color-grade presets keyed by room plate
export const AREA_GRADES = {
  town_plate:   { shadow: [1.03, 0.97, 0.92], high: [1.06, 1.02, 0.94], contrast: 1.03, bloom: 0.34, threshold: 0.72 },
  forest_plate: { shadow: [0.94, 1.02, 0.96], high: [1.05, 1.04, 0.93], contrast: 1.04, bloom: 0.34, threshold: 0.72 },
  plate:        { shadow: [0.96, 0.94, 1.05], high: [1.05, 1.00, 0.94], contrast: 1.05, bloom: 0.38, threshold: 0.68 },
  frost_plate:  { shadow: [0.90, 0.98, 1.10], high: [0.96, 1.04, 1.08], contrast: 1.05, bloom: 0.40, threshold: 0.68 },
  throne_plate: { shadow: [1.06, 0.91, 0.96], high: [1.08, 0.98, 0.90], contrast: 1.06, bloom: 0.44, threshold: 0.65 },
};

const fxState = {
  shocks: [], // { u, v, age, dur, maxR, strength }
  chromatic: 0,
  disabled: false,
  failed: false,
  gl: null,
  canvas: null,
  bloomProg: null,
  compProg: null,
  vao: null,
  sceneTex: null,
  bloomTex: null,
  bloomFbo: null,
  bloomW: 0,
  bloomH: 0,
  w: 0,
  h: 0,
  bLoc: null,
  cLoc: null,
  shockBuf: new Float32Array(MAX_SHOCKS * 4),
  heatBuf: new Float32Array(MAX_HEAT * 4),
};

export function triggerPostShock(u = 0.5, v = 0.55, strength = 0.9, maxR = 0.42, dur = 0.34) {
  const cu = Math.max(0.02, Math.min(0.98, Number.isFinite(u) ? u : 0.5));
  const cv = Math.max(0.02, Math.min(0.98, Number.isFinite(v) ? v : 0.55));
  if (fxState.shocks.length >= MAX_SHOCKS) fxState.shocks.shift();
  fxState.shocks.push({
    u: cu,
    v: cv,
    age: 0,
    dur: Math.max(0.12, dur),
    maxR: Math.max(0.14, maxR),
    strength: Math.max(0.1, Math.min(1.8, strength)),
  });
  fxState.chromatic = Math.min(1.5, Math.max(fxState.chromatic, strength * 0.62));
}

export function triggerWorldShock(wx, wz, strength = 0.85, maxR = 0.40, dur = 0.34) {
  const camZoom = Math.max(0.76, Math.min(1.14, game.camZoom || 0.86));
  const camAnchorY = 244;
  const sx = (wx - (game.camX || 0)) * camZoom;
  const sy = (wz - camAnchorY) * camZoom + camAnchorY;
  triggerPostShock(sx / W, sy / H, strength, maxR, dur);
}

export function triggerChromatic(amount = 0.6) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  fxState.chromatic = Math.min(1.6, Math.max(fxState.chromatic, amount));
}

export function updatePostFx(dt) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  for (let i = fxState.shocks.length - 1; i >= 0; i--) {
    fxState.shocks[i].age += dt;
    if (fxState.shocks[i].age >= fxState.shocks[i].dur) {
      fxState.shocks.splice(i, 1);
    }
  }
  if (fxState.chromatic > 0.004) {
    fxState.chromatic *= Math.pow(0.0012, dt);
  } else {
    fxState.chromatic = 0;
  }
}

export function resetPostFx() {
  fxState.shocks.length = 0;
  fxState.chromatic = 0;
}

export function postFxState() {
  return {
    activeShocks: fxState.shocks.length,
    chromatic: fxState.chromatic,
    ready: !!fxState.gl && !fxState.disabled && !fxState.failed,
    enabled: settings.postFx !== false && !fxState.disabled,
  };
}

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn("postfx shader compile error:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl, vSrc, fSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn("postfx program link error:", gl.getProgramInfoLog(prog));
    return null;
  }
  return prog;
}

function makeTex(gl, w, h) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (w > 0 && h > 0) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  return tex;
}

function ensureGL(targetW, targetH) {
  if (fxState.disabled || fxState.failed) return null;
  if (typeof location !== "undefined" && /[?&]postfx=0\b/.test(location.search || "")) {
    fxState.disabled = true;
    return null;
  }
  if (!fxState.gl) {
    if (typeof document === "undefined") { fxState.failed = true; return null; }
    try {
      const c = document.createElement("canvas");
      c.width = targetW;
      c.height = targetH;
      const gl = c.getContext?.("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false,
      });
      if (!gl || typeof gl.getParameter !== "function" || !gl.getParameter(gl.VERSION)) {
        fxState.failed = true;
        return null;
      }
      const bloomProg = linkProgram(gl, VERT_SRC, BLOOM_FRAG_SRC);
      const compProg = linkProgram(gl, VERT_SRC, COMPOSITE_FRAG_SRC);
      if (!bloomProg || !compProg) { fxState.failed = true; return null; }

      fxState.canvas = c;
      fxState.gl = gl;
      fxState.bloomProg = bloomProg;
      fxState.compProg = compProg;
      fxState.vao = gl.createVertexArray();
      fxState.sceneTex = makeTex(gl, 0, 0);
      fxState.bloomTex = makeTex(gl, Math.max(64, Math.round(targetW / BLOOM_DIV)), Math.max(36, Math.round(targetH / BLOOM_DIV)));
      fxState.bloomFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fxState.bloomFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fxState.bloomTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      fxState.bLoc = {
        uScene: gl.getUniformLocation(bloomProg, "uScene"),
        uTexel: gl.getUniformLocation(bloomProg, "uTexel"),
        uThreshold: gl.getUniformLocation(bloomProg, "uThreshold"),
      };
      fxState.cLoc = {
        uScene: gl.getUniformLocation(compProg, "uScene"),
        uBloom: gl.getUniformLocation(compProg, "uBloom"),
        uBloomTexel: gl.getUniformLocation(compProg, "uBloomTexel"),
        uTime: gl.getUniformLocation(compProg, "uTime"),
        uAspect: gl.getUniformLocation(compProg, "uAspect"),
        uBloomStrength: gl.getUniformLocation(compProg, "uBloomStrength"),
        uChromatic: gl.getUniformLocation(compProg, "uChromatic"),
        uDesat: gl.getUniformLocation(compProg, "uDesat"),
        uShadowTint: gl.getUniformLocation(compProg, "uShadowTint"),
        uHighTint: gl.getUniformLocation(compProg, "uHighTint"),
        uContrast: gl.getUniformLocation(compProg, "uContrast"),
        uShockCount: gl.getUniformLocation(compProg, "uShockCount"),
        uShocks: gl.getUniformLocation(compProg, "uShocks"),
        uHeatCount: gl.getUniformLocation(compProg, "uHeatCount"),
        uHeats: gl.getUniformLocation(compProg, "uHeats"),
      };
      fxState.w = targetW;
      fxState.h = targetH;
      fxState.bloomW = Math.max(64, Math.round(targetW / BLOOM_DIV));
      fxState.bloomH = Math.max(36, Math.round(targetH / BLOOM_DIV));
    } catch {
      fxState.failed = true;
      return null;
    }
  }

  if (fxState.w !== targetW || fxState.h !== targetH) {
    const gl = fxState.gl;
    fxState.canvas.width = targetW;
    fxState.canvas.height = targetH;
    fxState.w = targetW;
    fxState.h = targetH;
    const bw = Math.max(64, Math.round(targetW / BLOOM_DIV));
    const bh = Math.max(36, Math.round(targetH / BLOOM_DIV));
    fxState.bloomW = bw;
    fxState.bloomH = bh;
    gl.bindTexture(gl.TEXTURE_2D, fxState.bloomTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }
  return fxState.gl;
}

// Applies full-screen WebGL2 Post-FX to the current 2D world canvas right before HUD rendering.
export function applyWorldPostFx(ctx2d, sourceCanvas, room) {
  if (settings.postFx === false || !sourceCanvas || !ctx2d) return false;
  const sw = Math.min(1280, Math.max(480, sourceCanvas.width || 960));
  const sh = Math.min(720, Math.max(270, sourceCanvas.height || 540));
  const gl = ensureGL(sw, sh);
  if (!gl) return false;

  const grade = AREA_GRADES[room?.plate || "plate"] || AREA_GRADES.plate;
  const camZoom = Math.max(0.76, Math.min(1.14, game.camZoom || 0.86));
  const camAnchorY = 244;

  // Pack active radial shockwaves
  let shockCount = 0;
  for (let i = 0; i < fxState.shocks.length && shockCount < MAX_SHOCKS; i++) {
    const sh = fxState.shocks[i];
    const p = Math.min(1, sh.age / sh.dur);
    const radius = 0.02 + sh.maxR * (1 - Math.pow(1 - p, 2.2));
    const str = sh.strength * (1 - p);
    const o = shockCount * 4;
    fxState.shockBuf[o] = sh.u;
    fxState.shockBuf[o + 1] = sh.v;
    fxState.shockBuf[o + 2] = radius;
    fxState.shockBuf[o + 3] = str;
    shockCount++;
  }

  // Pack active lava vent heat-haze emitters
  let heatCount = 0;
  for (const hz of (game.hazards || [])) {
    if (heatCount >= MAX_HEAT || hz.kind !== "lava_vent") continue;
    const sx = (hz.x - (game.camX || 0)) * camZoom;
    if (sx < -60 || sx > W + 60) continue;
    const sy = (hz.z - camAnchorY) * camZoom + camAnchorY;
    const warnStart = hz.cycle - 2.2;
    const activeStart = hz.cycle - 1.15;
    const heatStr = hz.timer >= activeStart ? 1.25 : hz.timer >= warnStart ? 0.72 : 0.36;
    const o = heatCount * 4;
    fxState.heatBuf[o] = sx / W;
    fxState.heatBuf[o + 1] = sy / H;
    fxState.heatBuf[o + 2] = 0.16;
    fxState.heatBuf[o + 3] = heatStr;
    heatCount++;
  }

  try {
    // Upload rendered 2D world canvas
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fxState.sceneTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);

    gl.bindVertexArray(fxState.vao);

    // Pass 1: Bright-pass Bloom extraction + Kawase spread into FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, fxState.bloomFbo);
    gl.viewport(0, 0, fxState.bloomW, fxState.bloomH);
    gl.useProgram(fxState.bloomProg);
    gl.uniform1i(fxState.bLoc.uScene, 0);
    gl.uniform2f(fxState.bLoc.uTexel, 1 / fxState.bloomW, 1 / fxState.bloomH);
    const epicBoost = game.epicShine || game.dimAlpha > 0.12 ? 0.08 : 0;
    gl.uniform1f(fxState.bLoc.uThreshold, Math.max(0.48, grade.threshold - epicBoost));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2: Full-res Final Composite
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, fxState.w, fxState.h);
    gl.useProgram(fxState.compProg);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, fxState.bloomTex);

    const cl = fxState.cLoc;
    gl.uniform1i(cl.uScene, 0);
    gl.uniform1i(cl.uBloom, 1);
    gl.uniform2f(cl.uBloomTexel, 1 / fxState.bloomW, 1 / fxState.bloomH);
    gl.uniform1f(cl.uTime, game.time || 0);
    gl.uniform1f(cl.uAspect, W / H);
    const bloomAmt = grade.bloom + (game.dimAlpha > 0.08 ? 0.22 : 0) + (game.epicShine ? 0.24 : 0);
    gl.uniform1f(cl.uBloomStrength, bloomAmt);
    const caTotal = fxState.chromatic + (game.hurtVig > 0 ? game.hurtVig * 0.55 : 0);
    gl.uniform1f(cl.uChromatic, caTotal);
    const desat = Math.min(0.46, (game.dimAlpha || 0) * 0.58 + (game.slowMoTimer > 0 ? 0.16 : 0));
    gl.uniform1f(cl.uDesat, desat);
    gl.uniform3fv(cl.uShadowTint, grade.shadow);
    gl.uniform3fv(cl.uHighTint, grade.high);
    gl.uniform1f(cl.uContrast, grade.contrast);
    gl.uniform1i(cl.uShockCount, shockCount);
    if (shockCount > 0) gl.uniform4fv(cl.uShocks, fxState.shockBuf);
    gl.uniform1i(cl.uHeatCount, heatCount);
    if (heatCount > 0) gl.uniform4fv(cl.uHeats, fxState.heatBuf);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);

    ctx2d.drawImage(fxState.canvas, 0, 0, W, H);
    return true;
  } catch {
    fxState.failed = true;
    return false;
  }
}
