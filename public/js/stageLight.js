// Zero-dependency WebGL2 2.5D Normal-Mapped Stage Relighting Engine.
// Inspired by ASF ("Flat paintings, real light") & MapSynth multi-channel relief maps.
// Renders tiled or singleSpan HD stage plates with real-time N·L diffuse & Blinn-Phong specular
// driven by flickering wall sconces, hero aura, and combat skill lights.
// Falls back cleanly to Canvas 2D when WebGL2 is unavailable (e.g. headless Node tests).

import { IMG } from "./assets.js";
import { FLOOR_BOT, FLOOR_TOP, H, W } from "./config.js";
import { PLATE_LIGHTING } from "./data/lighting.js";
import { game } from "./state.js";

const MAX_LIGHTS = 20;
const GL_RES_SCALE = 2; // 2x logical (960x540 base, scales with visW) — crisp on Retina & 60fps on mobile

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
out vec2 vScreenUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vScreenUv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vScreenUv;
out vec4 outColor;

uniform sampler2D uAlbedo;
uniform sampler2D uNormalGloss;
uniform vec4 uPlateMap;   // (uOffset, uScale, visW, H)
uniform vec4 uAmbient;    // (r, g, b, baseKeep)
uniform int uLightCount;
uniform vec4 uLightPos[${MAX_LIGHTS}]; // (sx, sy, zHeight, radius)
uniform vec4 uLightCol[${MAX_LIGHTS}]; // (r, g, b, strength)

void main() {
  float sx = vScreenUv.x * uPlateMap.z;
  float sy = vScreenUv.y * uPlateMap.w;
  vec2 plateUv = vec2(uPlateMap.x + sx * uPlateMap.y, vScreenUv.y);

  vec3 albedo = texture(uAlbedo, plateUv).rgb;
  vec4 ng = texture(uNormalGloss, plateUv);

  // Tangent-space normal (y points down in screen space, matching our baked maps)
  vec3 N = normalize(ng.rgb * 2.0 - 1.0);
  float gloss = ng.a;

  // Preserve self-luminous elements (torch flames, molten lava, glowing windows, crystal cores)
  float maxC = max(albedo.r, max(albedo.g, albedo.b));
  float lum = dot(albedo, vec3(0.299, 0.587, 0.114));
  float emissive = smoothstep(0.62, 0.92, maxC) * 0.72;

  // Subtle ambient + vertical atmospheric gradient so dark arches keep depth without crushing colors
  vec3 ambTint = mix(vec3(1.0), uAmbient.rgb, 0.34);
  vec3 baseLit = albedo * (uAmbient.a * ambTint);

  vec3 diffAccum = vec3(0.0);
  vec3 specAccum = vec3(0.0);
  vec3 V = vec3(0.0, 0.0, 1.0);

  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightCount) break;
    vec4 lp = uLightPos[i];
    vec4 lc = uLightCol[i];

    vec3 d = vec3(lp.x - sx, lp.y - sy, lp.z);
    float dist = length(d);
    if (dist >= lp.w) continue;

    float t = 1.0 - dist / lp.w;
    float atten = t * t * (1.25 - 0.25 * t) * lc.w;
    vec3 L = d / max(dist, 0.001);

    // Sculpted N·L diffuse with gentle half-Lambert wrap so transitions stay painterly
    float ndotl = max(dot(N, L), 0.0);
    float wrap = max((dot(N, L) + 0.18) / 1.18, 0.0);
    float relief = mix(wrap * 0.55, ndotl, 0.72);

    // Blinn-Phong specular highlight driven by baked material gloss (wet stone, frost ice, polished wood)
    vec3 Hv = normalize(L + V);
    float ndoth = max(dot(N, Hv), 0.0);
    float shininess = mix(10.0, 34.0, gloss);
    float spec = pow(ndoth, shininess) * gloss * (0.28 + 0.52 * ndotl);

    diffAccum += lc.rgb * (relief * atten);
    specAccum += lc.rgb * (spec * atten);
  }

  // Combine sculpted relief diffuse + specular glints + emissive protection
  vec3 lit = baseLit + albedo * diffAccum * 0.92 + specAccum * 0.52;
  // Softly protect bright emissive pixels from ever darkening below painted brightness
  lit = max(lit, albedo * emissive);

  // Soft shoulder roll-off so intense overlapping awakening lights glow richly without harsh clipping
  vec3 mapped = lit / (vec3(1.0) + max(lit - vec3(0.82), vec3(0.0)) * 0.42);
  // Subtle micro-contrast preservation on deep shadowed masonry
  mapped = mix(mapped, albedo * 0.88, 0.06 * (1.0 - clamp(lum * 2.0, 0.0, 1.0)));

  outColor = vec4(clamp(mapped, 0.0, 1.0), 1.0);
}
`;

const state = {
  disabled: false,
  failed: false,
  canvas: null,
  gl: null,
  prog: null,
  vao: null,
  loc: null,
  texCache: new Map(), // plateKey -> { albedoTex, normTex, singleSpan, albedoSrc, normSrc }
  posBuf: new Float32Array(MAX_LIGHTS * 4),
  colBuf: new Float32Array(MAX_LIGHTS * 4),
  lastLightCount: 0,
  lastPlateKey: "",
};

function parseHexRgb(hex) {
  if (!hex || typeof hex !== "string") return [1, 0.85, 0.55];
  const h = hex.replace("#", "");
  if (h.length !== 6) return [1, 0.85, 0.55];
  const n = parseInt(h, 16);
  if (!Number.isFinite(n)) return [1, 0.85, 0.55];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.warn("stageLight shader compile error:", gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function ensureGL() {
  if (state.disabled || state.failed) return null;
  if (state.gl) return state.gl;
  if (typeof document === "undefined") { state.failed = true; return null; }
  // Allow explicit URL override ?relight=0 for instant A/B inspection
  if (typeof location !== "undefined" && /[?&]relight=0\b/.test(location.search || "")) {
    state.disabled = true;
    return null;
  }

  try {
    const c = document.createElement("canvas");
    c.width = W * GL_RES_SCALE;
    c.height = H * GL_RES_SCALE;
    const gl = c.getContext?.("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    if (!gl || typeof gl.getParameter !== "function" || !gl.getParameter(gl.VERSION)) {
      state.failed = true;
      return null;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) { state.failed = true; return null; }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("stageLight program link error:", gl.getProgramInfoLog(prog));
      state.failed = true;
      return null;
    }

    const vao = gl.createVertexArray();
    state.canvas = c;
    state.gl = gl;
    state.prog = prog;
    state.vao = vao;
    state.loc = {
      uAlbedo: gl.getUniformLocation(prog, "uAlbedo"),
      uNormalGloss: gl.getUniformLocation(prog, "uNormalGloss"),
      uPlateMap: gl.getUniformLocation(prog, "uPlateMap"),
      uAmbient: gl.getUniformLocation(prog, "uAmbient"),
      uLightCount: gl.getUniformLocation(prog, "uLightCount"),
      uLightPos: gl.getUniformLocation(prog, "uLightPos"),
      uLightCol: gl.getUniformLocation(prog, "uLightCol"),
    };

    c.addEventListener?.("webglcontextlost", (ev) => {
      ev.preventDefault();
      state.failed = true;
      state.gl = null;
      state.texCache.clear();
    });

    return gl;
  } catch (err) {
    console.warn("stageLight WebGL2 init skipped:", err);
    state.failed = true;
    return null;
  }
}

function uploadTexture(gl, source, repeatX) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeatX ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return tex;
}

function ensurePlateTextures(gl, plateKey, albedoSrc, normSrc, singleSpan) {
  const cached = state.texCache.get(plateKey);
  if (cached && cached.albedoSrc === albedoSrc && cached.normSrc === normSrc && cached.singleSpan === singleSpan) {
    return cached;
  }
  if (cached) {
    gl.deleteTexture(cached.albedoTex);
    gl.deleteTexture(cached.normTex);
  }
  const entry = {
    albedoTex: uploadTexture(gl, albedoSrc, !singleSpan),
    normTex: uploadTexture(gl, normSrc, !singleSpan),
    singleSpan,
    albedoSrc,
    normSrc,
  };
  state.texCache.set(plateKey, entry);
  return entry;
}

// Pure deterministic light collector for the shader (usable by tests even without WebGL2)
export function buildStageReliefLights(room, plateKey, visW, dynLights = []) {
  const cfg = PLATE_LIGHTING[plateKey] || PLATE_LIGHTING.plate;
  const singleSpan = !!cfg.singleSpan;
  const t = game.time || 0;
  const camX = game.camX || 0;
  const out = [];

  // 1. Hero subtle moving lantern / weapon aura so walking casts live relief across stone & floor
  const h = game.hero;
  if (h && h.hp > 0) {
    const hsx = h.x - camX;
    if (hsx >= -90 && hsx <= visW + 90) {
      const clsCol = h.classId === "swordsman" ? [1.0, 0.36, 0.44]
        : h.classId === "striker" ? [0.46, 0.82, 1.0]
        : h.classId === "ranger" ? [1.0, 0.78, 0.42]
        : [0.76, 0.56, 1.0];
      const forgedLv = game.progress?.forged?.[h.loadout?.weapon] || 0;
      const boost = forgedLv >= 10 ? 0.14 : forgedLv >= 7 ? 0.08 : 0;
      out.push({
        sx: hsx,
        sy: Math.max(40, Math.min(H - 6, h.z - h.h - 32)),
        z: 42,
        r: 118 + boost * 140,
        rgb: clsCol,
        strength: 0.36 + boost,
      });
    }
  }

  // 2. Dynamic combat lights (highest priority — Awakening pillars, slashes, blasts, boss rage)
  for (let i = 0; i < dynLights.length && out.length < MAX_LIGHTS; i++) {
    const dl = dynLights[i];
    const sx = dl.x - camX;
    const rad = Math.max(68, dl.r * 1.45);
    if (sx < -rad || sx > visW + rad) continue;
    const sy = Math.max(44, Math.min(FLOOR_BOT + 4, dl.z - 22));
    out.push({
      sx,
      sy,
      z: 36,
      r: rad,
      rgb: parseHexRgb(dl.color),
      strength: Math.min(1.45, dl.strength * 1.25),
    });
  }

  // 3. Static architectural stage lights (torches, windows, frost crystals, lava pools)
  const spanW = singleSpan ? Math.max(visW + 24, room?.width || W) : W;
  const maxCam = Math.max(1, (room?.width || W) - visW);
  const singleOx = singleSpan ? -camX * ((spanW - visW) / maxCam) : 0;
  const tileMin = singleSpan ? 0 : Math.floor((camX - 110) / W);
  const tileMax = singleSpan ? 0 : Math.floor((camX + visW + 110) / W);

  for (let tile = tileMin; tile <= tileMax && out.length < MAX_LIGHTS; tile++) {
    for (let i = 0; i < cfg.lights.length && out.length < MAX_LIGHTS; i++) {
      const l = cfg.lights[i];
      const sx = singleSpan
        ? singleOx + (l.x / W) * spanW
        : l.x + tile * W - camX;
      const rad = l.r * 1.85;
      if (sx < -rad || sx > visW + rad) continue;
      const flick = 1 - l.depth * (0.5 + 0.5 * Math.sin(Math.PI * 2 * (l.hz * t + l.phase)));
      const [r, g, b] = l.rgb;
      out.push({
        sx,
        sy: l.y,
        z: l.kind === "window" ? 56 : l.kind === "lava" ? 30 : 38,
        r: rad,
        rgb: [r / 255, g / 255, b / 255],
        strength: l.strength * flick * 1.15,
      });
    }
  }

  return out;
}

// Render the relit stage plate into `ctx` covering [0..visW, 0..H].
// Returns true when WebGL2 relief rendering succeeded, or false to fall back to flat Canvas 2D drawImage.
export function renderStagePlateRelit(ctx, room, plateKey, visW = W, dynLights = []) {
  const gl = ensureGL();
  if (!gl) return false;

  const albedoEntry = IMG.scene?.[plateKey] || IMG.scene?.plate;
  const normEntry = IMG.scene?.[`${plateKey}_normal`];
  const albedoSrc = albedoEntry?.img;
  const normSrc = normEntry?.img;
  if (!albedoSrc || !normSrc) return false;
  if ((albedoSrc.naturalWidth || albedoSrc.width || 0) < 32 || (normSrc.naturalWidth || normSrc.width || 0) < 32) {
    return false;
  }

  const cfg = PLATE_LIGHTING[plateKey] || PLATE_LIGHTING.plate;
  const singleSpan = !!cfg.singleSpan;
  const padX = 16; // Horizontal bleed margin so heavy screen shake never exposes an edge
  const drawW = visW + padX * 2;

  // Resize offscreen WebGL2 buffer only when drawW changes
  const tw = Math.max(W * GL_RES_SCALE, Math.round(drawW * GL_RES_SCALE));
  const th = H * GL_RES_SCALE;
  if (state.canvas.width !== tw || state.canvas.height !== th) {
    state.canvas.width = tw;
    state.canvas.height = th;
  }

  const texs = ensurePlateTextures(gl, plateKey, albedoSrc, normSrc, singleSpan);
  const lights = buildStageReliefLights(room, plateKey, visW, dynLights);
  const count = Math.min(MAX_LIGHTS, lights.length);
  for (let i = 0; i < count; i++) {
    const l = lights[i];
    const o = i * 4;
    state.posBuf[o] = l.sx + padX;
    state.posBuf[o + 1] = l.sy;
    state.posBuf[o + 2] = l.z;
    state.posBuf[o + 3] = l.r;
    state.colBuf[o] = l.rgb[0];
    state.colBuf[o + 1] = l.rgb[1];
    state.colBuf[o + 2] = l.rgb[2];
    state.colBuf[o + 3] = l.strength;
  }

  // Exact UV mapping matching renderBackground() in render.js (shifted left by padX)
  let uOffset, uScale;
  if (singleSpan) {
    const spanW = Math.max(visW + 24, room?.width || W);
    const maxCam = Math.max(1, (room?.width || W) - visW);
    const ox = -(game.camX || 0) * ((spanW - visW) / maxCam);
    uScale = 1 / spanW;
    uOffset = (-ox - padX) * uScale;
  } else {
    uScale = 1 / W;
    uOffset = ((game.camX || 0) - padX) * uScale;
  }

  const [ar, ag, ab] = cfg.ambient || [36, 32, 52];
  // Normalize ambient tint while preserving biome color mood, and keep base brightness rich
  const aMax = Math.max(1, ar, ag, ab);
  const baseKeep = plateKey === "town_plate" ? 0.80
    : plateKey === "forest_plate" ? 0.78
    : plateKey === "frost_plate" ? 0.75
    : 0.70;

  gl.viewport(0, 0, tw, th);
  gl.useProgram(state.prog);
  gl.bindVertexArray(state.vao);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texs.albedoTex);
  gl.uniform1i(state.loc.uAlbedo, 0);

  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, texs.normTex);
  gl.uniform1i(state.loc.uNormalGloss, 1);

  gl.uniform4f(state.loc.uPlateMap, uOffset, uScale, drawW, H);
  gl.uniform4f(state.loc.uAmbient, ar / aMax, ag / aMax, ab / aMax, baseKeep);
  gl.uniform1i(state.loc.uLightCount, count);
  if (count > 0) {
    gl.uniform4fv(state.loc.uLightPos, state.posBuf);
    gl.uniform4fv(state.loc.uLightCol, state.colBuf);
  }

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  // Composite the relit HD stage onto the main 2D game canvas
  ctx.drawImage(state.canvas, -padX, 0, drawW, H);
  state.lastLightCount = count;
  state.lastPlateKey = plateKey;
  return true;
}

export function getStageLightStatus() {
  return {
    active: !!state.gl && !state.disabled && !state.failed,
    disabled: state.disabled,
    failed: state.failed,
    lastLightCount: state.lastLightCount,
    lastPlateKey: state.lastPlateKey,
  };
}
