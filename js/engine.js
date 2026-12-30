'use strict';
/* Samples: original file bytes live in IndexedDB, decoded audio in memory. */
const Store = {
  db: null, mem: new Map(),
  open() {
    return this.db ||= new Promise((ok, no) => {
      const r = indexedDB.open('beat-maker', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  },
  async run(mode, fn) {
    const db = await this.open();
    return new Promise((ok, no) => { const tx = db.transaction('kv', mode), q = fn(tx.objectStore('kv')); tx.oncomplete = () => ok(q.result); tx.onerror = tx.onabort = () => no(tx.error); });
  },
  async get(k) { try { const v = await this.run('readonly', s => s.get(k)); if (v !== undefined) return v; } catch { /* storage blocked: fall back to memory */ } return this.mem.get(k); },
  async set(k, v) { this.mem.set(k, v); try { await this.run('readwrite', s => s.put(v, k)); return true; } catch { return false; } },
};

const Buffers = {
  cache: new Map(), raw: new Map(), missing: new Set(),
  // Returns an AudioBuffer for a drum or sample channel, or null while a sample is not available.
  get(c) {
    const rev = c.p.rev ? 1 : 0, key = c.kind + c.src + rev;
    let b = this.cache.get(key);
    if (b) return b;
    if (c.kind === 'drum') {
      const d = DRUM_BY[c.src].make(44100);
      b = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: 44100 });
      b.copyToChannel(rev ? d.reverse() : d, 0);
    } else {
      const src = this.raw.get(c.src);
      if (!src) return null;
      if (!rev) return src;
      b = new AudioBuffer({ length: src.length, numberOfChannels: src.numberOfChannels, sampleRate: src.sampleRate });
      for (let i = 0; i < src.numberOfChannels; i++) b.copyToChannel(src.getChannelData(i).slice().reverse(), i);
    }
    this.cache.set(key, b);
    return b;
  },
  async decode(bytes) { return new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes.slice(0)); },
  async load(id) {
    if (this.raw.has(id)) return true;
    const s = await Store.get('sample:' + id);
    if (s) try { this.raw.set(id, await this.decode(s)); this.missing.delete(id); return true; } catch { /* unreadable audio counts as missing */ }
    this.missing.add(id);
    return false;
  },
  async loadAll(p) { await Promise.all([...new Set(p.channels.filter(c => c.kind === 'sample').map(c => c.src))].map(id => this.load(id))); },
};

/* Recorded instruments, each loaded the first time a project uses it. */
const Banks = {
  ready: {}, jobs: {},
  used: p => [...new Set(p.channels.filter(c => c.kind === 'grand').map(c => bankOf(c.src)))],
  load(name) {
    return this.jobs[name] ||= (async () => {
      const b = BANKS[name], z = {}, list = []; for (const lay of b.layers) { z[lay] = {}; for (const k of b.keys) list.push([lay, k]); }
      let i = 0;
      const next = async () => {
        while (i < list.length) {
          const [lay, k] = list[i++], r = await fetch(`audio/${name}/${lay}${k}.mp3`); if (!r.ok) throw new Error('Sound file missing');
          const buf = await Buffers.decode(await r.arrayBuffer()), d = buf.getChannelData(0); let pk = 0; for (let j = 0; j < Math.min(d.length, 22050); j++) pk = Math.max(pk, Math.abs(d[j]));
          const th = Math.max(0.004, pk * 0.02); let off = 0; while (off < 8000 && Math.abs(d[off]) < th) off++;
          z[lay][k] = { buf, off: Math.max(0, off / buf.sampleRate - 0.002) };
        }
      };
      await Promise.all([next(), next(), next(), next(), next(), next()]); this.ready[name] = z;
    })().catch(() => { delete this.jobs[name]; throw new Error(`The ${BANKS[name].label} could not be loaded. Check your connection and try again.`); });
  },
  loadAll(p) { return Promise.all(this.used(p).map(n => this.load(n))); },
  ensure(p) {
    for (const n of this.used(p)) if (!this.ready[n] && !this.jobs[n]) { const l = BANKS[n].label; toast('Loading the ' + l); this.load(n).then(() => toast(l[0].toUpperCase() + l.slice(1) + ' ready'), e => toast(e.message)); }
  },
  zone(name, k, v, lay) { const b = BANKS[name], root = b.keys.reduce((x, y) => Math.abs(y - k) < Math.abs(x - k) ? y : x); return [this.ready[name][b.layers.length < 2 ? '' : lay === 1 || (!lay && v < 0.65) ? 's' : 'h'][root], root]; },
};

const curves = new Map();
function driveCurve(amt) {
  const q = Math.round(amt * 50);
  if (!q) return null;
  if (!curves.has(q)) {
    const k = 1 + q / 50 * 11, c = new Float32Array(2049), n = Math.pow(0.35 / Math.tanh(k * 0.35), 0.75); // keeps loudness roughly steady
    for (let i = 0; i < 2049; i++) c[i] = Math.tanh(k * (i / 1024 - 1)) * n;
    curves.set(q, c);
  }
  return curves.get(q);
}
// Input is halved first, so the curve covers -2..2: straight up to 0.7, then bending towards 0.98.
const LIMIT_CURVE = (() => { const c = new Float32Array(8193); for (let i = 0; i < 8193; i++) { const x = (i / 4096 - 1) * 2, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28)); } return c; })();

/* One complete signal path. The live player and the exporter both build it, so an export sounds like playback. */
class Graph {
  constructor(ctx, live) {
    this.ctx = ctx; this.live = live; this.ch = new Map(); this.strips = []; this.voices = new Set(); this.last = new Map();
    const N = (t, o) => { const n = ctx['create' + t](); for (const k in o) if (n[k] instanceof AudioParam) n[k].value = o[k]; else n[k] = o[k]; return n; };
    this.N = N;
    this.out = N('Gain');
    const lim = N('DynamicsCompressor', { threshold: -4, knee: 3, ratio: 16, attack: 0.002, release: 0.12 }), half = N('Gain', { gain: 0.5 }), clip = N('WaveShaper', { curve: LIMIT_CURVE });
    lim.connect(half).connect(clip).connect(this.out);
    this.out.connect(ctx.destination);
    for (let i = 0; i <= INSERTS; i++) this.strips.push(this.makeStrip(i ? this.strips[0].in : lim));
    // Ping-pong delay
    this.dIn = N('Gain', { channelCount: 1, channelCountMode: 'explicit' }); this.dL = ctx.createDelay(4); this.dR = ctx.createDelay(4); this.dFb = N('Gain');
    const dLp = N('BiquadFilter', { type: 'lowpass', frequency: 4200 }), merge = ctx.createChannelMerger(2);
    this.dIn.connect(this.dL); this.dL.connect(this.dR); this.dR.connect(dLp).connect(this.dFb).connect(this.dL);
    this.dL.connect(merge, 0, 0); this.dR.connect(merge, 0, 1); merge.connect(this.strips[0].in);
    // Reverb
    this.rIn = N('BiquadFilter', { type: 'highpass', frequency: 180 }); this.conv = ctx.createConvolver();
    this.rIn.connect(this.conv).connect(this.strips[0].in);
    for (const s of this.strips.slice(1)) { s.fader.connect(s.dly).connect(this.dIn); s.fader.connect(s.rev).connect(this.rIn); }
    const nz = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), r = rng(77), d = nz.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = r() * 0.6;
    this.noise = nz;
    if (live) { const n = N('Gain'); n.connect(this.strips[0].in); this.ch.set('preview', { in: n, gain: n, on: true }); }
  }
  makeStrip(dest) {
    const N = this.N, s = {
      in: N('Gain'), drive: N('WaveShaper', { oversample: '2x' }), hp: N('BiquadFilter', { type: 'highpass', frequency: 10 }), lp: N('BiquadFilter', { type: 'lowpass', frequency: 20000 }),
      lo: N('BiquadFilter', { type: 'lowshelf', frequency: 160 }), mid: N('BiquadFilter', { type: 'peaking', frequency: 1100, Q: 0.8 }), hi: N('BiquadFilter', { type: 'highshelf', frequency: 5500 }),
      comp: N('DynamicsCompressor', { attack: 0.008, release: 0.16, knee: 8 }), trim: N('Gain'), post: N('Gain'), duck: N('Gain'), pan: N('StereoPanner'), fader: N('Gain'), dly: N('Gain', { gain: 0 }), rev: N('Gain', { gain: 0 }), an: null, compOn: null,
    };
    s.in.connect(s.drive).connect(s.hp).connect(s.lp).connect(s.lo).connect(s.mid).connect(s.hi);
    s.post.connect(s.duck).connect(s.pan).connect(s.fader).connect(dest);
    s.comp.connect(s.trim);
    if (this.live) { s.an = N('Analyser', { fftSize: 1024 }); s.fader.connect(s.an); }
    return s;
  }
  set(param, v) {
    if (param._v === v) return;
    if (this.live && param._v !== undefined) param.setTargetAtTime(v, this.ctx.currentTime, 0.012); else param.value = v;
    param._v = v;
  }
  sync(P) {
    const solo = P.mixer.some((m, i) => i && m.solo), cs = P.channels.some(c => c.solo);
    P.mixer.forEach((m, i) => {
      const s = this.strips[i], set = (a, b) => this.set(a, b);
      const cv = driveCurve(m.drive); if (s.drive.curve !== cv && s.cv !== cv) { s.drive.curve = cv; s.cv = cv; }
      set(s.hp.frequency, m.filt > 0.02 ? 20 * Math.pow(300, m.filt) : 10);
      set(s.lp.frequency, m.filt < -0.02 ? 20000 * Math.pow(0.008, -m.filt) : 20000);
      set(s.lo.gain, m.lo); set(s.mid.gain, m.mid); set(s.hi.gain, m.hi);
      set(s.comp.threshold, -4 - 32 * m.comp); set(s.comp.ratio, 1 + 7 * m.comp);
      // The browser's compressor adds its own make-up gain; take part of it back so the knob controls punch more than volume.
      set(s.trim.gain, Math.pow(10, -0.36 * (4 + 32 * m.comp) * (1 - 1 / (1 + 7 * m.comp)) / 20));
      const on = m.comp > 0.01;
      if (s.compOn !== on) { s.hi.disconnect(); s.trim.disconnect(); if (on) { s.hi.connect(s.comp); s.trim.connect(s.post); } else s.hi.connect(s.post); s.compOn = on; }
      set(s.pan.pan, m.pan);
      set(s.fader.gain, m.mute || (i && solo && !m.solo) ? 0 : m.vol * m.vol * 1.25);
      set(s.dly.gain, m.dly * 0.9); set(s.rev.gain, m.rev);
    });
    const beat = 60 / P.bpm, dt = Math.min(3.9, P.dlyTime * beat);
    this.set(this.dL.delayTime, dt); this.set(this.dR.delayTime, dt); this.set(this.dFb.gain, P.dlyFb);
    if (this.rs !== P.revSize) { this.rs = P.revSize; this.conv.buffer = this.impulse(P.revSize); }
    const seen = new Set();
    for (const c of P.channels) {
      seen.add(c.id);
      let n = this.ch.get(c.id);
      if (!n) {
        n = { in: this.N('Gain'), drv: this.N('WaveShaper'), pan: this.N('StereoPanner'), gain: this.N('Gain'), ins: -1 };
        n.in.connect(n.drv).connect(n.pan).connect(n.gain);
        this.ch.set(c.id, n);
      }
      const cv = driveCurve(c.p.drv); if (n.cv !== cv) { n.drv.curve = cv; n.cv = cv; }
      this.set(n.pan.pan, c.pan);
      n.on = !(c.mute || (cs && !c.solo));
      this.set(n.gain.gain, n.on ? c.vol * c.vol * 1.25 : 0);
      if (n.ins !== c.ins) { n.gain.disconnect(); n.gain.connect(this.strips[c.ins].in); n.ins = c.ins; }
    }
    for (const [id, n] of this.ch) if (!seen.has(id) && id !== 'preview') { n.gain.disconnect(); this.ch.delete(id); this.last.delete(id); }
  }
  impulse(sec) {
    const sr = this.ctx.sampleRate, n = Math.ceil(sr * sec), b = this.ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) {
      const r = rng(91 + c * 13), d = b.getChannelData(c); let y = 0;
      for (let i = 0; i < n; i++) { const t = i / n, k = 0.75 - 0.6 * t; y += k * (r() - y); d[i] = i < sr * 0.012 ? 0 : y * Math.pow(1 - t, 3); }
    }
    return b;
  }
  /* Start one note. dur is in seconds; Infinity holds it until voice.release(). */
  trigger(P, c, k, v, t, dur) {
    const n = this.ch.get(c.id); if (!n) return null;
    const ctx = this.ctx, p = c.p, amp = this.N('Gain', { gain: 0 }), rel = this.N('Gain'), nodes = [];
    amp.connect(rel).connect(n.in);
    const lvl = Math.pow(v, 1.4);
    let end;
    const voice = { c: c.id, start: t, end: 0, group: p.cut, rel, nodes };
    const stopAll = at => { for (const x of nodes) try { x.stop(at); } catch { /* not started */ } voice.end = Math.min(voice.end, at); };
    voice.kill = at => { if (at >= voice.end) return; at = Math.max(at, ctx.currentTime); rel.gain.cancelScheduledValues(at); rel.gain.setTargetAtTime(0, at, 0.004); stopAll(at + 0.04); };
    if (c.kind === 'synth') {
      const f = 440 * Math.pow(2, (k + p.oct * 12 - 69) / 12), prev = this.last.get(c.id);
      if (p.mono && prev && prev.voice.start < t && prev.voice.end > t) prev.voice.kill(t);
      const slide = p.glide > 0.001 && prev && prev.off > t - 0.02 && prev.voice.start < t ? prev.f : 0;
      const pitch = (o, mul) => {
        o.frequency.setValueAtTime((slide || f) * mul, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(f * mul, t + p.glide);
      };
      const flt = this.N('BiquadFilter', { type: 'lowpass' }); flt.Q.value = p.res;
      const top = Math.min(18000, p.cutoff * Math.pow(2, p.env));
      flt.frequency.setValueAtTime(p.env > 0.01 ? top : p.cutoff, t);
      if (p.env > 0.01) flt.frequency.setTargetAtTime(p.cutoff, t, p.fd / 3);
      flt.connect(amp);
      const osc = (type, mul, cents, gain, pan) => {
        const o = ctx.createOscillator(), g = this.N('Gain', { gain }); o.type = type; pitch(o, mul); o.detune.setValueAtTime(cents + p.pun * 1200, t);
        if (p.pun > 0.01) o.detune.setTargetAtTime(cents, t, 0.018);
        o.connect(g);
        if (pan) { const sp = this.N('StereoPanner'); sp.pan.value = pan; g.connect(sp).connect(flt); } else g.connect(flt);
        nodes.push(o);
        return o;
      };
      const U = p.uni, base = 0.32 / Math.sqrt(U), main = [];
      for (let i = 0; i < U; i++) { const x = U > 1 ? i / (U - 1) * 2 - 1 : 0; main.push(osc(p.w1, 1, x * p.det, base, x * 0.7)); }
      if (p.mix > 0.005) main.push(osc(p.w2, Math.pow(2, p.semi / 12), U > 1 ? p.det * 0.5 : p.det, 0.32 * p.mix, 0));
      if (p.sub > 0.005) osc('sine', 0.5, 0, 0.36 * p.sub, 0);
      if (p.fm > 0.005) {
        const m = ctx.createOscillator(), g = this.N('Gain'); pitch(m, p.fmr);
        g.gain.setValueAtTime(f * p.fm * p.fmr, t); g.gain.setTargetAtTime(f * p.fm * p.fmr * 0.12, t, p.fd / 3);
        m.connect(g); main.slice(0, U).forEach(o => g.connect(o.frequency)); nodes.push(m);
      }
      if (p.vib > 0.5) { const l = ctx.createOscillator(), g = this.N('Gain'); l.frequency.value = 5.4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p.vib, t + 0.35); l.connect(g); main.forEach(o => g.connect(o.detune)); nodes.push(l); }
      if (p.noise > 0.005) { const b = ctx.createBufferSource(), g = this.N('Gain', { gain: p.noise * 0.5 }); b.buffer = this.noise; b.loop = true; b.connect(g).connect(flt); nodes.push(b); }
      const pk = lvl * p.lvl;
      amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(pk, t + p.a); amp.gain.setTargetAtTime(pk * p.s, t + p.a, p.d / 3);
      for (const x of nodes) x.start(t);
      const tail = p.r * 1.8 + 0.03;
      voice.release = at => { at = Math.max(at, t + 0.01); rel.gain.cancelScheduledValues(at); rel.gain.setTargetAtTime(0, at, p.r / 4); voice.end = at + tail; for (const x of nodes) x.stop(at + tail); };
      if (dur === Infinity) voice.end = Infinity; else voice.release(t + dur);
      voice.off = t + dur;
      this.last.set(c.id, { voice, f, get off() { return voice.off; } });
    } else if (c.kind === 'grand') {
      const bank = bankOf(c.src); if (!Banks.ready[bank]) { rel.disconnect(); return null; }
      const key = k + p.oct * 12, [z, root] = Banks.zone(bank, key, v, p.lay), s = ctx.createBufferSource(), rate = Math.pow(2, (key - root) / 12); let tip = s;
      s.buffer = z.buf; s.playbackRate.value = rate;
      if (p.tone < 19900) { const f = this.N('BiquadFilter', { type: 'lowpass', Q: 0.5 }); f.frequency.value = Math.min(20000, p.tone * (0.6 + v * 0.6)); tip = tip.connect(f); }
      if (Math.abs(p.bright) > 0.1) { const f = this.N('BiquadFilter', { type: 'highshelf', frequency: 2500 }); f.gain.value = p.bright; tip = tip.connect(f); }
      tip.connect(amp);
      const pk = Math.pow(v, 1.4) * p.lvl * 1.7; amp.gain.setValueAtTime(p.a > 0.0015 ? 0 : pk, t); if (p.a > 0.0015) amp.gain.linearRampToValueAtTime(pk, t + p.a);
      nodes.push(s); s.start(t, z.off); voice.end = t + (z.buf.duration - z.off) / rate;
      if (p.dec < 0.995) amp.gain.setTargetAtTime(0, t + 0.01, Math.pow(p.dec, 1.5) * 1.6);
      // Strings ring on while the pedal is down; otherwise the damper falls when the key is let go.
      voice.release = at => { if (p.ped) return; at = Math.max(at, t + 0.01); if (at >= voice.end) return; rel.gain.cancelScheduledValues(at); rel.gain.setTargetAtTime(0, at, p.r / 4); stopAll(at + p.r * 1.8 + 0.03); };
      if (dur !== Infinity) voice.release(t + dur);
    } else {
      const b = Buffers.get(c); if (!b) { rel.disconnect(); return null; }
      const s = ctx.createBufferSource(), rate = Math.pow(2, (k - 60 + p.pit) / 12), a = Math.min(p.st, p.en - 0.02) * b.duration, len = Math.max(0.005, p.en * b.duration - Math.max(0, a)), real = len / rate;
      s.buffer = b; s.playbackRate.value = rate;
      if (p.tone < 19900) { const f = this.N('BiquadFilter', { type: 'lowpass' }); f.frequency.value = p.tone; s.connect(f).connect(amp); } else s.connect(amp);
      amp.gain.setValueAtTime(lvl, t);
      end = t + real;
      if (p.dec < 0.995) { amp.gain.setTargetAtTime(0, t + 0.004, real * p.dec * 0.3); }
      if (p.en < 0.999) { rel.gain.setValueAtTime(1, Math.max(t, end - 0.005)); rel.gain.linearRampToValueAtTime(0, end); }
      nodes.push(s); s.start(t, Math.max(0, a), len);
      voice.end = end + 0.01;
      voice.release = at => { if (p.gate) voice.kill(Math.max(at, t + 0.01)); };
      if (p.gate && dur !== Infinity) voice.release(t + dur);
    }
    if (p.cut) for (const o of this.voices) if (o.group === p.cut && o.start < t && o.end > t) o.kill(t);
    if (p.sc && n.on) for (let i = 1; i <= INSERTS; i++) {
      const d = P.mixer[i].duck;
      if (d > 0.01 && i !== c.ins) { const g = this.strips[i].duck.gain; g.setTargetAtTime(1 - d * 0.95, t, 0.006); g.setTargetAtTime(1, t + 0.05, 0.09); this.ducked = true; }
    }
    this.voices.add(voice);
    nodes[0].onended = () => { this.voices.delete(voice); rel.disconnect(); };
    return voice;
  }
  silence() {
    const t = this.ctx.currentTime;
    for (const v of this.voices) v.kill(t);
    this.last.clear();
    if (this.ducked) { for (const s of this.strips) { s.duck.gain.cancelScheduledValues(t); s.duck.gain.setTargetAtTime(1, t, 0.01); } this.ducked = false; }
  }
}

/* Which notes start in [a, b)? Works for one pattern or for the playlist; clips repeat their pattern when longer than it. */
function notesBetween(P, mode, patId, a, b, loopLen) {
  const out = [];
  if (a < 0) a = 0;
  if (mode === 'pattern') {
    const pat = P.patterns.find(p => p.id === patId);
    if (pat) for (const c of P.channels) for (const n of pat.notes[c.id] || []) if (n.t >= a && n.t < b) out.push({ c, n, t: n.t, l: n.l });
  } else {
    const byId = new Map(P.patterns.map(p => [p.id, p]));
    for (const cl of P.clips) {
      const A = Math.max(a, cl.t), B = Math.min(b, cl.t + cl.l), pat = byId.get(cl.p);
      if (A >= B || !pat || P.tracks[cl.tr].mute) continue;
      const pl = patLen(pat), end = cl.t + cl.l;
      for (let x = A; x < B;) {
        const r = (x - cl.t + cl.o) % pl, seg = Math.min(B - x, pl - r);
        for (const c of P.channels) for (const n of pat.notes[c.id] || []) if (n.t >= r && n.t < r + seg) { const t = x + n.t - r; out.push({ c, n, t, l: Math.min(n.l, end - t) }); }
        x += seg;
      }
    }
  }
  return out.sort((x, y) => x.t - y.t);
}
// Swing pushes every second sixteenth later; at 100% the pair splits 75/25.
function warp(t, sw) { if (!sw) return t; const b = Math.floor(t / 48) * 48, x = t - b, r = 1 + sw * 0.5; return b + (x < 24 ? x * r : 24 * r + (x - 24) * (2 - r)); }

const Player = {
  ctx: null, g: null, playing: false, recording: false, metro: false, tick: 0, start: 0, next: 0, ahead: 0.16, last: 0, segs: [], held: new Map(), worker: null, recNotes: new Map(),
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.g = new Graph(this.ctx, true);
    this.g.sync(P);
    for (const c of P.channels) if (c.kind === 'drum' || c.kind === 'sample') Buffers.get(c);
    this.ctx.resume().catch(() => {});
    // Browsers slow page timers in background tabs, but not a worker's.
    try { this.worker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' }))); this.worker.onmessage = () => this.pump(); this.worker.onerror = () => { this.worker = null; setInterval(() => this.pump(), 25); }; }
    catch { setInterval(() => this.pump(), 25); }
  },
  sync() { if (this.g) this.g.sync(P); },
  loop() {
    if (S.mode === 'pattern') return [0, patLen(curPat())];
    if (P.loop) return P.loop;
    return [0, songEnd(P) || BAR * 4];
  },
  play(countIn) {
    this.init();
    const [a, b] = this.loop();
    this.tick = countIn ? -BAR : this.start >= a && this.start < b ? this.start : a;
    this.next = Math.max(0.25, this.ctx.currentTime + 0.08); // a new audio engine needs a moment before its first hit is at full level
    this.segs = []; this.playing = true; this.last = this.ctx.currentTime;
    this.pump();
  },
  stop() {
    this.playing = false; this.recording = false; this.segs = []; this.recNotes.clear();
    if (this.g) this.g.silence();
  },
  seek(t) {
    this.start = t;
    if (this.playing) { this.g.silence(); this.tick = t; this.next = this.ctx.currentTime + 0.05; this.segs = []; this.pump(); }
  },
  pump() {
    if (!this.playing || !this.ctx || this.ctx.state !== 'running' && this.ctx.currentTime > 0) return;
    const now = this.ctx.currentTime;
    // When the computer is busy, notes are lined up further in advance so that none is late.
    if (now - this.last > this.ahead * 0.5 && now - this.last < 2) this.ahead = Math.min(0.5, (now - this.last) * 2.2); else this.ahead = Math.max(0.16, this.ahead - 0.0004);
    this.last = now;
    if (this.next < now) this.next = now + 0.02;
    while (this.next < now + this.ahead) {
      const [a, b] = this.loop();
      if (this.tick >= b) this.tick = a;
      const spt = 60 / P.bpm / BEAT, t0 = this.tick, t1 = t0 < 0 ? Math.min(0, t0 + 6) : Math.min(b, t0 + 6);
      this.segs.push({ time: this.next, tick: t0, spt });
      for (const x of notesBetween(P, S.mode, S.pat, t0, t1)) {
        if (!this.g.ch.has(x.c.id)) continue;
        const w = warp(x.t, P.swing);
        this.g.trigger(P, x.c, x.n.k, x.n.v, this.next + (w - t0) * spt, Math.max(0.01, (warp(x.t + x.l, P.swing) - w) * spt));
      }
      if (this.metro || t0 < 0) for (let k = Math.ceil(t0 / BEAT) * BEAT; k < t1; k += BEAT) this.click(this.next + (k - t0) * spt, k % BAR === 0);
      this.next += (t1 - t0) * spt; this.tick = t1;
    }
    while (this.segs.length > 2 && this.segs[1].time < now - 0.5) this.segs.shift();
  },
  click(t, hi) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = hi ? 1760 : 1175;
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + 0.06);
  },
  // The tick that is being heard now.
  pos() {
    if (!this.playing) return this.start;
    const t = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    let s = this.segs[0]; if (!s) return Math.max(0, this.tick);
    for (const x of this.segs) if (x.time <= t) s = x; else break;
    return s.tick + Math.max(0, Math.min(6, (t - s.time) / s.spt));
  },
  preview(c, k = 60, v = 0.85, dur = 0.35) { this.init(); this.sync(); return this.g.trigger(P, c, k, v, Math.max(0.25, this.ctx.currentTime + 0.005), dur); },
  // Plays a library sound that is not in the project.
  audition(kind, src) {
    if (kind === 'grand' && !Banks.ready[bankOf(src)]) { this.init(); toast('Loading the ' + BANKS[bankOf(src)].label); Banks.load(bankOf(src)).then(() => this.audition(kind, src), e => toast(e.message)); return; }
    const c = newChannel({ nid: 0, channels: [] }, kind, src, { id: 'preview' });
    this.init(); if (this.aud) this.aud.kill(this.ctx.currentTime);
    c.p.sc = 0; c.p.cut = 0;
    this.aud = this.g.trigger(P, c, 60, 0.7, Math.max(0.25, this.ctx.currentTime + 0.01), kind === 'grand' ? 1.2 : 0.5);
  },
  noteOn(id, c, k, vel = 0.85) {
    this.noteOff(id);
    const v = this.preview(c, k, vel, Infinity);
    this.held.set(id, v);
    if (this.recording && this.playing && S.mode === 'pattern' && this.pos() > -STEP) this.recNotes.set(id, { ch: c.id, pat: curPat().id, t: this.pos(), at: this.ctx.currentTime, k, v: +vel.toFixed(2) });
  },
  noteOff(id) {
    const v = this.held.get(id);
    if (v) v.release(this.ctx.currentTime);
    this.held.delete(id);
    const r = this.recNotes.get(id);
    this.recNotes.delete(id);
    return r ? { ...r, l: (this.ctx.currentTime - r.at) / (60 / P.bpm / BEAT) } : null;
  },
};
