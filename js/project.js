'use strict';
// The project is one plain JSON object, P. Time is in ticks: 24 to a sixteenth step, 96 to a beat, 384 to a bar.
const STEP = 24, BEAT = 96, BAR = 384, INSERTS = 8, TRACKS = 12, MAXBARS = 200;
const KEY_LO = 21, KEY_HI = 108; // the 88 keys of a full piano
const COLORS = ['#e8523a', '#f08f2e', '#f0c43c', '#8fb84e', '#45aba0', '#6a9bde', '#ad84d6', '#dd7098', '#c9a06a', '#5fc4e8', '#c2d94a', '#f29c8f'];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const num = (v, d, a, b) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d;
const str = (v, d, n = 40) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d;
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const keyName = k => NOTE_NAMES[k % 12] + Math.floor(k / 12);

const STRIP_DEF = { vol: 0.8, pan: 0, mute: 0, solo: 0, drive: 0, filt: 0, lo: 0, mid: 0, hi: 0, comp: 0, duck: 0, dly: 0, rev: 0 };
const STRIP_RANGE = { vol: [0, 1.25], pan: [-1, 1], mute: [0, 1], solo: [0, 1], drive: [0, 1], filt: [-1, 1], lo: [-18, 18], mid: [-18, 18], hi: [-18, 18], comp: [0, 1], duck: [0, 1], dly: [0, 1], rev: [0, 1] };
const PARAM_RANGE = {
  mix: [0, 1], semi: [-24, 24], oct: [-3, 3], det: [0, 60], uni: [1, 5], sub: [0, 1], noise: [0, 1], fm: [0, 6], fmr: [0.5, 8], pun: [0, 4], cutoff: [60, 18000], res: [0.1, 18], env: [0, 5], fd: [0.01, 4],
  a: [0.001, 2], d: [0.01, 4], s: [0, 1], r: [0.01, 4], mono: [0, 1], glide: [0, 0.5], vib: [0, 60], lvl: [0, 2.5],
  pit: [-24, 24], dec: [0.02, 1], tone: [150, 20000], st: [0, 0.95], en: [0.05, 1], rev: [0, 1], gate: [0, 1], drv: [0, 1], cut: [0, 4], sc: [0, 1], bright: [-12, 12], lay: [0, 2], ped: [0, 1],
};
const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];

let P = null;                 // the open project
const S = { pat: 0, ch: 0, strip: 1, mode: 'song' };   // what is selected; not part of the project

const soundDef = (kind, src) => kind === 'synth' ? { ...SYNTH_DEF, ...SYNTH_BY[src].p } : kind === 'grand' ? { ...GRAND_DEF, ...GRAND_BY[src].p } : DRUM_DEF;
function newChannel(P, kind, src, over = {}) {
  const def = kind === 'synth' ? SYNTH_BY[src] : kind === 'grand' ? GRAND_BY[src] : kind === 'drum' ? DRUM_BY[src] : null;
  const p = kind === 'synth' || kind === 'grand' ? soundDef(kind, src) : { ...DRUM_DEF, sc: def && def.sc || 0, cut: def && def.cut || 0 };
  const c = { id: P.nid++, kind, src, name: def ? def.name : 'Sample', vol: 0.8, pan: 0, mute: 0, solo: 0, ins: 1, p, ...over };
  c.p = { ...p, ...(over.p || {}) };
  P.channels.push(c);
  return c;
}
function newPattern(P, name, bars = 1) {
  const n = { id: P.nid++, name: name || 'Pattern ' + (P.patterns.length + 1), color: P.patterns.length % COLORS.length, bars, notes: {} };
  P.patterns.push(n);
  return n;
}
function blankProject(name = 'Untitled beat') {
  const p = { v: 1, app: 'beat-maker', nid: 1, name, bpm: 120, swing: 0, dlyTime: 0.75, dlyFb: 0.35, revSize: 1.8, loop: null, channels: [], patterns: [], clips: [], tracks: [], mixer: [] };
  for (let i = 0; i <= INSERTS; i++) p.mixer.push({ ...STRIP_DEF, name: i ? 'Insert ' + i : 'Master' });
  for (let i = 0; i < TRACKS; i++) p.tracks.push({ name: 'Track ' + (i + 1), mute: 0 });
  return p;
}
function starterProject() {
  const p = blankProject();
  ['k808', 'clap', 'hat', 's808'].forEach((s, i) => newChannel(p, 'drum', s, { ins: i + 1 }));
  p.channels.forEach(c => { p.mixer[c.ins].name = c.name; });
  newPattern(p);
  return p;
}
const patLen = p => p.bars * BAR;
const getPat = id => P.patterns.find(p => p.id === id);
const getCh = id => P.channels.find(c => c.id === id);
const curPat = () => getPat(S.pat) || P.patterns[0];
const curCh = () => getCh(S.ch) || P.channels[0] || null;
const notesOf = (pat, id) => pat.notes[id] || (pat.notes[id] = []);
const isSteps = ns => ns.every(n => n.k === 60 && n.l === STEP && n.t % STEP === 0);
const songEnd = P => { let e = 0; for (const c of P.clips) e = Math.max(e, c.t + c.l); return Math.ceil(e / BAR) * BAR; };

// Reads any JSON and returns a project that is safe to play, or throws when it is not one of ours.
function sanitize(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.channels) || !Array.isArray(o.patterns)) throw new Error('This file is not a Beat Maker project.');
  const p = blankProject(str(o.name, 'Untitled beat', 60));
  p.bpm = num(o.bpm, 120, 40, 240); p.swing = num(o.swing, 0, 0, 1);
  p.dlyTime = num(o.dlyTime, 0.75, 0.125, 2); p.dlyFb = num(o.dlyFb, 0.35, 0, 0.85); p.revSize = num(o.revSize, 1.8, 0.3, 6);
  const chMap = new Map(), patMap = new Map();
  for (const c of o.channels.slice(0, 64)) {
    if (!c || typeof c !== 'object') continue;
    const kind = c.kind === 'synth' && SYNTH_BY[c.src] ? 'synth' : c.kind === 'grand' && GRAND_BY[c.src] ? 'grand' : c.kind === 'drum' && DRUM_BY[c.src] ? 'drum' : c.kind === 'sample' && typeof c.src === 'string' ? 'sample' : null;
    if (!kind) continue;
    const base = soundDef(kind, c.src), q = {};
    for (const k in base) {
      const v = c.p && c.p[k];
      q[k] = k === 'w1' || k === 'w2' ? (WAVES.includes(v) ? v : base[k]) : num(v, base[k], ...PARAM_RANGE[k]);
    }
    for (const k of ['oct', 'uni', 'semi', 'mono', 'rev', 'gate', 'cut', 'sc', 'lay', 'ped']) if (k in q) q[k] = Math.round(q[k]);
    const n = { id: p.nid++, kind, src: c.src, name: str(c.name, 'Channel'), vol: num(c.vol, 0.8, 0, 1.25), pan: num(c.pan, 0, -1, 1), mute: c.mute ? 1 : 0, solo: c.solo ? 1 : 0, ins: Math.round(num(c.ins, 1, 0, INSERTS)), p: q };
    p.channels.push(n);
    chMap.set(String(c.id), n.id);
  }
  for (const a of o.patterns.slice(0, 200)) {
    if (!a || typeof a !== 'object') continue;
    const n = { id: p.nid++, name: str(a.name, 'Pattern'), color: Math.round(num(a.color, 0, 0, COLORS.length - 1)), bars: Math.round(num(a.bars, 1, 1, 8)), notes: {} };
    for (const k in a.notes || {}) {
      if (!chMap.has(k) || !Array.isArray(a.notes[k])) continue;
      n.notes[chMap.get(k)] = a.notes[k].filter(x => x && isFinite(x.t) && isFinite(x.l) && isFinite(x.k) && x.t >= 0 && x.t < n.bars * BAR).slice(0, 5000)
        .map(x => { const t = Math.round(+x.t); return { t, l: Math.round(clamp(+x.l, 1, n.bars * BAR - t)) || 1, k: Math.round(clamp(+x.k, KEY_LO, KEY_HI)), v: num(x.v, 0.8, 0.05, 1) }; })
        .filter(x => x.t < n.bars * BAR);
    }
    p.patterns.push(n);
    patMap.set(String(a.id), n.id);
  }
  if (!p.patterns.length) newPattern(p);
  for (const c of Array.isArray(o.clips) ? o.clips.slice(0, 5000) : []) {
    if (!c || !patMap.has(String(c.p)) || !isFinite(c.t) || !isFinite(c.l) || !(c.l > 0) || !(c.t >= 0) || c.t >= MAXBARS * BAR) continue;
    const t = Math.round(c.t / STEP) * STEP;
    p.clips.push({ p: patMap.get(String(c.p)), tr: Math.round(num(c.tr, 0, 0, TRACKS - 1)), t, l: clamp(Math.round(c.l / STEP) * STEP, STEP, Math.max(STEP, MAXBARS * BAR - t)), o: Math.round(num(c.o, 0, 0, 1e6) / STEP) * STEP });
  }
  (Array.isArray(o.tracks) ? o.tracks : []).slice(0, TRACKS).forEach((t, i) => { if (t) p.tracks[i] = { name: str(t.name, p.tracks[i].name), mute: t.mute ? 1 : 0 }; });
  (Array.isArray(o.mixer) ? o.mixer : []).slice(0, INSERTS + 1).forEach((m, i) => {
    if (!m) return;
    const q = { name: str(m.name, p.mixer[i].name) };
    for (const k in STRIP_RANGE) q[k] = num(m[k], STRIP_DEF[k], ...STRIP_RANGE[k]);
    p.mixer[i] = q;
  });
  if (Array.isArray(o.loop) && o.loop.length === 2 && isFinite(o.loop[0]) && isFinite(o.loop[1])) {
    const a = clamp(Math.round(o.loop[0] / BEAT) * BEAT, 0, MAXBARS * BAR), b = clamp(Math.round(o.loop[1] / BEAT) * BEAT, 0, MAXBARS * BAR);
    if (b > a) p.loop = [a, b];
  }
  return p;
}

/* Undo: whole-project snapshots, taken after each finished gesture. */
const History = {
  past: [], future: [], last: '',
  reset() { this.past = []; this.future = []; this.last = JSON.stringify(P); },
  commit() {
    const s = JSON.stringify(P);
    if (s === this.last) return false;
    this.past.push(this.last); if (this.past.length > 120) this.past.shift();
    this.future = []; this.last = s;
    return true;
  },
  step(from, to) {
    if (!from.length) return false;
    to.push(this.last); this.last = from.pop(); P = JSON.parse(this.last);
    return true;
  },
  undo() { return this.step(this.past, this.future); },
  redo() { return this.step(this.future, this.past); },
};

/* Templates */
const seq = (s, reps = 1) => { const out = []; for (let r = 0; r < reps; r++) [...s].forEach((c, i) => { const v = { x: 0.8, X: 1, o: 0.5, '.': 0 }[c]; if (v) out.push({ t: (r * s.length + i) * STEP, l: STEP, k: 60, v }); }); return out; };
// "step key length" triples separated by commas; several keys joined with + make a chord.
const mel = (s, v = 0.8) => s.split(',').flatMap(x => { const [t, ks, l] = x.trim().split(' '); return ks.split('+').map(k => ({ t: Math.round(+t * STEP), l: Math.round(+l * STEP), k: +k, v })); });

function build(name, bpm, swing, chans, pats, song, fx, extra = {}) {
  const p = Object.assign(blankProject(name), { bpm, swing }, extra), ids = {}, pid = {};
  chans.forEach(([key, kind, src, ins, vol, pan = 0, over = {}]) => { const c = newChannel(p, kind, src, { ins, vol, pan, p: over }); ids[key] = c.id; });
  for (const c of p.channels) if (/^Insert/.test(p.mixer[c.ins].name)) p.mixer[c.ins].name = c.name;
  pats.forEach(([n, bars, notes]) => { const q = newPattern(p, n, bars); pid[n] = q.id; for (const k in notes) q.notes[ids[k]] = notes[k]; });
  song.forEach(([n, tr, bar, bars]) => p.clips.push({ p: pid[n], tr, t: bar * BAR, l: bars * BAR, o: 0 }));
  pats.forEach(([n], i) => { if (i < TRACKS) p.tracks[i].name = n; });
  for (const i in fx) Object.assign(p.mixer[i], fx[i]);
  return p;
}
const TEMPLATES = [
  { name: 'Night bus', about: 'Trap, 140 BPM', make: () => build('Night bus', 140, 0, [
    ['k', 'drum', 'k808', 1, 0.85], ['s', 'drum', 'strap', 2, 0.72], ['c', 'drum', 'clap', 2, 0.5, 0.1], ['h', 'drum', 'hat', 3, 0.45, 0.12], ['o', 'drum', 'hatopen', 3, 0.35, -0.15],
    ['b', 'synth', 'b808', 4, 0.72], ['m', 'synth', 'bell', 5, 0.5], ['p', 'synth', 'pad', 6, 0.42], ['r', 'drum', 'riser', 7, 0.3]],
  [['Drums', 2, { k: seq('X.....x...x.....X..x......x..x..'), s: seq('........X.......', 2), c: seq('........x.......', 2), o: seq('..............................x.') }],
    ['Hats', 2, { h: [...seq('x.x.x.x.x.x.x.x.x.x.x.x.'), ...mel('24 60 .5,24.5 60 .5,25 60 .5,25.5 60 .5,26 60 1,28 60 1,30 60 .66,30.67 60 .66,31.33 60 .66', 0.6)] }],
    ['808', 4, { b: mel('0 57 5,6 57 3,10 57 5,16 53 5,22 53 3,26 53 5,32 50 5,38 50 3,42 50 5,48 52 5,54 52 3,58 52 3,61 56 3', 0.9) }],
    ['Melody', 4, { m: mel('0 69 2,3 72 2,6 76 2,10 74 2,12 72 4,16 69 2,19 72 2,22 77 2,26 76 2,28 72 4,32 74 2,35 77 2,38 81 2,42 79 2,44 77 4,48 76 2,51 74 2,54 71 2,58 68 4', 0.72) }],
    ['Chords', 4, { p: mel('0 57+60+64 16,16 53+57+60 16,32 50+57+65 16,48 52+56+59 16', 0.7) }],
    ['Riser', 2, { r: mel('0 60 1', 0.8) }]],
  [['Melody', 3, 0, 20], ['Chords', 4, 0, 20], ['Riser', 5, 2, 2], ['Drums', 0, 4, 12], ['Hats', 1, 4, 14], ['808', 2, 4, 12], ['Riser', 5, 16, 2]],
  { 2: { rev: 0.12 }, 4: { duck: 0.35 }, 5: { dly: 0.32, rev: 0.35 }, 6: { rev: 0.3, duck: 0.3 } }) },
  { name: 'Corner club', about: 'House, 124 BPM', make: () => build('Corner club', 124, 0.12, [
    ['k', 'drum', 'khouse', 1, 0.88], ['c', 'drum', 'bigclap', 2, 0.5], ['h', 'drum', 'hat', 3, 0.35, 0.1], ['o', 'drum', 'hatopen', 3, 0.42, -0.1], ['q', 'drum', 'conga', 4, 0.4, 0.3], ['b', 'synth', 'bpluck', 5, 0.7], ['s', 'synth', 'housekeys', 6, 0.55], ['p', 'synth', 'strings', 7, 0.35]],
  [['Four on the floor', 1, { k: seq('X...X...X...X...'), c: seq('....x.......x...') }],
    ['Tops', 1, { h: seq('o.x.o.x.o.x.o.xo'), o: seq('..x...x...x...x.'), q: seq('...x..x....x....') }],
    ['Bass', 2, { b: mel('2 57 1.5,5 57 1,7 60 1.5,10 57 1.5,13 55 1,14 57 1.5,18 53 1.5,21 53 1,23 57 1.5,26 55 1.5,29 55 1,30 59 1.5', 0.85) }],
    ['Stabs', 2, { s: mel('0 57+60+64+67 1.5,3 57+60+64+67 1.5,8 57+60+64+67 2,16 53+57+60+64 1.5,19 53+57+60+64 1.5,24 55+59+62+65 2,27 55+59+62+65 1.5', 0.75) }],
    ['Strings', 4, { p: mel('0 69 16,16 72 8,24 71 8,32 76 16,48 72 8,56 74 8', 0.65) }]],
  [['Four on the floor', 0, 0, 24], ['Tops', 1, 4, 20], ['Stabs', 3, 4, 20], ['Bass', 2, 8, 16], ['Strings', 4, 16, 8]],
  { 2: { rev: 0.2 }, 5: { duck: 0.5 }, 6: { duck: 0.45, dly: 0.25, rev: 0.25 }, 7: { duck: 0.6, rev: 0.4 } }) },
  { name: 'Brown paper', about: 'Boom bap, 90 BPM', make: () => build('Brown paper', 90, 0.3, [
    ['k', 'drum', 'kdusty', 1, 0.9], ['s', 'drum', 'sdusty', 2, 0.78], ['h', 'drum', 'hat', 3, 0.42, 0.1], ['o', 'drum', 'hatopen', 3, 0.3, 0.1], ['b', 'synth', 'bupright', 4, 0.8], ['e', 'synth', 'epiano', 5, 0.6], ['v', 'drum', 'vinyl', 6, 0.35]],
  [['Break', 2, { k: seq('X.....x..xX.....X..x......X.....'), s: seq('....X.......X..o....X.......X...'), h: seq('x.o.x.o.x.o.x.o.x.o.x.o.x.o.x...'), o: seq('..............................x.') }],
    ['Bassline', 2, { b: mel('0 50 3,6 50 2,9 53 1,10 50 4,16 55 3,22 55 2,25 57 1,26 48 4', 0.85) }],
    ['Keys', 2, { e: mel('0 62+65+69+72 6,7 62+65+69+72 3,16 59+62+65+69 6,24 60+64+67+71 6', 0.65) }],
    ['Topline', 4, { e: mel('0 77 2,3 76 1,4 74 4,12 72 2,16 71 4,24 72 2,26 74 4,32 77 2,35 79 1,36 81 4,44 79 2,48 77 4,56 76 2,58 72 4', 0.6) }],
    ['Crackle', 2, { v: mel('0 60 1,24 60 1', 0.6) }]],
  [['Crackle', 4, 0, 20], ['Keys', 2, 0, 20], ['Break', 0, 4, 16], ['Bassline', 1, 4, 16], ['Topline', 3, 8, 8]],
  { 1: { drive: 0.15 }, 2: { drive: 0.2, rev: 0.08 }, 5: { filt: -0.25, rev: 0.2 } }) },
  { name: 'Last train', about: 'Grand piano, 84 BPM', make: () => build('Last train', 84, 0.22, [
    ['k', 'drum', 'kdusty', 1, 0.8], ['s', 'drum', 'rim', 2, 0.6], ['h', 'drum', 'hattight', 3, 0.4, 0.1], ['p', 'grand', 'grand', 4, 0.8], ['b', 'synth', 'bupright', 5, 0.7], ['v', 'drum', 'vinyl', 6, 0.3]],
  [['Piano', 4, { p: [...mel('0 41+53 15,16 40+52 15,32 38+50 15,48 43+55 15', 0.62), ...mel('0 60+64+69 6,6 60+64+69 4,10 57 2,12 64 4,16 59+62+67 6,22 59+62+67 4,28 64 4,32 57+60+65 6,38 57+60+65 4,44 64 4,48 59+62+65 6,54 59+62+65 4,58 57 6', 0.55), ...mel('2 76 2,4 79 2,6 76 4,12 72 4,18 74 2,20 79 2,22 74 6,34 72 2,36 77 2,38 76 4,44 72 4,50 74 2,52 77 2,54 74 3,58 71 6', 0.78)] }],
    ['Beat', 2, { k: seq('X.........x.....X......x..x.....'), s: seq('....x.......x...', 2), h: seq('x.o.x.o.x.o.x.oox.o.x.o.x.o.x.o.') }],
    ['Bass', 4, { b: mel('0 53 6,10 53 4,16 52 6,26 52 4,32 50 6,42 50 4,48 55 6,58 55 5', 0.8) }],
    ['Crackle', 2, { v: mel('0 60 1,24 60 1', 0.6) }]],
  [['Crackle', 3, 0, 16], ['Piano', 0, 0, 16], ['Beat', 1, 4, 10], ['Bass', 2, 4, 12]],
  { 2: { rev: 0.2 }, 4: { rev: 0.22 }, 5: { duck: 0.2 } }) },
  // An original piece in E flat minor: eight bars of intro, then the drums and 808 drop in.
  { name: 'Night creature', about: 'Dark guitar trap intro, 125 BPM', make: () => build('Night creature', 125, 0, [
    ['m', 'synth', 'bell', 1, 0.62, -0.1], ['a', 'grand', 'gnylon', 2, 0.8, 0.12, { r: 0.6 }], ['p', 'synth', 'choir', 3, 0.5], ['g', 'grand', 'grandmellow', 4, 0.72], ['f', 'synth', 'flute', 5, 0.68],
    ['k', 'drum', 'k808', 6, 0.85], ['s', 'drum', 'strap', 7, 0.7], ['c', 'drum', 'bigclap', 7, 0.45], ['h', 'drum', 'hattight', 7, 0.62, 0.12], ['o', 'drum', 'hatopen', 7, 0.34, -0.15],
    ['b', 'synth', 'b808', 8, 0.76], ['r', 'drum', 'riser', 3, 0.42], ['i', 'drum', 'impact', 6, 0.6]],
  [['Motif', 4, { m: mel('0 75 3,3 70 3,6 66 2,8 68 3,11 70 3,14 66 2,16 71 3,19 75 3,22 78 2,24 75 3,27 73 3,30 71 2,32 68 3,35 75 3,38 71 2,40 70 3,43 68 3,46 66 2,48 65 3,51 70 3,54 74 2,56 77 3,59 74 3,62 70 2', 0.75) }],
    ['Guitar', 4, { a: [...mel('0 51 7,16 47 7,32 44 7,48 46 7', 0.85), ...mel('2 58 6,4 63 6,6 66 6,10 66 4,12 65 3,14 63 3,18 54 6,20 59 6,22 63 6,26 63 4,28 61 3,30 59 3,34 51 6,36 56 6,38 59 6,42 59 4,44 58 3,46 56 3,50 53 6,52 58 6,54 62 6,58 62 4,60 58 3,62 53 3', 0.62), ...mel('8 70 5,24 66 5,40 63 5,56 65 5', 0.8)] }],
    ['Haze', 4, { p: mel('0 51+58+66 16,16 47+59+66 16,32 56+59+63 16,48 53+58+62 16', 0.65) }],
    ['Low piano', 4, { g: mel('0 39+51 14,10 58 6,16 35+47 14,26 54 6,32 44+56 14,42 59 6,48 46+58 14,58 62 6', 0.7) }],
    ['Lead', 4, { f: mel('0 78 10,10 77 2,12 75 4,16 75 10,26 78 6,32 80 10,42 78 2,44 75 4,48 74 12,60 77 4', 0.7) }],
    ['Ticks', 2, { h: seq('o...o...o...o...o...o...o.o.o.oo') }],
    ['Rise', 2, { r: mel('0 60 1', 0.85) }], ['Hit', 1, { i: mel('0 60 1', 0.9) }],
    ['Drop drums', 2, { k: seq('X......x..x.....X..x......x.x...'), s: seq('........X.......', 2), c: seq('........x.......', 2), o: seq('......x...............x.........'), h: [...seq('x.o.x.o.x.o.x.o.x.o.x.o.'), ...mel('24 60 1,26 60 .66,26.67 60 .66,27.33 60 .66,28 60 1,30 60 .5,30.5 60 .5,31 60 .5,31.5 60 .5', 0.65)] }],
    ['Drop 808', 4, { b: mel('0 51 6,7 51 3,10 54 5,16 59 6,23 59 3,26 58 5,32 56 6,39 56 3,42 59 5,48 58 6,55 58 3,58 53 3,61 50 3', 0.9) }]],
  [['Guitar', 1, 0, 7.75], ['Motif', 0, 4, 3.75], ['Haze', 2, 0, 8], ['Low piano', 3, 4, 4], ['Ticks', 5, 6, 1.75], ['Rise', 6, 6, 2], ['Hit', 7, 0, 1],
    ['Hit', 7, 8, 1], ['Guitar', 1, 8, 8], ['Motif', 0, 8, 8], ['Haze', 2, 8, 8], ['Low piano', 3, 8, 8], ['Lead', 4, 12, 4], ['Drop drums', 8, 8, 8], ['Drop 808', 9, 8, 8]],
  { 1: { dly: 0.3, rev: 0.4, name: 'Bell' }, 2: { dly: 0.18, rev: 0.3 }, 3: { rev: 0.4, duck: 0.35, name: 'Air' }, 4: { rev: 0.35, duck: 0.2 }, 5: { dly: 0.2, rev: 0.45 }, 7: { rev: 0.07, name: 'Drums' }, 8: { duck: 0.35 } }, { revSize: 2.8 }) },
  { name: 'Empty rack', about: 'Four drums, nothing programmed', make: starterProject },
];
