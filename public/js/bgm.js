// Original DNF-inspired Hi-bit Web Audio BGM Synthesizer
// Uses only standard AudioContext nodes (Oscillator, Gain, BiquadFilter, BufferSource)
// so it runs with zero external audio files and works in browsers & deterministic Node tests.

const NOTE_CACHE = new Map();
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function freq(note) {
  if (!note || note === "-") return 0;
  let f = NOTE_CACHE.get(note);
  if (f !== undefined) return f;
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(note);
  if (!m) return 0;
  let semi = SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  const midi = (Number(m[3]) + 1) * 12 + semi;
  f = 440 * Math.pow(2, (midi - 69) / 12);
  NOTE_CACHE.set(note, f);
  return f;
}

// 16th-note step patterns (64 steps = 4 bars of 4/4)
// Each track evokes a classic Arad / Hi-bit arcade atmosphere with 100% original melodies.
const TRACKS = {
  // Title / Character Select: Gothic fantasy harp & shimmering strings (D minor, 96 BPM)
  title: {
    bpm: 96,
    steps: 64,
    leadWave: "triangle",
    leadVol: 0.17,
    leadCutoff: 2400,
    arpWave: "sine",
    arpVol: 0.11,
    bassWave: "triangle",
    bassVol: 0.18,
    bassCutoff: 520,
    padWave: "sawtooth",
    padVol: 0.055,
    padCutoff: 680,
    drums: false,
    lead: [
      "A4","-","-","-","D5","-","E5","-","F5","-","-","E5","D5","-","C5","-",
      "D5","-","-","-","A4","-","-","-","G4","-","A4","-","Bb4","-","A4","-",
      "C5","-","-","-","E5","-","F5","-","G5","-","-","F5","E5","-","D5","-",
      "E5","-","-","-","C#5","-","A4","-","A4","-","-","-","-","-","-","-",
    ],
    arp: [
      "D4","F4","A4","D5","A4","F4","D4","A4","D4","F4","A4","E5","A4","F4","E4","A4",
      "Bb3","D4","F4","Bb4","F4","D4","Bb3","F4","G3","Bb3","D4","G4","D4","Bb3","G3","D4",
      "C4","E4","G4","C5","G4","E4","C4","G4","A3","C4","E4","A4","E4","C4","A3","E4",
      "A3","C#4","E4","A4","G4","E4","C#4","E4","A3","E4","A4","C#5","A4","E4","C#4","-",
    ],
    bass: [
      "D2","-","-","-","-","-","-","-","D2","-","-","-","-","-","C2","-",
      "Bb1","-","-","-","-","-","-","-","G1","-","-","-","-","-","-","-",
      "C2","-","-","-","-","-","-","-","A1","-","-","-","-","-","-","-",
      "A1","-","-","-","-","-","-","-","A1","-","-","-","C#2","-","-","-",
    ],
    pad: [
      ["D3","F3","A3"], null, null, null, null, null, null, null,
      ["D3","F3","A3"], null, null, null, null, null, null, null,
      ["Bb2","D3","F3"], null, null, null, null, null, null, null,
      ["G2","Bb2","D3"], null, null, null, null, null, null, null,
      ["C3","E3","G3"], null, null, null, null, null, null, null,
      ["A2","C3","E3"], null, null, null, null, null, null, null,
      ["A2","C#3","E3"], null, null, null, null, null, null, null,
      ["A2","E3","G3"], null, null, null, null, null, null, null,
    ],
  },

  // Camp / Altar Safe Haven: Cozy medieval acoustic lute & flute (A minor, 88 BPM)
  camp: {
    bpm: 88,
    steps: 64,
    leadWave: "sine",
    leadVol: 0.16,
    leadCutoff: 2000,
    arpWave: "triangle",
    arpVol: 0.11,
    bassWave: "triangle",
    bassVol: 0.16,
    bassCutoff: 460,
    padWave: "triangle",
    padVol: 0.05,
    padCutoff: 600,
    drums: false,
    lead: [
      "E5","-","-","D5","C5","-","B4","-","A4","-","-","-","E4","-","-","-",
      "F4","-","G4","-","A4","-","C5","-","B4","-","-","-","-","-","-","-",
      "E5","-","-","G5","F5","-","E5","-","D5","-","C5","-","B4","-","A4","-",
      "G4","-","A4","-","B4","-","G4","-","A4","-","-","-","-","-","-","-",
    ],
    arp: [
      "A3","E4","A4","C5","E4","A4","C5","E4","A3","E4","A4","B4","E4","A4","E4","C4",
      "F3","C4","F4","A4","C4","F4","A4","C4","G3","D4","G4","B4","D4","G4","D4","B3",
      "C4","G4","C5","E5","G4","C5","G4","E4","D4","A4","D5","F5","A4","D5","A4","F4",
      "E3","B3","E4","G#4","B3","E4","G#4","B3","A3","E4","A4","C5","E4","A4","-","-",
    ],
    bass: [
      "A2","-","-","-","-","-","-","-","A2","-","-","-","G2","-","-","-",
      "F2","-","-","-","-","-","-","-","G2","-","-","-","-","-","-","-",
      "C2","-","-","-","-","-","-","-","D2","-","-","-","-","-","-","-",
      "E2","-","-","-","-","-","-","-","A2","-","-","-","-","-","-","-",
    ],
    pad: [
      ["A2","C3","E3"], null, null, null, null, null, null, null,
      null, null, null, null, null, null, null, null,
      ["F2","A2","C3"], null, null, null, null, null, null, null,
      ["G2","B2","D3"], null, null, null, null, null, null, null,
      ["C3","E3","G3"], null, null, null, null, null, null, null,
      ["D3","F3","A3"], null, null, null, null, null, null, null,
      ["E2","G#2","B2"], null, null, null, null, null, null, null,
      ["A2","C3","E3"], null, null, null, null, null, null, null,
    ],
  },

  // Dungeon Combat (1-1 / 1-2): High-energy Hi-bit DNF synth-rock (E minor, 144 BPM)
  dungeon: {
    bpm: 144,
    steps: 64,
    leadWave: "square",
    leadLayer: "sawtooth",
    leadVol: 0.13,
    leadCutoff: 2800,
    arpWave: "sawtooth",
    arpVol: 0.065,
    bassWave: "sawtooth",
    bassVol: 0.19,
    bassCutoff: 780,
    padWave: "sawtooth",
    padVol: 0.045,
    padCutoff: 900,
    drums: "rock",
    lead: [
      "E5","-","E5","G5","F#5","-","E5","-","B4","-","D5","-","E5","-","-","-",
      "G5","-","F#5","E5","D5","-","B4","-","A4","-","B4","-","D5","-","-","-",
      "E5","-","E5","G5","A5","-","G5","F#5","E5","-","D5","-","B4","-","-","-",
      "C5","-","D5","-","E5","-","G5","-","F#5","-","E5","D5","B4","-","-","-",
    ],
    arp: [
      "E4","B4","E5","B4","E4","B4","E5","B4","E4","B4","E5","B4","D4","A4","D5","A4",
      "C4","G4","C5","G4","C4","G4","C5","G4","D4","A4","D5","A4","D4","A4","F#4","A4",
      "E4","B4","E5","B4","E4","B4","E5","B4","G4","D5","G5","D5","G4","D5","B4","D5",
      "C4","G4","C5","G4","D4","A4","D5","A4","B3","F#4","B4","F#4","B3","F#4","D#4","F#4",
    ],
    bass: [
      "E2","E2","-","E2","E2","-","G2","-","E2","E2","-","E2","D2","-","B1","-",
      "C2","C2","-","C2","C2","-","G2","-","D2","D2","-","D2","F#2","-","D2","-",
      "E2","E2","-","E2","G2","-","A2","-","G2","G2","-","G2","F#2","-","D2","-",
      "C2","C2","-","C2","D2","D2","-","D2","B1","B1","-","B1","B1","D#2","F#2","-",
    ],
    pad: [
      ["E3","B3"], null, null, null, null, null, null, null,
      null, null, null, null, ["D3","A3"], null, null, null,
      ["C3","G3"], null, null, null, null, null, null, null,
      ["D3","A3"], null, null, null, null, null, null, null,
      ["E3","B3"], null, null, null, null, null, null, null,
      ["G3","D4"], null, null, null, null, null, null, null,
      ["C3","G3"], null, null, null, ["D3","A3"], null, null, null,
      ["B2","F#3"], null, null, null, null, null, null, null,
    ],
  },

  // Boss Throne: Heavy gothic organ metal + double-kick gallop (D harmonic minor, 160 BPM)
  boss: {
    bpm: 160,
    steps: 64,
    leadWave: "sawtooth",
    leadLayer: "square",
    leadVol: 0.145,
    leadCutoff: 3400,
    arpWave: "square",
    arpVol: 0.075,
    bassWave: "sawtooth",
    bassVol: 0.21,
    bassCutoff: 900,
    padWave: "sawtooth",
    padVol: 0.06,
    padCutoff: 1150,
    drums: "metal",
    lead: [
      "D5","-","F5","E5","D5","-","A4","-","Bb4","-","A4","G4","A4","-","-","-",
      "D5","-","F5","G5","A5","-","Bb5","A5","G5","-","F5","E5","F5","-","E5","-",
      "D5","E5","F5","G5","A5","-","A5","-","Bb5","-","A5","G5","F5","-","E5","D5",
      "C#5","-","E5","-","G5","-","Bb5","A5","G5","F5","E5","C#5","D5","-","-","-",
    ],
    arp: [
      "D4","A4","D5","A4","F4","A4","D5","A4","D4","A4","D5","A4","C#4","A4","E5","A4",
      "Bb3","F4","Bb4","F4","G3","D4","G4","D4","A3","E4","A4","E4","A3","C#4","E4","A4",
      "D4","F4","A4","D5","F4","A4","D5","F5","G4","Bb4","D5","G5","F4","A4","D5","F5",
      "A3","C#4","E4","A4","C#4","E4","G4","Bb4","A4","G4","E4","C#4","D4","A4","D5","-",
    ],
    bass: [
      "D2","D2","D2","-","D2","D2","F2","E2","D2","D2","D2","-","C#2","C#2","A1","-",
      "Bb1","Bb1","Bb1","-","G1","G1","G1","-","A1","A1","A1","-","A1","C#2","E2","-",
      "D2","D2","F2","D2","A2","A2","G2","F2","G2","G2","Bb2","G2","F2","F2","E2","D2",
      "A1","A1","C#2","A1","E2","E2","G2","E2","A1","C#2","E2","G2","D2","D2","D2","-",
    ],
    pad: [
      ["D3","F3","A3"], null, null, null, null, null, null, null,
      null, null, null, null, ["A2","C#3","E3"], null, null, null,
      ["Bb2","D3","F3"], null, null, null, ["G2","Bb2","D3"], null, null, null,
      ["A2","C#3","E3"], null, null, null, null, null, null, null,
      ["D3","F3","A3"], null, null, null, null, null, null, null,
      ["G2","Bb2","D3"], null, null, null, ["F2","A2","D3"], null, null, null,
      ["A2","C#3","E3"], null, null, null, ["A2","E3","G3"], null, null, null,
      ["A2","C#3","G3"], null, null, null, ["D3","F3","A3"], null, null, null,
    ],
  },

  // Victory Fanfare Loop (D major, 122 BPM)
  victory: {
    bpm: 122,
    steps: 32,
    leadWave: "square",
    leadLayer: "triangle",
    leadVol: 0.14,
    leadCutoff: 2800,
    arpWave: "triangle",
    arpVol: 0.09,
    bassWave: "triangle",
    bassVol: 0.17,
    bassCutoff: 600,
    padWave: "sawtooth",
    padVol: 0.05,
    padCutoff: 950,
    drums: "rock",
    lead: [
      "D5","-","F#5","-","A5","-","-","G5","F#5","-","A5","-","D6","-","-","-",
      "B5","-","A5","G5","F#5","-","E5","-","F#5","-","A5","-","D5","-","-","-",
    ],
    arp: [
      "D4","F#4","A4","D5","A4","F#4","D4","A4","A3","D4","F#4","A4","D5","A4","F#4","D4",
      "G3","B3","D4","G4","A3","C#4","E4","A4","D4","F#4","A4","D5","A4","F#4","D4","-",
    ],
    bass: [
      "D2","-","-","-","A2","-","-","-","D2","-","-","-","F#2","-","-","-",
      "G2","-","-","-","A2","-","-","-","D2","-","A2","-","D2","-","-","-",
    ],
    pad: [
      ["D3","F#3","A3"], null, null, null, null, null, null, null,
      ["D3","F#3","A3"], null, null, null, null, null, null, null,
      ["G2","B2","D3"], null, null, null, ["A2","C#3","E3"], null, null, null,
      ["D3","F#3","A3"], null, null, null, null, null, null, null,
    ],
  },
};

const STORAGE_KEY = "crimson-blade-bgm-muted";

class BgmEngine {
  constructor() {
    this.ctx = null;
    this.bus = null;
    this.noiseBuf = null;
    this.muted = false;
    this.trackId = null;
    this.stepIdx = 0;
    this.nextTime = 0;
    this.tempoMul = 1;
    this.duck = 1;
    this.hidden = false;
    try {
      this.muted = localStorage.getItem(STORAGE_KEY) === "1";
    } catch {}
  }

  attach(audioCtx, dest = null) {
    if (!audioCtx || this.ctx === audioCtx) return;
    this.ctx = audioCtx;
    this.bus = this.ctx.createGain();
    this.bus.gain.value = this._targetGain();
    this.bus.connect(dest || this.ctx.destination);
    // Reusable short noise buffer for hi-hat & snare
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.25));
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.nextTime = this.ctx.currentTime + 0.04;
  }

  _targetGain() {
    if (this.muted || this.hidden || !this.trackId) return 0;
    return 0.26 * this.duck;
  }

  _syncGain() {
    if (!this.bus || !this.ctx) return;
    const t = this.ctx.currentTime;
    const g = this._targetGain();
    this.bus.gain.setValueAtTime(g, t);
  }

  setMuted(flag) {
    this.muted = !!flag;
    try { localStorage.setItem(STORAGE_KEY, this.muted ? "1" : "0"); } catch {}
    this._syncGain();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setHidden(hidden) {
    this.hidden = !!hidden;
    this._syncGain();
  }

  setDuck(level) {
    if (Math.abs(this.duck - level) < 0.01) return;
    this.duck = level;
    this._syncGain();
  }

  setTrack(id, tempoMul = 1) {
    const nextId = id && TRACKS[id] ? id : null;
    this.tempoMul = tempoMul;
    if (this.trackId === nextId) return;
    this.trackId = nextId;
    this.stepIdx = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.05;
    this._syncGain();
  }

  // Call from main loop (or test harness); schedules upcoming 16th notes with tight lookahead.
  update() {
    if (!this.ctx || !this.bus || this.muted || this.hidden || !this.trackId) return;
    if (this.ctx.state === "suspended") return;
    const track = TRACKS[this.trackId];
    if (!track) return;

    const now = this.ctx.currentTime;
    const stepDur = 60 / (track.bpm * this.tempoMul) / 4;
    if (this.nextTime < now - 0.15) this.nextTime = now + 0.02;

    const lookahead = now + 0.14;
    let guard = 0;
    while (this.nextTime < lookahead && guard++ < 8) {
      this._scheduleStep(track, this.stepIdx, this.nextTime, stepDur);
      this.stepIdx = (this.stepIdx + 1) % track.steps;
      this.nextTime += stepDur;
    }
  }

  _playVoice(wave, hz, t, dur, vol, cutoff = 0, attack = 0.008) {
    if (!hz || vol <= 0) return;
    const osc = this.ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, t);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(attack, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    if (cutoff > 0) {
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(cutoff, t);
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(this.bus);
    osc.start(t);
    osc.stop(t + dur + 0.015);
  }

  _playKick(t, vol = 0.34) {
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(148, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(g);
    g.connect(this.bus);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  _playSnare(t, vol = 0.16) {
    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(1400, t);
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(5200, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.bus);
      src.start(t);
      src.stop(t + 0.12);
    }
    this._playVoice("triangle", 195, t, 0.07, vol * 0.55, 900, 0.003);
  }

  _playHat(t, open = false, vol = 0.065) {
    if (!this.noiseBuf) return;
    const dur = open ? 0.11 : 0.038;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(6200, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(hp); hp.connect(g); g.connect(this.bus);
    src.start(t);
    src.stop(t + dur + 0.01);
  }

  _scheduleStep(tr, idx, t, sd) {
    // Lead melody (look ahead over "-" holds for natural sustain)
    const leadNote = tr.lead[idx];
    if (leadNote && leadNote !== "-") {
      let hold = 1;
      while (hold < 6 && tr.lead[(idx + hold) % tr.steps] === "-") hold++;
      const dur = sd * hold * 0.92;
      const hz = freq(leadNote);
      this._playVoice(tr.leadWave, hz, t, dur, tr.leadVol, tr.leadCutoff, 0.009);
      if (tr.leadLayer) {
        this._playVoice(tr.leadLayer, hz * 1.003, t, dur * 0.88, tr.leadVol * 0.45, tr.leadCutoff * 0.85, 0.012);
      }
    }

    // Arpeggio / Pluck layer
    const arpNote = tr.arp?.[idx];
    if (arpNote && arpNote !== "-") {
      this._playVoice(tr.arpWave, freq(arpNote), t, sd * 1.35, tr.arpVol, 2200, 0.005);
    }

    // Driving Bassline
    const bassNote = tr.bass?.[idx];
    if (bassNote && bassNote !== "-") {
      let hold = 1;
      while (hold < 4 && tr.bass[(idx + hold) % tr.steps] === "-") hold++;
      this._playVoice(tr.bassWave, freq(bassNote), t, sd * hold * 0.88, tr.bassVol, tr.bassCutoff, 0.005);
    }

    // Chord Pad / Gothic Organ hits
    const chord = tr.pad?.[idx];
    if (chord) {
      const padDur = sd * 7.8;
      for (const n of chord) {
        this._playVoice(tr.padWave, freq(n), t, padDur, tr.padVol, tr.padCutoff, 0.03);
      }
    }

    // Drums
    const beat = idx % 16;
    if (tr.drums === "rock") {
      if (beat === 0 || beat === 6 || beat === 8 || beat === 14) this._playKick(t, 0.34);
      if (beat === 4 || beat === 12) this._playSnare(t, 0.16);
      if (beat % 2 === 0) this._playHat(t, beat === 14, beat % 4 === 0 ? 0.075 : 0.05);
    } else if (tr.drums === "metal") {
      // Aggressive double-kick gallop
      if (beat === 0 || beat === 1 || beat === 3 || beat === 6 || beat === 8 || beat === 9 || beat === 11 || beat === 14) {
        this._playKick(t, beat % 4 === 0 ? 0.36 : 0.25);
      }
      if (beat === 4 || beat === 12 || (idx === 62)) this._playSnare(t, 0.19);
      this._playHat(t, beat === 14, beat % 2 === 0 ? 0.08 : 0.042);
    }
  }
}

export const bgm = new BgmEngine();
export const BGM_TRACKS = Object.keys(TRACKS);
