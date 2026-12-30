'use strict';
/* My beats: finished or half-finished beats kept in this browser, next to the one that is open. */
const Shelf = {
  open: null,   // id of the kept beat that is open now, so keeping it again updates it
  async list() { const a = await Store.get('beats'); return Array.isArray(a) ? a.filter(b => b && typeof b.data === 'string') : []; },
  async keep() {
    const a = await this.list(); let b = a.find(x => x.id === this.open), fresh = !b;
    if (fresh) {
      const names = new Set(a.map(x => x.name)); let name = P.name;
      for (let i = 2; names.has(name); i++) name = P.name.slice(0, 55) + ' ' + i;
      if (name !== P.name) { P.name = name; commit(); Bar.render(); }
      b = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 8) }; a.push(b); this.open = b.id;
    }
    Object.assign(b, { name: P.name, at: Date.now(), data: JSON.stringify(P) });
    const ok = await Store.set('beats', a); toast(!ok ? 'This browser blocks storage. Use File, Save project file.' : fresh ? P.name + ' is in My beats' : P.name + ' updated in My beats');
  },
  async drop(id) { await Store.set('beats', (await this.list()).filter(b => b.id !== id)); if (this.open === id) this.open = null; },
  async show() {
    const a = (await this.list()).sort((x, y) => y.at - x.at);
    const row = b => {
      const del = btn('Delete', async () => { if (del.dataset.sure) { await this.drop(b.id); this.show(); } else { del.dataset.sure = 1; del.textContent = 'Delete for good?'; } });
      return h('li', {}, h('span', {}, h('b', {}, b.name), h('small', {}, new Date(b.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + (b.id === this.open ? ', open now' : ''))),
        btn('Open', async () => { try { const p = sanitize(JSON.parse(b.data)); d.close(); await openProject(p, b.name + ' opened'); this.open = b.id; } catch { toast('That beat could not be read'); } }), del);
    };
    const d = dialog('My beats', [h('p', {}, 'Beats you keep here stay in this browser. Save a project file as well if you want a copy somewhere else.'), a.length ? h('ul', { class: 'shelf' }, a.map(row)) : h('p', {}, 'Nothing here yet.')],
      [btn('Close', () => d.close()), btn('Keep the open beat', async () => { await this.keep(); this.show(); }, { class: 'btn main', id: 'keep' })]);
  },
};

/* Share links: the whole beat is packed into the part of the address after #, which is never sent to a server. */
const Share = {
  MAX: 4e6,
  async pipe(bytes, stream, max = Infinity) {
    const out = [], rd = new Blob([bytes]).stream().pipeThrough(stream).getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > max) { rd.cancel().catch(() => {}); throw new Error('too big'); } out.push(value); }
    return new Uint8Array(await new Blob(out).arrayBuffer());
  },
  async pack(p) {
    const raw = new TextEncoder().encode(JSON.stringify(p)), z = typeof CompressionStream === 'function';
    return (z ? 'z' : 'r') + b64(z ? await this.pipe(raw, new CompressionStream('gzip')) : raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  async unpack(s) {
    let b = new Uint8Array(unb64(s.slice(1).replace(/-/g, '+').replace(/_/g, '/')));
    if (s[0] === 'z') b = await this.pipe(b, new DecompressionStream('gzip'), this.MAX);
    return sanitize(JSON.parse(new TextDecoder().decode(b)));
  },
  async show() {
    const url = location.href.split('#')[0] + '#beat=' + await this.pack(P), own = P.channels.some(c => c.kind === 'sample');
    const inp = h('input', { type: 'text', readonly: true, value: url, 'aria-label': 'Link to this beat', id: 'sharelink', onfocus: () => inp.select() });
    const d = dialog('Share this beat', [h('p', {}, 'Anyone who opens this link gets their own copy of the beat as it is now. Later changes need a new link.'), inp,
      own ? h('p', { style: 'color:var(--yellow)' }, 'Samples you loaded yourself are not part of the link.') : null, url.length > 30000 ? h('p', { style: 'color:var(--yellow)' }, 'This is a very long link and some chat apps may cut it. Saving a project file is safer.') : null].filter(Boolean),
    [btn('Close', () => d.close()), btn('Copy link', async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(url); } catch { inp.focus(); inp.select(); document.execCommand('copy'); } b.textContent = 'Copied'; }, { class: 'btn main', id: 'copylink' })]);
  },
  // Opens the beat in the address, then clears it so that a reload keeps later edits.
  async check() {
    const m = /^#beat=([zr][\w-]+)$/.exec(location.hash); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    try { const p = await this.unpack(m[1]); await openProject(p, p.name + ' opened from a link. Your last beat is under File.'); } catch { toast('That link is broken or incomplete'); }
  },
};

/* Surprise me: writes a new beat from a style, a key, a chord loop and a short motif. Everything stays in one minor key. */
const Surprise = {
  pick: a => a[Math.floor(Math.random() * a.length)], chance: p => Math.random() < p, int: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
  STYLES: {
    Trap: { bpm: [128, 150], swing: [0, 0], kick: ['k808', 'kpunch'], snare: 'strap', clap: 'bigclap', bass: 'b808', lead: [['synth', 'bell'], ['grand', 'gnylon'], ['synth', 'pluck'], ['synth', 'musicbox'], ['grand', 'gdark'], ['grand', 'grandmellow']], chords: [['synth', 'choir'], ['synth', 'pad'], ['synth', 'strings']], kicks: ['X.....x...x.....', 'X..x......x..x..', 'X......x..x.....', 'X.........x..x..'], snares: ['........X.......'], hats: ['x.x.x.x.x.x.x.x.', 'x.x.x.xxx.x.x.x.', 'x.xxx.x.x.x.xxx.'] },
    Drill: { bpm: [138, 146], swing: [0, 0], kick: ['k808', 'khard'], snare: 'strap', clap: 'clap', bass: 'b808', lead: [['grand', 'grandmellow'], ['synth', 'strings'], ['synth', 'bell'], ['grand', 'gnylon']], chords: [['synth', 'choir'], ['synth', 'strings']], kicks: ['X.....x....x....', 'X..x.......x..x.', 'X.....x...x..x..'], snares: ['......X.......x.', '......X.........'], hats: ['x..x..x.x..x..x.', 'x..x..x...x..x..'] },
    'Lo-fi': { bpm: [70, 88], swing: [0.25, 0.42], kick: ['kdusty'], snare: 'sdusty', clap: 'rim', bass: 'bupright', lead: [['grand', 'grandfelt'], ['grand', 'gnylon'], ['synth', 'musicbox'], ['grand', 'gelectric']], chords: [['synth', 'epiano'], ['grand', 'grandfelt']], kicks: ['X.....x..x......', 'X......x..x.....', 'X.x.......x.....'], snares: ['....X.......X...'], hats: ['x.o.x.o.x.o.x.o.', 'x.o.x.oox.o.x.o.'] },
    House: { bpm: [120, 126], swing: [0.05, 0.15], kick: ['khouse'], snare: 'clap', clap: 'bigclap', bass: 'bpluck', lead: [['synth', 'pluck'], ['synth', 'organ'], ['synth', 'flute'], ['grand', 'grandbright']], chords: [['synth', 'housekeys'], ['synth', 'epiano'], ['grand', 'grandbright']], kicks: ['X...X...X...X...'], snares: ['....x.......x...'], hats: ['..x...x...x...x.', 'o.x.o.x.o.x.o.x.'] },
  },
  make(style) {
    const { pick, chance, int } = this, name = style || pick(Object.keys(this.STYLES)), st = this.STYLES[name], MIN = [0, 2, 3, 5, 7, 8, 10], tonic = int(52, 63);
    const deg = d => tonic + 12 * Math.floor(d / 7) + MIN[((d % 7) + 7) % 7], N = (t, l, k, v) => ({ t: Math.round(t * STEP), l: Math.round(l * STEP), k, v: +clamp(v, 0.05, 1).toFixed(2) });
    const prog = pick([[0, 5, 2, 6], [0, 3, 5, 4], [0, 5, 3, 4], [0, 6, 5, 4], [5, 6, 0, 0], [0, 2, 5, 3]]);
    // Melody: one rhythm and one contour, moved onto each chord; the third bar varies.
    const rhythm = () => { const r = [0]; for (let s = 2; s < 15; s++) if (s - r[r.length - 1] >= 2 && chance(s % 4 === 0 ? 0.62 : s % 2 === 0 ? 0.48 : 0.2)) r.push(s); return r.length < 3 ? [0, 4, 10] : r; };
    const contour = n => { let x = pick([0, 2, 4]); return Array.from({ length: n }, () => { const y = x; x = clamp(x + pick([-2, -1, -1, 1, 1, 2, 3]), -2, 9); return y; }); };
    const rA = rhythm(), cA = contour(rA.length), rB = rhythm(), cB = contour(rB.length), lead = [], shift = tonic > 57 ? 7 : 14 - 7;
    prog.forEach((root, b) => { const [r, c] = b === 2 ? [rB, cB] : [rA, cA]; r.forEach((s, i) => {
      let d = c[i]; if (s % 8 === 0 && ![0, 2, 4, 7, 9].includes(d)) d++;   // land on the chord on strong beats
      lead.push(N(b * 16 + s, Math.min((r[i + 1] ?? 16) - s, 6), deg((root > 3 ? root - 7 : root) + d + shift), 0.62 + (s % 4 === 0 ? 0.16 : 0) + Math.random() * 0.08)); }); });
    const low = root => { let k = deg(root); while (k > tonic + 5) k -= 12; return k; };
    const chords = prog.flatMap((root, b) => { const base = root > 3 ? root - 7 : root, ks = [0, 2, 4, ...(name === 'Lo-fi' || chance(0.4) ? [6] : [])].map(i => deg(base + i)), hits = name === 'House' ? pick([[0, 3, 8], [0, 3, 6, 10], [2, 6, 10, 14]]).map(s => [s, 1.5]) : [[0, 16]]; return hits.flatMap(([s, l]) => ks.map(k => N(b * 16 + s, l, k, 0.64))); });
    const kA = pick(st.kicks), kB = pick(st.kicks), bass = [];
    prog.forEach((root, b) => { const k = low(root), on = name === 'House' ? [2, 6, 10, 14] : [...(b % 2 ? kB : kA)].flatMap((c, i) => c === '.' ? [] : [i]); on.forEach((s, i) => bass.push(N(b * 16 + s, name === 'House' ? 1.5 : Math.min((on[i + 1] ?? 16) - s, 7), i === on.length - 1 && b % 2 && chance(0.6) ? pick([deg(prog[(b + 1) % 4] > 3 ? prog[(b + 1) % 4] - 7 : prog[(b + 1) % 4]), k + 12].filter(x => x <= tonic + 12)) || k : k, 0.88))); });
    const hats = seq(pick(st.hats), 4).map(n => ({ ...n, v: +clamp(n.v * (0.75 + Math.random() * 0.3), 0.1, 1).toFixed(2) }));
    if (name === 'Trap' || name === 'Drill') for (const at of [28, 58]) { const cut = pick([1 / 2, 2 / 3, 1 / 3]); for (let i = hats.length - 1; i >= 0; i--) if (hats[i].t >= at * STEP && hats[i].t < (at + 2) * STEP) hats.splice(i, 1); for (let s = 0; s < 2 - 0.01; s += cut) hats.push(N(at + s, cut, 60, 0.42 + s * 0.2)); }
    const lo = pick(st.lead), ch = pick(st.chords.filter(c => c[1] !== lo[1])), sn = pick(st.snares), title = pick(['Midnight', 'Velvet', 'Static', 'Golden', 'Paper', 'Neon', 'Hollow', 'Slow', 'Silver', 'Concrete', 'Distant', 'Crystal']) + ' ' + pick(['drive', 'rain', 'letters', 'garden', 'signal', 'shadow', 'summer', 'mirror', 'avenue', 'tide', 'smoke', 'window']);
    const p = build(title, int(...st.bpm), +(st.swing[0] + Math.random() * (st.swing[1] - st.swing[0])).toFixed(2), [
      ['m', lo[0], lo[1], 1, 0.66], ['p', ch[0], ch[1], 2, ch[0] === 'grand' ? 0.55 : 0.45], ['k', 'drum', pick(st.kick), 3, 0.86], ['s', 'drum', st.snare, 4, 0.68], ['c', 'drum', st.clap, 4, 0.36, 0.1], ['h', 'drum', name === 'Drill' ? 'hattight' : 'hat', 5, 0.42, 0.12], ['o', 'drum', 'hatopen', 5, 0.3, -0.15], ['b', 'synth', st.bass, 6, 0.74], ['r', 'drum', name === 'Lo-fi' ? 'vinyl' : 'riser', 7, 0.3]],
    [['Melody', 4, { m: lead }], ['Chords', 4, { p: chords }], ['Drums', 2, { k: seq(kA + kB), s: seq(sn, 2), c: seq(sn.toLowerCase(), 2) }], ['Hats', 4, { h: hats, o: seq('.'.repeat(30) + 'x.', 2) }], ['Bass', 4, { b: bass }], [name === 'Lo-fi' ? 'Crackle' : 'Riser', 2, { r: mel('0 60 1', 0.7) }]],
    [['Melody', 0, 0, 28], ['Chords', 1, 0, 28], ['Drums', 2, 4, 8], ['Hats', 3, 4, 8], ['Bass', 4, 4, 8], ['Hats', 3, 14, 2], ['Drums', 2, 16, 8], ['Hats', 3, 16, 8], ['Bass', 4, 16, 8], ...(name === 'Lo-fi' ? [['Crackle', 5, 0, 28]] : [['Riser', 5, 2, 2], ['Riser', 5, 14, 2]])],
    { 1: { dly: 0.24, rev: 0.32 }, 2: { rev: 0.3, duck: name === 'House' ? 0.5 : 0.25 }, 4: { rev: 0.1 }, 6: { duck: 0.35 } });
    return { p, about: `${name}, ${p.bpm} BPM, ${NOTE_NAMES[tonic % 12]} minor`, tonic };
  },
  async go(style) {
    const b = this.make(style); Player.init(); await openProject(b.p);
    try { await Banks.loadAll(b.p); } catch { /* the rest still plays */ }
    if (P !== b.p) return;
    if (!Player.playing) togglePlay();   // hear it straight away
    toast(`${b.p.name}: ${b.about}`);
  },
  menu() { menu($('menu'), [{ title: 'Write me a beat' }, { label: 'Any style', run: () => this.go() }, '-', ...Object.keys(this.STYLES).map(s => ({ label: s, run: () => this.go(s) }))]); },
};

/* Piano roll tools: they work on the selected notes, or on all of them when nothing is selected. */
const NoteTools = {
  run(fn, said) {
    const s = piano.selected(), a = piano.items(), ns = s.length ? s : [...a]; if (!ns.length) { toast('Draw some notes first'); return; }
    const L = piano.limit(), out = fn(ns.sort((x, y) => x.t - y.t || x.k - y.k), L); if (!out) return;
    const old = new Set(ns), rest = a.filter(n => !old.has(n)), ok = out.map(n => ({ ...n, t: Math.round(n.t), l: Math.max(3, Math.round(n.l)) })).filter(n => n.t >= 0 && n.t < L && n.k >= KEY_LO && n.k <= KEY_HI);
    ok.forEach(n => { n.l = Math.min(n.l, L - n.t); n.v = +clamp(n.v, 0.05, 1).toFixed(2); });
    if (rest.length + ok.length > 5000) { toast('That would make too many notes'); return; }
    a.splice(0, a.length, ...rest, ...ok); piano.sel = new Set(s.length ? ok : []); commit(); piano.edited(); piano.dirty = true; toast(said);
  },
  unit: () => piano.snap === 1 || piano.snap > BEAT ? STEP : piano.snap,
  groups(ns) { const m = new Map(); for (const n of ns) { if (!m.has(n.t)) m.set(n.t, []); m.get(n.t).push(n); } return [...m.values()]; },
  chop() { const u = this.unit(); this.run(ns => ns.flatMap(n => Array.from({ length: Math.ceil(n.l / u) }, (_, i) => ({ ...n, t: n.t + i * u, l: Math.min(u, n.l - i * u) })).filter(x => x.l >= 3)), 'Notes chopped to the snap size'); },
  strum() { this.run(ns => this.groups(ns).flatMap(g => g.map((n, i) => ({ ...n, t: n.t + i * 4, l: n.l - i * 4, v: n.v - i * 0.03 }))), 'Chords strummed'); },
  arp() {
    const u = this.unit(); this.run(ns => {
      const gs = this.groups(ns); if (!gs.some(g => g.length > 1)) { toast('Arpeggio needs notes that start together, like a chord'); return null; }
      return gs.flatMap(g => { if (g.length < 2) return g; const l = Math.max(...g.map(n => n.l)); return Array.from({ length: Math.ceil(l / u) }, (_, i) => ({ ...g[i % g.length], t: g[0].t + i * u, l: Math.min(u, l - i * u) })); });
    }, 'Chords turned into an arpeggio');
  },
  legato() { this.run((ns, L) => { const ts = [...new Set(ns.map(n => n.t))]; return ns.map(n => ({ ...n, l: (ts[ts.indexOf(n.t) + 1] ?? L) - n.t })); }, 'Notes joined up'); },
  humanize() { const r = a => (Math.random() * 2 - 1) * a; this.run(ns => ns.map(n => ({ ...n, t: Math.max(0, n.t + r(3)), v: n.v + r(0.12) })), 'Timing and velocity loosened'); },
  reverse() { this.run(ns => { const a = ns[0].t, b = Math.max(...ns.map(n => n.t + n.l)); return ns.map(n => ({ ...n, t: a + b - n.t - n.l })); }, 'Notes reversed'); },
  speed(f) { this.run(ns => { const a = ns[0].t; return ns.map(n => ({ ...n, t: a + (n.t - a) * f, l: n.l * f })); }, f < 1 ? 'Twice as fast' : 'Half as fast'); },
  scale() {
    const sc = piano.scale && SCALES[piano.scale]; if (!sc) { toast('Choose a scale in the toolbar first'); return; }
    const fit = k => { for (const d of [0, -1, 1, -2, 2, -3, 3]) if (sc.includes((k + d - piano.key + 120) % 12)) return k + d; return k; };
    this.run(ns => ns.map(n => ({ ...n, k: fit(n.k) })), 'Notes moved into ' + NOTE_NAMES[piano.key] + ' ' + piano.scale.toLowerCase());
  },
  menu(at) {
    menu(at, [{ title: piano.selected().length ? 'Selected notes' : 'All notes' }, { label: 'Chop', run: () => this.chop() }, { label: 'Strum chords', run: () => this.strum() }, { label: 'Arpeggio', run: () => this.arp() }, { label: 'Join up', run: () => this.legato() }, { label: 'Humanize', run: () => this.humanize() }, { label: 'Reverse', run: () => this.reverse() },
      '-', { label: 'Twice as fast', run: () => this.speed(0.5) }, { label: 'Half as fast', run: () => this.speed(2) }, { label: 'Move into the scale', run: () => this.scale() }]);
  },
};

/* MIDI files and keyboards. One quarter note is 96 ticks here and in the files this writes. */
const Midi = {
  GM: { k808: 36, kpunch: 36, khouse: 36, kdusty: 36, khard: 35, s808: 38, strap: 38, sdusty: 40, rim: 37, clap: 39, bigclap: 39, snap: 39, hat: 42, hattight: 42, hatopen: 46, ride: 51, crash: 49, shaker: 70, tomlow: 45, tomhigh: 50, conga: 63, clave: 75, cowbell: 56, tamb: 54 },
  drumFor: k => k < 37 ? 'k808' : ({ 37: 'rim', 39: 'clap', 42: 'hat', 44: 'hattight', 46: 'hatopen', 49: 'crash', 51: 'ride', 53: 'ride', 54: 'tamb', 55: 'crash', 56: 'cowbell', 57: 'crash', 59: 'ride', 70: 'shaker', 75: 'clave', 82: 'shaker' })[k] || (k < 41 ? 'strap' : k < 46 ? 'tomlow' : k < 51 ? 'tomhigh' : 'conga'),
  toneFor: g => g < 8 ? ['grand', 'grand'] : g < 16 ? ['synth', 'bell'] : g < 24 ? ['synth', 'organ'] : g < 26 ? ['grand', g === 24 ? 'gnylon' : 'gacoustic'] : g < 32 ? ['grand', g > 28 ? 'gdrive' : 'gelectric'] : g < 40 ? ['synth', 'bupright'] : g < 56 ? ['synth', 'strings'] : g < 80 ? ['synth', 'flute'] : g < 88 ? ['synth', 'sqlead'] : ['synth', 'pad'],
  vlq(n) { const o = [n & 127]; while (n >>= 7) o.unshift(n & 127 | 128); return o; },
  write(P, mode, pat) {
    const end = mode === 'song' ? songEnd(P) : patLen(P.patterns.find(p => p.id === pat)), all = notesBetween(P, mode, pat, 0, end).filter(x => !x.c.mute); if (!all.length) throw new Error('There are no notes to export yet.');
    const txt = s => [...new TextEncoder().encode(s)], u4 = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], us = Math.round(6e7 / P.bpm);
    const track = evs => { let at = 0; const b = []; for (const [t, ...d] of evs.sort((x, y) => x[0] - y[0] || (x[1] >> 4 === 8 ? 0 : 1) - (y[1] >> 4 === 8 ? 0 : 1))) { b.push(...this.vlq(t - at), ...d); at = t; } b.push(0, 255, 47, 0); return [...txt('MTrk'), ...u4(b.length), ...b]; };
    const name = s => { const t = txt(s); return [0, 255, 3, ...this.vlq(t.length), ...t]; }, tr = [track([name(P.name), [0, 255, 81, 3, us >> 16, us >> 8 & 255, us & 255]])]; let n = 0;
    for (const c of P.channels) {
      const ns = all.filter(x => x.c.id === c.id); if (!ns.length) continue; const drum = c.kind === 'drum', ch = drum ? 9 : [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15][n++ % 15], evs = [name(c.name)];
      for (const x of ns) { const k = drum ? this.GM[c.src] || 36 : clamp(x.n.k + (c.p.oct || 0) * 12, 0, 127), a = Math.round(warp(x.t, P.swing)); evs.push([a, 144 | ch, k, Math.max(1, Math.round(x.n.v * 127))], [Math.max(a + 1, Math.round(warp(x.t + x.l, P.swing)) - 1), 128 | ch, k, 0]); }
      tr.push(track(evs));
    }
    return new Uint8Array([...txt('MThd'), 0, 0, 0, 6, 0, 1, tr.length >> 8, tr.length & 255, 0, BEAT].concat(...tr));
  },
  read(buf, title) {
    const b = new Uint8Array(buf), bad = () => new Error('That file is not a MIDI file this app can read.'), four = i => String.fromCharCode(...b.slice(i, i + 4)), n4 = i => b[i] * 16777216 + (b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]);
    if (four(0) !== 'MThd' || b.length < 14) throw bad(); const div = b[12] << 8 | b[13]; if (!div || div & 0x8000) throw bad();
    const q = BEAT / div, parts = new Map(); let bpm = 0, i = 8 + n4(4), tn = 0;
    while (i + 8 <= b.length) {
      const type = four(i), stop = Math.min(b.length, i + 8 + n4(i + 4)); i += 8; if (type !== 'MTrk') { i = stop; continue; }
      let t = 0, run = 0, name = ''; const on = new Map(), prog = {}, num7 = () => { let v = 0, c; do { c = b[i++]; v = v * 128 + (c & 127); } while (c & 128 && i < stop); return v; };
      const off = (id, ch, k) => { const s = on.get(id); if (!s) return; on.delete(id); const key = tn + '.' + ch; if (!parts.has(key)) parts.set(key, { ch, prog: prog[ch] || 0, name: '', ns: [] }); const p = parts.get(key); p.name = name; p.ns.push({ t: Math.round(s.t * q), l: Math.max(3, Math.round((t - s.t) * q)), k, v: +(s.v / 127).toFixed(2) }); };
      while (i < stop) {
        t += num7(); let s = b[i]; if (s & 128) i++; else s = run;
        if (s === 255) { const m = b[i++], len = num7(); if (m === 81 && len === 3 && !bpm) bpm = 6e7 / (b[i] << 16 | b[i + 1] << 8 | b[i + 2]); if (m === 3 && !name) name = new TextDecoder().decode(b.slice(i, i + Math.min(len, 60))); i += len; continue; }
        if (s === 240 || s === 247) { i += num7(); continue; } if (s < 128 || s > 239) throw bad();
        run = s; const ch = s & 15, op = s >> 4, d1 = b[i++], d2 = op === 12 || op === 13 ? 0 : b[i++], id = ch * 128 + d1;
        if (op === 9 && d2) { off(id, ch, d1); on.set(id, { t, v: d2 }); } else if (op === 8 || op === 9) off(id, ch, d1); else if (op === 12) prog[ch] = d1;
      }
      for (const id of [...on.keys()]) off(id, id >> 7, id & 127); i = stop; tn++;
    }
    const chans = []; for (const x of parts.values()) if (x.ch === 9) { const by = new Map(); for (const n of x.ns) { const d = this.drumFor(n.k); if (!by.has(d)) by.set(d, []); by.get(d).push({ ...n, k: 60, l: STEP }); } for (const [d, ns] of by) chans.push(['drum', d, '', ns]); } else chans.push([...this.toneFor(x.prog), x.name, x.ns]);
    if (!chans.length) throw new Error('That MIDI file has no notes in it.');
    const p = blankProject(title), used = chans.slice(0, 64), end = Math.min(MAXBARS, Math.ceil(used.reduce((m, c) => c[3].reduce((e, n) => Math.max(e, n.t + 1), m), 1) / BAR)); p.bpm = clamp(Math.round((bpm || 120) * 100) / 100, 40, 240);
    used.forEach(([kind, src, name, ns], j) => { const c = newChannel(p, kind, src, { ins: 1 + j % INSERTS, vol: 0.6 }); if (name.trim()) c.name = name.trim().slice(0, 40); const o = c.p.oct || 0; c.tmp = ns.map(n => ({ ...n, k: kind === 'drum' ? 60 : clamp(n.k - o * 12, KEY_LO, KEY_HI) })); });
    for (const c of p.channels) if (/^Insert/.test(p.mixer[c.ins].name)) p.mixer[c.ins].name = c.name;
    for (let s = 0; s < end; s += 8) { const len = Math.min(8, end - s), pat = newPattern(p, `Bars ${s + 1} to ${s + len}`, len), A = s * BAR, B = A + len * BAR; for (const c of p.channels) { const ns = c.tmp.filter(n => n.t >= A && n.t < B).map(n => ({ ...n, t: n.t - A, l: Math.min(n.l, B - n.t) })); if (ns.length) pat.notes[c.id] = ns; } p.clips.push({ p: pat.id, tr: 0, t: A, l: len * BAR, o: 0 }); }
    p.channels.forEach(c => { delete c.tmp; }); return sanitize(p);
  },
  async save() {
    try { const song = S.mode === 'song' && songEnd(P) > 0, name = fileName(song ? P.name : P.name + ' ' + curPat().name) + '.mid', data = this.write(P, song ? 'song' : 'pattern', S.pat);
      if (await (Files.hosted() ? Files.save(name.replace(/mid$/, 'zip'), zip([{ name, data }])) : Files.save(name, new Blob([data], { type: 'audio/midi' })))) toast(name + ' saved');
    } catch (e) { toast(e.message); }
  },
  async open(f) { try { const p = this.read(await f.arrayBuffer(), str(f.name.replace(/\.midi?$/i, ''), 'MIDI beat', 60)); await openProject(p, p.name + ' opened. Undo returns to the last project.'); } catch (e) { toast(e.message); } },
  access: null,
  async connect(quiet) {
    if (!navigator.requestMIDIAccess) { if (!quiet) toast('This browser cannot use MIDI keyboards. Chrome and Edge can.'); return; }
    try { this.access ||= await navigator.requestMIDIAccess(); } catch { if (!quiet) toast('MIDI access was not allowed'); return; }
    const wire = () => { const ins = [...this.access.inputs.values()]; ins.forEach(i => { i.onmidimessage = e => this.message(e.data); }); return ins; };
    this.access.onstatechange = wire; const ins = wire(); if (!quiet) toast(ins.length ? ins.map(i => i.name).join(', ') + ' connected. It plays the selected channel.' : 'Ready. Plug in your MIDI keyboard.');
  },
  message(d) {
    const op = d[0] >> 4, k = d[1], id = 'midi' + k; if (op !== 8 && op !== 9) return;
    if (op === 9 && d[2]) { const c = curCh(); if (!c) return; Player.noteOn(id, c, k, clamp(d[2] / 127, 0.05, 1)); piano.live.add(k); } else { finishNote(Player.noteOff(id)); piano.live.delete(k); }
    piano.dirty = true;
  },
};

/* On its own website the app can be installed and works offline. */
function installable() {
  if (Files.hosted() || !('serviceWorker' in navigator) || !(location.protocol === 'https:' || /[?&]offline\b/.test(location.search))) return;
  document.head.append(h('link', { rel: 'manifest', href: 'manifest.webmanifest' }), h('link', { rel: 'apple-touch-icon', href: 'icons/icon-192.png' }));
  navigator.serviceWorker.register('sw.js').catch(() => { /* the app still works online */ });
}
