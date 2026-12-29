// Minimal deterministic browser stand-in: enough DOM/canvas/audio to run the real game in Node.
// Every canvas and audio call is folded into a hash, so two runs can be compared draw-for-draw.
import { createHash } from "node:crypto";
import fs from "node:fs";

export function makeEnv({ baseDir = "", seed = 7 } = {}) {
  let rng = seed;
  const env = { now: 0, randCount: 0, listeners: {}, frameLog: createHash("md5"), errors: [] };
  env.random = () => {
    env.randCount++;
    rng = (rng * 1103515245 + 12345) & 0x7fffffff;
    return rng / 0x7fffffff;
  };
  env.reseed = (s) => { rng = s; };

  const show = (v) => {
    if (typeof v === "number") {
      if (!Number.isFinite(v)) throw new Error("non-finite value passed to canvas/audio");
      return String(Math.round(v * 1e6) / 1e6);
    }
    if (v && typeof v === "object") return v.tag ? v.tag() : "obj";
    return String(v);
  };
  // Records calls and property writes on a fake API object
  const recorder = (sink, methods = {}) => new Proxy({}, {
    get: (t, k) => k in methods ? methods[k] : k in t ? t[k] : (...a) => { sink(`${String(k)}(${a.map(show)})`); },
    set: (t, k, v) => { sink(`${String(k)}=${show(v)}`); t[k] = v; return true; },
  });

  const makeCanvas = (isMain) => {
    let ops = createHash("md5"), digest = null;
    const sink = isMain ? (s) => env.frameLog.update(s + ";") : (s) => { ops.update(s + ";"); digest = null; };
    const ctx = recorder(sink, {
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (im) => sink("put" + createHash("md5").update(im.data).digest("hex")),
      createRadialGradient: (...a) => { sink("grad" + a); return { addColorStop: (p, c) => sink(`stop${p}${c}`) }; },
    });
    return { width: 0, height: 0, getContext: () => ctx,
      tag: () => digest ??= createHash("md5").update(ops.copy().digest("hex")).digest("hex") };
  };

  const element = (id) => {
    const classes = new Set();
    return Object.assign(id === "game" ? makeCanvas(true) : {}, {
      id, style: {}, dataset: {}, textContent: "", on: {},
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
        toggle: (c, f) => (f ?? !classes.has(c)) ? classes.add(c) : classes.delete(c) },
      addEventListener(k, f) { (this.on[k] ??= []).push(f); },
      querySelector: () => null,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 88, height: 88 }),
    });
  };
  const byId = {};
  const listen = (k, f) => (env.listeners[k] ??= []).push(f);

  const audioNode = () => recorder((s) => env.frameLog.update("A" + s), {
    frequency: recorder((s) => env.frameLog.update("F" + s)), gain: recorder((s) => env.frameLog.update("G" + s)),
    connect: () => {},
  });
  class AudioContext {
    state = "running"; sampleRate = 1000; destination = {};
    get currentTime() { return env.now / 1000; }
    createBuffer(_, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { return audioNode(); }
    createBiquadFilter() { return audioNode(); }
    createGain() { return audioNode(); }
    createOscillator() { return audioNode(); }
  }

  const store = {};
  const globals = {
    document: {
      getElementById: (id) => byId[id] ??= element(id),
      createElement: (tag) => tag === "canvas" ? makeCanvas(false) : element(""),
      querySelectorAll: () => [], body: element("body"), addEventListener: listen,
    },
    navigator: { maxTouchPoints: 0 },
    performance: { now: () => env.now },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    Image: class {
      set src(v) {
        const buf = v.startsWith("data:") ? Buffer.from(v.split(",")[1], "base64") : fs.readFileSync(baseDir + v);
        this.width = buf.readUInt32BE(16); this.height = buf.readUInt32BE(20);
        const t = createHash("md5").update(buf).digest("hex");
        this.tag = () => t;
        queueMicrotask(() => this.onload());
      }
    },
    requestAnimationFrame: (f) => { env.raf = f; },
  };
  globals.window = Object.assign(Object.create(null), globals, {
    AudioContext, addEventListener: listen, matchMedia: () => ({ matches: false }),
  });
  env.store = store;
  env.globals = globals;
  env.fire = (k, e) => (env.listeners[k] || []).forEach((f) => f({ preventDefault() {}, repeat: false, ...e }));
  env.takeFrame = () => { const h = env.frameLog.digest("hex"); env.frameLog = createHash("md5"); return h; };
  return env;
}
