'use strict';
/* Where the current pattern is playing, in ticks, or -1. */
function patPos() {
  if (!Player.playing) return S.mode === 'pattern' ? Player.start : -1;
  const t = Player.pos(); if (t < 0) return -1;
  if (S.mode === 'pattern') return t;
  for (const c of P.clips) if (c.p === S.pat && t >= c.t && t < c.t + c.l && !P.tracks[c.tr].mute) return (t - c.t + c.o) % patLen(curPat());
  return -1;
}
const chColor = c => COLORS[P.channels.indexOf(c) % COLORS.length];
// The whole app takes the colour of the selected channel.
function paintApp() { const c = curCh(); C.acc = c ? chColor(c) : COLORS[1]; document.documentElement.style.setProperty('--acc', C.acc); if (piano) piano.dirty = true; }
const opt = (list, cur) => list.map(([v, t]) => h('option', { value: v, selected: String(v) === String(cur) }, t));
const btn = (label, onclick, props = {}) => h('button', { class: 'btn', onclick, ...props }, label);

const Rack = {
  velo: false, minis: [], lampEls: [], lastLamp: -1, page: 0, per: 32,
  // How many steps fit side by side: two bars, one bar, or half a bar on a phone.
  fitPer() { const l = $('rack').querySelector('.left'), w = $('rack').clientWidth - (l ? l.offsetWidth : 330) - 18, min = matchMedia('(pointer:coarse)').matches ? 21 : 13; return w >= 32 * min ? 32 : w >= 16 * min ? 16 : 8; },
  fit() {
    const box = $('rack'); if (!box.clientHeight) return; if (this.stale) { this.render(); return; }
    if (this.fitPer() !== this.per) { this.render(); return; }
    const n = Math.max(1, P.channels.length), extra = 14 + (box.querySelector('.vels') ? 48 : 0);
    box.style.setProperty('--rh', clamp(Math.floor((box.clientHeight - extra) / n), 20, 40) + 'px');
    for (const f of this.minis) f();
  },
  tools() {
    const pat = curPat();
    $('rk-tools').replaceChildren(...[
      btn('Add channel', () => { if (Views.compact) Views.show('browser'); else { $('find').focus(); toast('Pick a sound on the left and press Add'); } }),
      h('label', { class: 'field' }, 'Length', h('select', { id: 'patlen', 'aria-label': 'Pattern length in bars', onchange: e => { setPatBars(+e.target.value); } }, opt([1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, n + (n > 1 ? ' bars' : ' bar')]), pat.bars))),
      btn('Velocity', () => { this.velo = !this.velo; this.render(); }, { 'aria-pressed': pressed(this.velo), title: 'Show how hard each step of the selected channel hits' }),
      pat.bars * 16 > this.per ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Steps shown' }, Array.from({ length: pat.bars * 16 / this.per }, (_, i) => h('button', { 'aria-pressed': pressed(i === this.page), 'aria-label': `Steps ${i * this.per + 1} to ${(i + 1) * this.per}`, onclick: () => { this.page = i; this.render(); } }, String(i * this.per + 1)))) : null,
      btn('Clear pattern', () => { pat.notes = {}; commit(); refresh(); })].filter(Boolean));
  },
  render() {
    const box = $('rack'), pat = curPat(); this.stale = !box.clientWidth && this.lampEls.length > 0; if (this.stale) return;   // drawn when it is next on screen
    if (box.clientWidth) this.per = this.fitPer();
    this.page = clamp(this.page, 0, Math.ceil(pat.bars * 16 / this.per) - 1); this.tools(); this.minis = [];
    const n = Math.min(this.per, pat.bars * 16), off = this.page * this.per, sl = box.scrollLeft, st = box.scrollTop;
    const f = document.activeElement, fk = box.contains(f) && f.dataset.k;
    const rows = [h('div', { class: 'row lamps' }, h('div', { class: 'left' }), h('div', { class: 'steps' }, this.lampEls = Array.from({ length: n }, () => h('i', { class: 'st lamp' }))))];
    P.channels.forEach(c => {
      const ns = pat.notes[c.id] || [], col = chColor(c);
      const left = h('div', { class: 'left' },
        h('button', { class: 'led', 'data-k': 'm' + c.id, 'aria-label': 'Mute ' + c.name, title: 'Mute', 'aria-pressed': pressed(c.mute), onclick: () => { c.mute ^= 1; commit(); this.render(); } }),
        h('button', { class: 'solo', 'data-k': 's' + c.id, 'aria-label': 'Solo ' + c.name, title: 'Solo', 'aria-pressed': pressed(c.solo), onclick: () => { c.solo ^= 1; commit(); this.render(); } }, 'S'),
        dial({ label: c.name + ' pan', cls: 's', min: -1, max: 1, def: 0, fmt: panFmt, get: () => c.pan, set: v => { c.pan = Math.abs(v) < 0.02 ? 0 : v; Inspector.chan(c); } }),
        dial({ label: c.name + ' volume', cls: 's', min: 0, max: 1.25, def: 0.8, fmt: dB, get: () => c.vol, set: v => { c.vol = v; Inspector.chan(c); } }),
        h('select', { 'aria-label': 'Mixer insert for ' + c.name, title: 'Mixer insert', 'data-k': 'i' + c.id, onchange: e => { c.ins = +e.target.value; commit(); Mixer.fx(); if (c.id === S.ch) Inspector.render(); } }, opt(P.mixer.map((m, i) => [i, i || 'M']), c.ins)),
        h('button', { class: 'nm', c: col, 'data-k': 'n' + c.id, 'data-id': c.id, onclick: () => { selectChannel(c.id); Player.preview(getCh(c.id)); }, ondblclick: () => renameChannel(c), oncontextmenu: e => { e.preventDefault(); selectChannel(c.id); channelMenu(e, c); } }, c.name),
        h('button', { class: 'more', 'data-k': 'o' + c.id, 'aria-label': 'Options for ' + c.name, onclick: e => channelMenu(e.currentTarget, c) }, '⋮'));
      let right;
      if (isSteps(ns)) {
        const on = new Map(ns.map(x => [x.t / STEP, x.v]));
        right = h('div', { class: 'steps', 'data-ch': c.id }, Array.from({ length: n }, (_, j) => j + off).map(i => h('button', { class: 'st' + (on.has(i) ? ' on' : '') + (i >> 2 & 1 ? ' alt' : ''), 'data-i': i, 'data-k': c.id + '.' + i, 'aria-label': `${c.name}, step ${i + 1}`, 'aria-pressed': pressed(on.has(i)), style: on.has(i) ? `opacity:${0.5 + on.get(i) / 2}` : null })));
      } else {
        const cv = h('canvas', { class: 'mini' }), b = h('button', { class: 'minib', 'data-k': 'p' + c.id, 'aria-label': 'Open ' + c.name + ' in the piano roll', title: 'Open in the piano roll', onclick: () => { selectChannel(c.id); Views.show('piano'); piano.centre(); } }, cv);
        right = h('div', { class: 'steps' }, b); this.minis.push(() => this.mini(cv, ns, n, off, col));
      }
      rows.push(h('div', { class: 'row' + (c.id === S.ch ? ' sel' : ''), 'data-row': c.id, style: `--c:${col};--acc:${col}` }, left, right));
      if (this.velo && c.id === S.ch && ns.length && isSteps(ns)) rows.push(h('div', { class: 'row vels', c: col }, h('div', { class: 'left' }, 'Drag to set velocity'), h('div', { class: 'steps', 'data-vel': c.id }, Array.from({ length: n }, (_, j) => j + off).map(i => { const x = ns.find(q => q.t === i * STEP); return h('div', { class: 'st vel', 'data-i': i }, x ? h('i', { style: `height:${x.v * 100}%` }) : ''); }))));
    });
    if (!P.channels.length) rows.push(h('p', { style: 'padding:24px;color:var(--dim)' }, 'No channels yet. Add a sound to start.'));
    box.replaceChildren(...rows); this.fit(); box.scrollLeft = sl; box.scrollTop = st; this.lastLamp = -1;
    if (fk) { const e = box.querySelector(`[data-k="${CSS.escape(fk)}"]`); if (e) e.focus({ preventScroll: true }); }
  },
  soon() { if (!this.due) this.due = requestAnimationFrame(() => { this.due = 0; this.render(); }); },
  // Moves the highlight without rebuilding every step.
  mark() {
    const rows = $('rack').querySelectorAll('[data-row]'); if (this.velo || this.stale || rows.length !== P.channels.length) { this.render(); return; }
    rows.forEach(r => r.classList.toggle('sel', +r.dataset.row === S.ch));
  },
  mini(cv, ns, steps, off, col) {
    const w = cv.clientWidth, H = cv.clientHeight, r = devicePixelRatio || 1; if (!w) return; cv.width = w * r; cv.height = H * r;
    const x = cv.getContext('2d'); x.scale(r, r); let lo = Math.min(...ns.map(n => n.k)), hi = Math.max(...ns.map(n => n.k)); if (hi - lo < 11) { const m = (hi + lo) / 2; lo = m - 5.5; hi = m + 5.5; }
    x.fillStyle = col; for (const n of ns) x.fillRect((n.t / STEP - off) / steps * w, 2 + (hi - n.k) / (hi - lo) * (H - 7), Math.max(2, n.l / STEP / steps * w - 1), 3);
  },
  toggle(id, i, to) {
    const pat = curPat(), ns = notesOf(pat, id), t = i * STEP, had = ns.some(n => n.t === t);
    if (to === undefined) to = !had;
    if (to === had) return;
    if (to) ns.push({ t, l: STEP, k: 60, v: 0.8 }); else pat.notes[id] = ns.filter(n => n.t !== t);
    const el = $('rack').querySelector(`[data-k="${id}.${i}"]`); if (el) { el.classList.toggle('on', to); el.setAttribute('aria-pressed', pressed(to)); el.style.opacity = to ? 0.9 : ''; }
    if (to && !Player.playing) Player.preview(getCh(id));
    piano.dirty = playlist.dirty = true;
  },
  bind() {
    const box = $('rack'); let paint = null, vel = null, mouse = false;
    const hit = e => { const el = document.elementFromPoint(e.clientX, e.clientY), s = el && el.closest('.st'); return s && box.contains(s) && s.parentNode; };
    const cell = e => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest('.st'); };
    const setVel = e => {
      const lane = box.querySelector('[data-vel]'); if (!lane) return;
      let best = null, d = 1e9; for (const s of lane.children) { const r = s.getBoundingClientRect(), q = Math.abs(e.clientX - (r.left + r.width / 2)); if (q < d) { d = q; best = s; } }
      const r = best.getBoundingClientRect(), n = notesOf(curPat(), vel).find(q => q.t === best.dataset.i * STEP); if (!n || d > 30) return;
      n.v = +clamp((r.bottom - e.clientY) / r.height, 0.05, 1).toFixed(2); best.firstChild.style.height = n.v * 100 + '%';
    };
    addEventListener('keydown', () => { mouse = false; }, true);
    box.addEventListener('pointerdown', e => {
      mouse = false;
      const s = e.target.closest('.st'); if (!s) return;
      if (s.parentNode.dataset.vel) { vel = +s.parentNode.dataset.vel; setVel(e); e.preventDefault(); return; }
      const ch = +s.parentNode.dataset.ch; if (!ch || e.pointerType === 'touch') return;
      e.preventDefault(); mouse = true; paint = { ch, to: e.button === 2 ? false : !s.classList.contains('on') };
      this.toggle(ch, +s.dataset.i, paint.to);
    });
    addEventListener('pointermove', e => { if ((vel || paint) && e.pointerType === 'mouse' && !e.buttons) end(); if (vel) setVel(e); else if (paint) { const s = cell(e); if (s && s.parentNode.dataset.ch == paint.ch && hit(e)) this.toggle(paint.ch, +s.dataset.i, paint.to); } });
    const end = () => { if (vel || paint) { const p = paint; vel = paint = null; commit(); if (p) { if (p.ch !== S.ch) selectChannel(p.ch); else if (this.velo) this.render(); } } };
    addEventListener('pointerup', end); addEventListener('pointercancel', end);
    box.addEventListener('click', e => {
      const s = e.target.closest('.st'); if (mouse) { mouse = false; if (s) return; }
      if (s && s.parentNode.dataset.ch) { const ch = +s.parentNode.dataset.ch; this.toggle(ch, +s.dataset.i); commit(); if (ch !== S.ch) selectChannel(ch); else this.render(); }
    });
    box.addEventListener('contextmenu', e => { if (e.target.closest('.st')) e.preventDefault(); });
  },
  lamp() {
    const t = Player.playing ? patPos() : -1, i = t < 0 ? -1 : Math.floor(t / STEP) - this.page * this.per;
    if (i === this.lastLamp) return;
    if (this.lampEls[this.lastLamp]) this.lampEls[this.lastLamp].classList.remove('now');
    if (this.lampEls[i]) this.lampEls[i].classList.add('now');
    this.lastLamp = i;
  },
};
function setPatBars(n) {
  const pat = curPat(), old = patLen(pat); pat.bars = n;
  let cut = 0; for (const k in pat.notes) { const a = pat.notes[k]; pat.notes[k] = a.filter(x => x.t < n * BAR); cut += a.length - pat.notes[k].length; pat.notes[k].forEach(x => { x.l = Math.min(x.l, n * BAR - x.t); }); }
  for (const c of P.clips) if (c.p === pat.id && c.l === old && !c.o) { c.l = n * BAR; }
  delete playlist.lastFor[pat.id];
  commit(); refresh(); if (cut) toast(cut + ' notes past the new end were removed. Undo brings them back.');
}
async function renameChannel(c) { const v = await askName('Rename channel', c.name); if (v) { getCh(c.id).name = v; commit(); refresh(); } }
function channelMenu(at, c) {
  const pat = curPat(), i = P.channels.indexOf(c), n = pat.bars * 16, ns = () => notesOf(pat, c.id);
  const fill = k => { pat.notes[c.id] = Array.from({ length: Math.floor((n - 1) / k) + 1 }, (_, j) => ({ t: j * k * STEP, l: STEP, k: 60, v: 0.8 })); done(); };
  const shift = d => { const L = patLen(pat); ns().forEach(x => { x.t = (x.t + d * STEP + L) % L; x.l = Math.min(x.l, L - x.t); }); done(); };
  const done = () => { commit(); refresh(); };
  menu(at, [
    { label: c.solo ? 'Unsolo' : 'Solo', run: () => { c.solo ^= 1; done(); } },
    { label: 'Open in piano roll', run: () => { selectChannel(c.id); Views.show('piano'); piano.centre(); } },
    { label: 'Rename', run: () => renameChannel(c) },
    { label: 'Swap sound', run: () => { Library.swap = c.id; Library.render(); if (Views.compact) Views.show('browser'); } },
    { label: 'Duplicate', run: () => { const q = JSON.parse(JSON.stringify(c)); q.id = P.nid++; P.channels.splice(i + 1, 0, q); for (const p of P.patterns) if (p.notes[c.id]) p.notes[q.id] = p.notes[c.id].map(x => ({ ...x })); S.ch = q.id; done(); } },
    '-', { label: 'Fill every 2 steps', run: () => fill(2) }, { label: 'Fill every 4 steps', run: () => fill(4) }, { label: 'Fill every 8 steps', run: () => fill(8) },
    { label: 'Shift left', run: () => shift(-1) }, { label: 'Shift right', run: () => shift(1) }, { label: 'Clear steps and notes', run: () => { pat.notes[c.id] = []; done(); } },
    '-', i > 0 && { label: 'Move up', run: () => { P.channels.splice(i, 1); P.channels.splice(i - 1, 0, c); done(); } }, i < P.channels.length - 1 && { label: 'Move down', run: () => { P.channels.splice(i, 1); P.channels.splice(i + 1, 0, c); done(); } },
    { label: 'Delete channel', run: () => { P.channels.splice(i, 1); P.patterns.forEach(p => { delete p.notes[c.id]; }); if (S.ch === c.id) S.ch = (P.channels[Math.min(i, P.channels.length - 1)] || { id: 0 }).id; done(); toast(c.name + ' deleted. Undo brings it back.'); } },
  ]);
}

/* Sound settings for the selected channel */
const Inspector = {
  tab: { synth: 'Wave', drum: 'Sound' },
  render() {
    if (!$('insp').offsetParent && $('insp').firstChild) return;   // Views draws it again when it is shown
    const c = curCh(), box = $('insp'); if (!c) { box.replaceChildren(h('h2', {}, 'No channel selected')); return; }
    const p = c.p, st = box.scrollTop;
    const K = (label, k, fmt, extra = {}) => dial({ label, min: PARAM_RANGE[k][0], max: PARAM_RANGE[k][1], def: soundDef(c.kind, c.src)[k], fmt, get: () => p[k], set: v => { p[k] = v; }, ...extra });
    const sel = (k, list, label) => h('label', {}, label, h('select', { onchange: e => { p[k] = isNaN(+e.target.value) ? e.target.value : +e.target.value; commit(); this.render(); Player.preview(c); } }, opt(list, p[k])));
    const chk = (k, label) => h('label', {}, h('input', { type: 'checkbox', checked: !!p[k], onchange: e => { p[k] = e.target.checked ? 1 : 0; commit(); if (k === 'rev') this.render(); } }), label);
    const waves = [['sine', 'Sine'], ['triangle', 'Triangle'], ['square', 'Square'], ['sawtooth', 'Saw']], ks = (...a) => h('div', { class: 'knobs' }, a);
    const D = { log: true }, I = { int: true }, tabs = {}, body = [], kind = c.kind === 'synth' || c.kind === 'grand' ? c.kind : 'drum';
    if (kind === 'synth') {
      tabs.Wave = () => [h('div', { class: 'pair' }, sel('w1', waves, 'A'), sel('w2', waves, 'B')), ks(K('B level', 'mix'), K('B pitch', 'semi', semis, I), K('Octave', 'oct', v => (v > 0 ? '+' : '') + v, I), K('Voices', 'uni', String, I), K('Detune', 'det', v => Math.round(v) + ' ct'), K('Sub', 'sub'))];
      tabs.FM = () => [ks(K('FM', 'fm', v => v.toFixed(1)), K('FM ratio', 'fmr', v => v.toFixed(2)), K('Noise', 'noise'), K('Punch', 'pun', v => v.toFixed(1)), K('Vibrato', 'vib', v => Math.round(v) + ' ct'), K('Glide', 'glide', sec)), h('div', { class: 'pair' }, chk('mono', 'One note at a time'))];
      tabs.Filter = () => [ks(K('Cutoff', 'cutoff', hz, D), K('Reso', 'res', v => v.toFixed(1), D), K('Env', 'env', v => v.toFixed(1) + ' oct'), K('Env time', 'fd', sec, D))];
      tabs.Shape = () => [ks(K('Attack', 'a', sec, D), K('Decay', 'd', sec, D), K('Sustain', 's'), K('Release', 'r', sec, D), K('Level', 'lvl'), K('Drive', 'drv'))];
    } else if (kind === 'grand') tabs.Sound = () => [bankOf(c.src) === 'piano' ? h('div', { class: 'pair' }, sel('lay', [[0, 'By velocity'], [1, 'Always soft'], [2, 'Always hard']], 'Touch')) : null,
      ks(K('Tone', 'tone', hz, D), K('Bright', 'bright', gainDb), K('Octave', 'oct', v => (v > 0 ? '+' : '') + v, I), K('Attack', 'a', sec, D), K('Decay', 'dec'), K('Release', 'r', sec, D), K('Level', 'lvl'), K('Drive', 'drv')),
      h('div', { class: 'pair' }, chk('ped', bankOf(c.src) === 'piano' ? 'Hold the sustain pedal' : 'Let notes ring out'))];
    else tabs.Sound = () => {
      const cv = h('canvas', { id: 'wave' }), miss = c.kind === 'sample' && !Buffers.raw.has(c.src);
      const K2 = (...a) => { const e = K(...a); e.addEventListener('pointermove', () => this.wave(cv, c)); e.addEventListener('keyup', () => this.wave(cv, c)); return e; };
      requestAnimationFrame(() => this.wave(cv, c));
      return [cv, miss ? h('p', { style: 'color:var(--yellow);padding:6px 0' }, 'The audio for this sample is not in this browser. Load the file again with Load sample.') : null,
        ks(K('Pitch', 'pit', semis, I), K2('Decay', 'dec'), K('Tone', 'tone', hz, D), K2('Start', 'st'), K2('End', 'en'), K('Drive', 'drv')),
        h('div', { class: 'pair' }, chk('rev', 'Reverse'), chk('gate', 'Stop at note end'))];
    };
    tabs.Channel = () => [h('div', { class: 'pair' }, dial({ label: 'Volume', min: 0, max: 1.25, def: 0.8, fmt: dB, get: () => c.vol, set: v => { c.vol = v; this.rowDials(); } }), dial({ label: 'Pan', min: -1, max: 1, def: 0, fmt: panFmt, get: () => c.pan, set: v => { c.pan = Math.abs(v) < 0.02 ? 0 : v; this.rowDials(); } }),
      h('label', {}, 'Mixer', h('select', { 'aria-label': 'Mixer insert', style: 'max-width:92px', onchange: e => { c.ins = +e.target.value; commit(); Rack.render(); Mixer.fx(); } }, opt(P.mixer.map((m, i) => [i, m.name]), c.ins)))),
      h('div', { class: 'pair' }, sel('cut', [[0, 'None'], [1, 'Group 1'], [2, 'Group 2'], [3, 'Group 3'], [4, 'Group 4']], 'Cut group')), h('div', { class: 'pair' }, chk('sc', 'Triggers Duck in the mixer'))];
    if (!tabs[this.tab[kind]]) this.tab[kind] = Object.keys(tabs)[0];
    body.push(h('div', { class: 'seg', role: 'group', 'aria-label': 'Sound settings' }, Object.keys(tabs).map(t => h('button', { 'aria-pressed': pressed(t === this.tab[kind]), onclick: () => { this.tab[kind] = t; this.render(); } }, t))), ...tabs[this.tab[kind]]());
    box.replaceChildren(h('h2', {}, c.name), ...body.filter(Boolean)); box.scrollTop = this.for === c.id ? st : 0; this.for = c.id;
  },
  // Keep the small knobs in the rack row in step with the large ones here.
  chan(c) { if (c.id === S.ch) $('insp').querySelectorAll('.kn').forEach(k => k.update()); },
  rowDials() { const row = $('rack').querySelector(`[data-row="${S.ch}"]`); if (row) row.querySelectorAll('.kn').forEach(k => k.update()); },
  wave(cv, c) {
    const b = Buffers.get(c), w = cv.clientWidth, H = cv.clientHeight, r = devicePixelRatio || 1; if (!w) return; cv.width = w * r; cv.height = H * r; if (!b) return;
    const x = cv.getContext('2d'), d = b.getChannelData(0), k = d.length / w; x.scale(r, r);
    for (let i = 0; i < w; i++) { let m = 0; for (let j = Math.floor(i * k), e = Math.min(d.length, (i + 1) * k), s = Math.max(1, Math.floor(k / 40)); j < e; j += s) m = Math.max(m, Math.abs(d[j])); const inR = i / w >= c.p.st && i / w <= c.p.en; x.fillStyle = inR ? chColor(c) : '#4a4b43'; x.fillRect(i, H / 2 - m * H * .46, 1, Math.max(1, m * H * .92)); }
  },
};

const Library = {
  swap: 0, q: '', open: 'Kicks',
  add(kind, src, over) {
    if (this.swap && getCh(this.swap)) {
      const c = getCh(this.swap), t = newChannel({ nid: 0, channels: [] }, kind, src, over); Object.assign(c, { kind, src, name: t.name, p: t.p }); S.ch = c.id; this.swap = 0; this.render(); commit(); refresh(); toast('Sound swapped to ' + t.name); Player.preview(c); return c;
    }
    if (P.channels.length >= 64) { toast('64 channels is the limit'); return null; }
    const used = new Set(P.channels.map(c => c.ins)); let ins = 1; while (ins < INSERTS && used.has(ins)) ins++; if (used.has(ins)) ins = 0;
    const c = newChannel(P, kind, src, { ins, ...over }); if (ins && /^Insert/.test(P.mixer[ins].name)) P.mixer[ins].name = c.name.slice(0, 40);
    S.ch = c.id; commit(); refresh(); $('rack').scrollTop = 1e6; toast(c.name + ' added'); return c;
  },
  render() {
    const q = this.q.toLowerCase(), cats = new Map(); let any = false;
    $('swapnote').hidden = !this.swap || !getCh(this.swap); if (!$('swapnote').hidden) $('swapnote').replaceChildren('Pick the new sound for ' + getCh(this.swap).name + '. ', h('button', { style: 'text-decoration:underline', onclick: () => { this.swap = 0; this.render(); } }, 'Cancel'));
    for (const [kind, list] of [['drum', DRUMS], ['grand', GRANDS], ['synth', SYNTHS]]) for (const s of list) if (!q || (s.name + ' ' + s.cat).toLowerCase().includes(q)) { any = true; if (!cats.has(s.cat)) cats.set(s.cat, []); cats.get(s.cat).push([kind, s]); }
    $('lib').replaceChildren(...[...cats].flatMap(([cat, xs]) => [h('h2', {}, h('button', { 'aria-expanded': pressed(q || this.open === cat), onclick: () => { this.open = this.open === cat ? '' : cat; this.render(); } }, cat, h('span', {}, String(xs.length)))), ...(q || this.open === cat ? xs : []).map(([kind, s]) => h('div', { class: 'snd' }, h('button', { title: 'Hear ' + s.name, onclick: () => Player.audition(kind, s.id), ondblclick: () => this.add(kind, s.id) }, s.name), h('button', { 'aria-label': (this.swap ? 'Use ' : 'Add ') + s.name, onclick: () => this.add(kind, s.id) }, this.swap ? 'Use' : 'Add')))]), any ? '' : h('p', { class: 'none' }, 'No sound matches that search.'));
  },
  async import(files) {
    for (const f of files) {
      if (f.size > 30e6) { toast(f.name + ' is over 30 MB, so it was not loaded'); continue; }
      try {
        const bytes = await f.arrayBuffer(), buf = await Buffers.decode(bytes), id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
        Buffers.raw.set(id, buf); const kept = await Store.set('sample:' + id, bytes);
        const c = this.add('sample', id, { name: f.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Sample' }); if (c) Player.preview(c);
        if (!kept) toast('Sample added. This browser blocks storage, so save the project file to keep it.');
      } catch { toast(f.name + ' could not be read as audio'); }
    }
  },
};

const Mixer = {
  meters: [], buf: new Float32Array(1024), lv: [],
  render() {
    const box = $('strips'), sl = box.scrollLeft; this.meters = [];
    box.replaceChildren(...P.mixer.map((m, i) => {
      const bar = h('i'), db = h('span', { class: 'db' }, dB(m.vol)); this.meters.push(bar);
      const f = dial({ fader: true, label: m.name + ' volume', min: 0, max: 1.25, def: 0.8, fmt: dB, get: () => m.vol, set: v => { m.vol = v; db.textContent = dB(v); if (!i) Bar.master.update(); } });
      if (!i) this.masterFader = { update() { f.update(); db.textContent = dB(P.mixer[0].vol); } };
      const tog = (k, t, name) => h('button', { class: k[0], 'aria-pressed': pressed(m[k]), 'aria-label': `${name} ${m.name}`, title: name, onclick: e => { m[k] ^= 1; e.currentTarget.setAttribute('aria-pressed', pressed(m[k])); commit(); } }, t);
      return h('div', { class: 'strip' + (i === S.strip ? ' sel' : ''), onpointerdown: () => { if (S.strip !== i) { S.strip = i; [...box.children].forEach((s, j) => s.classList.toggle('sel', j === i)); this.fx(); } } },
        h('button', { class: 'nmx', title: m.name + ' (double-click to rename)', onclick: () => { S.strip = i; [...box.children].forEach((s, j) => s.classList.toggle('sel', j === i)); this.fx(); }, ondblclick: async () => { const v = await askName('Rename mixer track', m.name); if (v) { P.mixer[i].name = v; commit(); this.render(); } } }, m.name),
        dial({ label: m.name + ' pan', cls: 's', min: -1, max: 1, def: 0, fmt: panFmt, get: () => m.pan, set: v => { m.pan = Math.abs(v) < 0.02 ? 0 : v; } }),
        h('div', { class: 'mid' }, f, h('div', { class: 'mtr' }, bar)), db,
        h('div', { class: 'ms' }, tog('mute', 'M', 'Mute'), i ? tog('solo', 'S', 'Solo') : null));
    })); box.scrollLeft = sl; this.fx();
  },
  fx() {
    const i = S.strip, m = P.mixer[i], K = (label, k, fmt) => dial({ label, min: STRIP_RANGE[k][0], max: STRIP_RANGE[k][1], def: STRIP_DEF[k], fmt, get: () => m[k], set: v => { m[k] = v; } }), G = (label, k, min, max, def, fmt, x) => dial({ label, min, max, def, fmt, get: () => P[k], set: v => { P[k] = v; }, ...x });
    const chans = P.channels.filter(c => c.ins === i).map(c => c.name).join(', ');
    $('fx').replaceChildren(h('h2', {}, m.name), h('p', { style: 'color:var(--dim);font-size:14px' }, i ? (chans ? 'Plays ' + chans : 'No channels use this insert yet') : 'Everything passes through here'),
      h('div', { class: 'knobs' }, K('Low', 'lo', gainDb), K('Mid', 'mid', gainDb), K('High', 'hi', gainDb), K('Filter', 'filt', v => Math.abs(v) < 0.02 ? 'Off' : (v < 0 ? 'LP ' : 'HP ') + pct(Math.abs(v))), K('Drive', 'drive'), K('Comp', 'comp'), ...(i ? [K('Duck', 'duck'), K('Delay', 'dly'), K('Reverb', 'rev')] : [])),
      h('h3', {}, 'Delay and reverb, all tracks'), h('div', { class: 'knobs' }, G('Repeats', 'dlyFb', 0, 0.85, 0.35), G('Room', 'revSize', 0.3, 6, 1.8, sec, { log: true }),
        h('label', { class: 'field' }, 'Time', h('select', { 'aria-label': 'Delay time', onchange: e => { P.dlyTime = +e.target.value; commit(); } }, opt([[0.25, '1 step'], [0.5, '1/2 beat'], [0.75, '3 steps'], [1, '1 beat'], [1.5, '1 1/2 beats'], [2, '2 beats']], P.dlyTime)))));
  },
  meter() {
    if (!Player.g || !this.meters[0] || !this.meters[0].offsetParent) return;
    Player.g.strips.forEach((s, i) => { s.an.getFloatTimeDomainData(this.buf); let m = 0; for (const v of this.buf) { const a = Math.abs(v); if (a > m) m = a; } const p = clamp((20 * Math.log10(m + 1e-5) + 48) / 54, 0, 1); this.lv[i] = Math.max(p, (this.lv[i] || 0) - 0.025); this.meters[i].style.clipPath = `inset(${100 - this.lv[i] * 100}% 0 0)`; });
  },
};

const Views = {
  top: 'playlist', bot: 'rack', one: 'rack', compact: false,
  names: { browser: 'Sounds', rack: 'Rack', piano: 'Piano roll', playlist: 'Playlist', mixer: 'Mixer' },
  pianoRack: false,
  show(v) { if (v === 'rack' || v === 'mixer') this.pianoRack = true; if (v === 'playlist' || v === 'piano') this.top = v; else if (v !== 'browser') this.bot = v; this.one = v; this.apply(); },
  navOff: (() => { try { return localStorage.getItem('beat-maker-nav') === 'off'; } catch { return false; } })(),
  foldNav(off) {
    this.navOff = off; try { localStorage.setItem('beat-maker-nav', off ? 'off' : 'on'); } catch { /* not remembered when storage is blocked */ }
    this.apply(); $(off ? 'navopen' : 'navclose').focus({ preventScroll: true });
  },
  apply() {
    const small = innerWidth < 1000 || innerHeight < 620, b = document.body; this.compact = small;
    b.classList.toggle('pfull', !small && this.top === 'piano' && !this.pianoRack); if ($('pr-rack')) { $('pr-rack').hidden = small; $('pr-rack').textContent = this.pianoRack ? 'Hide rack' : 'Show rack'; }
    b.classList.toggle('compact', small); for (const k in this.names) b.classList.toggle('is-' + k, this.one === k);
    for (const [k, on] of [['playlist', this.top === 'playlist'], ['piano', this.top === 'piano'], ['rack', this.bot === 'rack'], ['mixer', this.bot === 'mixer']]) $('v-' + k).hidden = !on;
    document.querySelectorAll('.tabs').forEach(t => { const top = t.dataset.pane === 'top'; t.replaceChildren(...(top ? ['playlist', 'piano'] : ['rack', 'mixer']).map(v => h('button', { 'aria-selected': pressed(this[top ? 'top' : 'bot'] === v), role: 'tab', onclick: () => this.show(v) }, v === 'rack' ? 'Channel rack' : this.names[v]))); t.setAttribute('role', 'tablist'); });
    $('mobnav').replaceChildren(...Object.entries(this.names).map(([k, n]) => h('button', { 'aria-current': pressed(this.one === k), onclick: () => this.show(k) }, n)), h('button', { id: 'navclose', 'aria-expanded': 'true', 'aria-controls': 'mobnav', 'aria-label': 'Hide the navigation bar', title: 'Hide the navigation bar', onclick: () => this.foldNav(true) }));
    $('navclose').innerHTML = '<svg viewBox="0 0 20 20"><path d="m5 12 5-5 5 5"/></svg>'; $('navopen').firstChild.textContent = this.names[this.one]; b.classList.toggle('navoff', this.navOff);
    piano.layout(); playlist.layout(); if (this.top === 'piano' && !piano.placed && piano.h) { piano.placed = true; piano.centre(); }
    if (this.bot === 'rack') { Inspector.render(); Rack.fit(); }
  },
  tools(g, extra) {
    const list = [['draw', 'Draw'], ['select', 'Select'], ['erase', 'Erase'], ...(g === playlist ? [['slice', 'Slice']] : []), ['hand', 'Pan']];
    return [h('div', { class: 'seg', role: 'group', 'aria-label': 'Tool' }, list.map(([k, t]) => h('button', { 'aria-pressed': pressed(g.tool === k), onclick: e => { g.tool = k; g.root.classList.toggle('hand', k === 'hand'); [...e.currentTarget.parentNode.children].forEach(b => b.setAttribute('aria-pressed', pressed(b === e.currentTarget))); } }, t))),
      h('label', { class: 'field' }, 'Snap', h('select', { onchange: e => { g.snap = +e.target.value; g.dirty = true; } }, opt((g === playlist ? SNAPS.filter(s => [BAR, BEAT, STEP].includes(s[1])) : SNAPS).map(([t, v]) => [v, t]), g.snap))), ...extra,
      h('div', { class: 'grp' }, btn('−', () => g.zoom(1 / 1.35), { class: 'btn ico', 'aria-label': 'Zoom out' }), btn('+', () => g.zoom(1.35), { class: 'btn ico', 'aria-label': 'Zoom in' }), btn('Fit', () => g.fitAll(), { title: 'Show everything at once' }))];
  },
  toolbars() {
    const c = curCh();
    $('pr-tools').replaceChildren(h('select', { id: 'pr-ch', 'aria-label': 'Channel', style: 'max-width:150px', onchange: e => { selectChannel(+e.target.value); piano.centre(); } }, opt(P.channels.map(x => [x.id, x.name]), c && c.id)), ...this.tools(piano, [
      h('label', { class: 'field' }, 'Draws', h('select', { onchange: e => { piano.chord = e.target.value; } }, opt(Object.keys(CHORDS).map(k => [k, k]), piano.chord))),
      h('label', { class: 'field' }, 'Scale', h('select', { 'aria-label': 'Scale root', onchange: e => { piano.key = +e.target.value; piano.dirty = true; } }, opt(NOTE_NAMES.map((n, i) => [i, n]), piano.key)), h('select', { 'aria-label': 'Scale', style: 'width:104px', onchange: e => { piano.scale = e.target.value; piano.dirty = true; } }, opt(Object.keys(SCALES).map(k => [k, k]), piano.scale || 'No scale'))),
      btn('Quantize', () => piano.quantize(), { title: 'Move notes to the nearest snap line (Ctrl+Q)' }), btn('Tools', e => NoteTools.menu(e.currentTarget), { id: 'pr-tool', 'aria-haspopup': 'menu', title: 'Chop, strum, arpeggio, humanize and more' }), btn('Velocity', e => { piano.vel = !piano.vel; e.currentTarget.setAttribute('aria-pressed', pressed(piano.vel)); piano.layout(); }, { 'aria-pressed': pressed(piano.vel), title: 'Show or hide how hard each note is hit' }), btn(this.pianoRack ? 'Hide rack' : 'Show rack', () => { this.pianoRack = !this.pianoRack; this.apply(); }, { id: 'pr-rack', title: 'Share the screen with the channel rack and mixer', hidden: this.compact }), btn('Ghosts', e => { piano.ghosts = !piano.ghosts; e.currentTarget.setAttribute('aria-pressed', pressed(piano.ghosts)); piano.dirty = true; }, { 'aria-pressed': pressed(piano.ghosts), title: 'Show notes from the other channels' })]));
    this.plTools();
  },
  plTools() {
    const old = $('chips'), sl = old ? old.scrollLeft : 0;
    $('pl-tools').replaceChildren(...this.tools(playlist, [btn('Clear loop', () => { P.loop = null; commit(); this.loopBtn(); playlist.dirty = true; }, { id: 'noloop', title: 'Drag along the bar numbers to loop a section' })]), h('div', { class: 'chips', id: 'chips' }, P.patterns.map(p => h('button', { class: 'chip', c: COLORS[p.color], 'aria-pressed': pressed(p.id === S.pat), onclick: () => selectPattern(p.id), oncontextmenu: e => { e.preventDefault(); selectPattern(p.id); patternMenu(e); } }, h('i'), p.name)))); $('chips').scrollLeft = sl; this.loopBtn();
  },
  loopBtn() { const b = $('noloop'); if (b) b.hidden = !P.loop; },
};

const Bar = {
  init() {
    this.swing = dial({ label: 'Swing', cls: 'bar', min: 0, max: 1, def: 0, get: () => P.swing, set: v => { P.swing = v; } });
    this.master = dial({ label: 'Master', cls: 'bar', min: 0, max: 1.25, def: 0.8, fmt: dB, get: () => P.mixer[0].vol, set: v => { P.mixer[0].vol = v; if (Mixer.masterFader) Mixer.masterFader.update(); } });
    $('k-swing').append(this.swing); $('k-master').append(this.master);
  },
  render() {
    $('pname').textContent = P.name; if (document.activeElement !== $('bpm')) $('bpm').value = +P.bpm.toFixed(2); this.swing.update(); this.master.update();
    $('m-pattern').setAttribute('aria-pressed', pressed(S.mode === 'pattern')); $('m-song').setAttribute('aria-pressed', pressed(S.mode === 'song'));
    const p = curPat(); $('patbtn').replaceChildren(h('i', { c: COLORS[p.color] }), h('span', {}, p.name)); $('undo').disabled = !History.past.length; $('redo').disabled = !History.future.length;
    $('play').classList.toggle('on', Player.playing); $('play').setAttribute('aria-label', Player.playing ? 'Stop' : 'Play'); $('rec').setAttribute('aria-pressed', pressed(Player.recording)); $('metro').setAttribute('aria-pressed', pressed(Player.metro));
  },
};
function patternMenu(at) {
  const p = curPat(), i = P.patterns.indexOf(p), done = () => { commit(); refresh(); };
  menu(at, [{ title: 'Patterns' }, ...(at === $('patbtn') ? P.patterns.map(q => ({ label: q.name, color: COLORS[q.color], note: q.id === S.pat ? 'Open' : '', run: () => selectPattern(q.id) })) : []), ...(at === $('patbtn') ? ['-'] : []),
    { label: 'Rename ' + p.name, run: async () => { const v = await askName('Rename pattern', p.name); if (v) { getPat(p.id).name = v; done(); } } },
    { label: 'Duplicate', run: () => { const q = JSON.parse(JSON.stringify(p)); q.id = P.nid++; q.name = p.name.slice(0, 34) + ' copy'; q.color = (p.color + 1) % COLORS.length; P.patterns.splice(i + 1, 0, q); S.pat = q.id; done(); } },
    { label: 'Next colour', run: () => { p.color = (p.color + 1) % COLORS.length; done(); } },
    { label: 'Delete', run: () => { P.patterns.splice(i, 1); P.clips = P.clips.filter(c => c.p !== p.id); if (!P.patterns.length) newPattern(P); S.pat = P.patterns[Math.min(i, P.patterns.length - 1)].id; done(); toast(p.name + ' deleted. Undo brings it back.'); } }]);
}
