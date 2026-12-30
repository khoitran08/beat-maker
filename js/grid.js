'use strict';
const SNAPS = [['Bar', BAR], ['Beat', BEAT], ['1/2 beat', 48], ['1/3 beat', 32], ['Step', STEP], ['1/6 beat', 16], ['1/2 step', 12], ['1/3 step', 8], ['Off', 1]];
const SCALES = { 'No scale': null, Major: [0, 2, 4, 5, 7, 9, 11], Minor: [0, 2, 3, 5, 7, 8, 10], 'Harmonic minor': [0, 2, 3, 5, 7, 8, 11], Dorian: [0, 2, 3, 5, 7, 9, 10], Phrygian: [0, 1, 3, 5, 7, 8, 10], 'Major pentatonic': [0, 2, 4, 7, 9], 'Minor pentatonic': [0, 3, 5, 7, 10], Blues: [0, 3, 5, 6, 7, 10] };
const CHORDS = { 'Single note': [0], Major: [0, 4, 7], Minor: [0, 3, 7], 'Major 7': [0, 4, 7, 11], 'Minor 7': [0, 3, 7, 10], 'Dominant 7': [0, 4, 7, 10], 'Minor 9': [0, 3, 7, 10, 14], Sus4: [0, 5, 7], Diminished: [0, 3, 6], Octave: [0, 12] };
const C = { bg: '#1a1b18', alt: '#21221e', off: '#151613', line: '#2b2c27', beat: '#3b3c35', bar: '#5b5c52', ink: '#f2ecdc', dim: '#b3ae9c', panel: '#2a2b27', up: '#3a3b35', dark: '#121310' };
const FONT = '13px Barlow, "Segoe UI", sans-serif', FONTB = '600 13px Barlow, "Segoe UI", sans-serif';

/* Shared editing surface: the piano roll edits notes, the playlist edits clips. An item always has t (start) and l (length) in ticks. */
class Grid {
  constructor(root, o) {
    Object.assign(this, { tool: 'draw', snap: STEP, sel: new Set(), dirty: true, px: 1, g: null, HY: 26, foot: 0, fit: true, minPx: 0.03, maxPx: 3 }, o);
    this.root = root; this.cv = h('canvas', { tabindex: 0, 'aria-label': o.label }); this.head = h('div', { class: 'head', hidden: true });
    this.inner = h('div', { class: 'inner' }, this.cv, this.head); root.append(this.inner);
    this.x = this.cv.getContext('2d');
    this.ro = new ResizeObserver(() => this.layout()); this.ro.observe(root);
    root.addEventListener('scroll', () => { this.dirty = true; }, { passive: true });
    root.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, this.loc(e).x); } }, { passive: false });
    const cv = this.cv;
    cv.addEventListener('pointerdown', e => this.down(e)); cv.addEventListener('pointermove', e => this.moveEv(e));
    cv.addEventListener('pointerup', e => this.up(e)); cv.addEventListener('pointercancel', e => this.up(e));
    cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('dblclick', e => this.dbl(e));
  }
  layout() {
    const w = this.root.clientWidth, hh = this.root.clientHeight; if (!w || !hh) return;
    this.w = w; this.h = hh;
    // Until the person zooms, everything is scaled to fill the panel exactly.
    this.fitRows();
    if (this.fit) this.px = (w - this.HX - 1) / this.span();
    this.inner.style.width = this.fit ? '100%' : this.HX + Math.ceil(this.span() * this.px) + 'px'; this.inner.style.height = Math.max(hh, this.HY + this.rows * this.rowH + this.foot) + 'px';
    const r = devicePixelRatio || 1, W = Math.round(w * r), H = Math.round(hh * r);
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.cv.style.width = w + 'px'; this.cv.style.height = hh + 'px'; }
    this.dirty = true;
  }
  fitRows() {}
  rowMin() { return 0; }
  rowMax() { return this.rows - 1; }
  hover() {}
  fitAll() { this.fit = true; this.root.scrollLeft = 0; this.layout(); }
  zoom(f, x = this.w / 2) {
    const t = this.tickAt(x); this.fit = false; this.px = clamp(this.px * f, this.minPx, this.maxPx); this.layout();
    this.root.scrollLeft = t * this.px - (x - this.HX);
  }
  loc(e) { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  tickAt(x) { return (x - this.HX + this.root.scrollLeft) / this.px; }
  rowAt(y) { return Math.floor((y - this.HY + this.root.scrollTop) / this.rowH); }
  X(t) { return t * this.px - this.root.scrollLeft + this.HX; }
  Y(row) { return row * this.rowH - this.root.scrollTop + this.HY; }
  at(x, y) {
    const row = this.rowAt(y), its = this.items(), slop = 3 / this.px; let near = null;
    for (let i = its.length - 1; i >= 0; i--) { const n = its[i]; if (this.rowOf(n) !== row) continue; const t = this.tickAt(x); if (t >= n.t && t < n.t + n.l) return n; if (t >= n.t - slop && t < n.t + Math.max(n.l, 6 / this.px) + slop) near ||= n; }
    return near;
  }
  onEdge(n, x) { const w = n.l * this.px; return x > this.X(n.t + n.l) - Math.min(9, Math.max(3, w * 0.35)); }
  down(e) {
    if (this.g) { if (e.pointerType !== 'mouse') return; this.up(e); }   // the last release was never reported
    const { x, y } = this.loc(e);
    this.cv.focus({ preventScroll: true }); if (e.button !== 2) this.cv.setPointerCapture(e.pointerId);   // Safari can lose the release of a right click
    if (e.button === 1 || (this.tool === 'hand' && e.pointerType === 'mouse')) { e.preventDefault(); this.g = { k: 'pan', x: e.clientX, y: e.clientY, l: this.root.scrollLeft, t: this.root.scrollTop }; return; }
    if (this.tool === 'hand' && y > this.HY && x > this.HX) return;
    if (x < this.HX) { if (y > this.HY && y < this.h - this.foot) this.header(e, x, y); return; }
    if (y < this.HY) { this.g = { k: 'ruler', x0: x, t0: this.tickAt(x) }; return; }
    if (this.foot && y > this.h - this.foot) { this.g = { k: 'vel' }; this.setVel(x, y); return; }
    if (!this.ready()) return;
    const n = this.at(x, y), tool = e.button === 2 ? 'erase' : e.ctrlKey || e.metaKey ? 'select' : this.tool;
    if (tool === 'erase') { this.g = { k: 'erase' }; if (n) this.erase(n); return; }
    if (tool === 'slice') { if (n) this.slice(n, Math.round(this.tickAt(x) / this.snap) * this.snap); return; }
    if (n) {
      if (e.ctrlKey || e.metaKey) { this.sel.has(n) ? this.sel.delete(n) : this.sel.add(n); this.dirty = true; return; }
      if (!this.sel.has(n)) this.sel = new Set([n]);
      const edge = this.onEdge(n, x);
      this.touch(n);
      if (e.shiftKey && !edge) { const cp = [...this.sel].map(q => ({ ...q })); this.items().push(...cp); }
      this.drag(edge ? 'size' : 'move', n, x, y); this.dirty = true; return;
    }
    if (tool === 'select') { this.g = { k: 'box', x0: this.tickAt(x), r0: this.rowAt(y), add: e.shiftKey ? new Set(this.sel) : new Set() }; this.g.x1 = this.g.x0; this.g.r1 = this.g.r0; this.sel = new Set(this.g.add); this.dirty = true; return; }
    const t = Math.floor(this.tickAt(x) / this.snap) * this.snap, row = this.rowAt(y);
    if (t < 0 || t >= this.limit() || row < 0 || row >= this.rows) return;
    const made = this.create(t, row); if (!made.length) return;
    this.sel = new Set(made); this.drag('move', made[0], x, y); this.dirty = true;
  }
  drag(k, n, x, y) { this.g = { k, n, t0: this.tickAt(x), r0: this.rowAt(y), y0: y, s0: this.root.scrollTop, o: [...this.sel].map(q => ({ q, t: q.t, l: q.l, r: this.rowOf(q), o: q.o || 0 })), dr: 0, end: n.t + n.l }; }
  moveEv(e) {
    if (this.g && e.pointerType === 'mouse' && !e.buttons) this.up(e);
    const { x, y } = this.loc(e), g = this.g; this.hover(x, y);
    if (!g) { const n = x > this.HX && y > this.HY && y < this.h - this.foot ? this.at(x, y) : null; this.cv.style.cursor = this.tool === 'hand' ? 'grab' : x < this.HX ? 'pointer' : y > this.h - this.foot && this.foot ? 'ns-resize' : n && this.tool !== 'erase' && this.tool !== 'slice' ? (this.onEdge(n, x) ? 'ew-resize' : 'move') : this.tool === 'select' ? 'crosshair' : 'default'; return; }
    if (g.k === 'pan') { this.root.scrollLeft = g.l - (e.clientX - g.x); this.root.scrollTop = g.t - (e.clientY - g.y); return; }
    if (['move', 'size', 'box'].includes(g.k)) { if (x > this.w - 16) this.root.scrollLeft += 12; else if (x < this.HX + 4) this.root.scrollLeft -= 12; if (y > this.h - this.foot - 8) this.root.scrollTop += 8; else if (y < this.HY + 4) this.root.scrollTop -= 8; }
    const t = this.tickAt(x), row = this.rowAt(y), S1 = this.snap;
    if (g.k === 'erase') { const n = y > this.HY && y < this.h - this.foot && this.at(x, y); if (n) this.erase(n); }
    else if (g.k === 'vel') this.setVel(x, y);
    else if (g.k === 'head') this.headerMove(e, x, y);
    else if (g.k === 'ruler') { if (this.loopDrag && Math.abs(x - g.x0) > 5) this.loopDrag(g.t0, t); }
    else if (g.k === 'box') { g.x1 = t; g.r1 = row; const [a, b] = [Math.min(g.x0, t), Math.max(g.x0, t)], [c, d] = [Math.min(g.r0, row), Math.max(g.r0, row)]; this.sel = new Set(g.add); for (const n of this.items()) { const r = this.rowOf(n); if (r >= c && r <= d && n.t < b && n.t + n.l > a) this.sel.add(n); } }
    else if (g.k === 'move') {
      let dt = Math.round((t - g.t0) / S1) * S1, dr = Math.abs(y - g.y0) < 3 ? 0 : Math.round((y - g.y0 + this.root.scrollTop - g.s0) / this.rowH);
      dt = Math.max(dt, -Math.min(...g.o.map(q => q.t))); dt = Math.min(dt, this.limit() - Math.max(...g.o.map(q => this.clipLen ? q.t + STEP : q.t + q.l)));
      dr = clamp(dr, this.rowMin() - Math.min(...g.o.map(q => q.r)), this.rowMax() - Math.max(...g.o.map(q => q.r)));
      for (const q of g.o) { q.q.t = q.t + dt; this.setRow(q.q, q.r + dr); }
      if (dr !== g.dr) { g.dr = dr; this.touch(g.n); }
    } else if (g.k === 'size') {
      let dl = Math.max(Math.round(t / S1) * S1, g.n.t + 1) - g.end;
      for (const q of g.o) { let l = q.l + dl; if (l < this.minLen()) l = Math.min(q.l, Math.max(this.minLen(), S1)); q.q.l = Math.min(l, this.limit() - q.q.t); }
    }
    this.dirty = true;
  }
  up(e) {
    const g = this.g; this.g = null; if (!g) return;
    if (g.k === 'ruler') { const { x } = this.loc(e); if (Math.abs(x - g.x0) <= 5) this.seek(Math.max(0, Math.round(g.t0 / STEP) * STEP)); }
    if (g.k === 'head') this.headerUp();
    if (g.k === 'size' || g.k === 'move') this.remember(g.n);
    this.dirty = true;
    if (g.k !== 'pan' && g.k !== 'box') { commit(); this.edited(); }
  }
  dbl() {}
  headerMove() {} headerUp() {}
  slice() {}
  erase(n) { const a = this.items(), i = a.indexOf(n); if (i >= 0) a.splice(i, 1); this.sel.delete(n); this.dirty = true; }
  selected() { const s = new Set(this.items()); return [...this.sel].filter(n => s.has(n)); }
  remove() { const s = this.selected(); if (!s.length) return; s.forEach(n => this.erase(n)); commit(); this.edited(); }
  all() { this.sel = new Set(this.items()); this.dirty = true; }
  copy() { const s = this.selected(); if (s.length) { this.clip = s.map(n => ({ ...n })); toast(s.length + (s.length === 1 ? ' item' : ' items') + ' copied'); } return s.length; }
  cut() { if (this.copy()) this.remove(); }
  paste(at) {
    if (!this.clip || !this.ready()) return;
    const a = Math.min(...this.clip.map(n => n.t)), len = Math.max(...this.clip.map(n => n.t + n.l)) - a;
    const add = this.clip.map(n => ({ ...n, t: n.t - a + at })).filter(n => n.t < this.limit() && this.valid(n));
    if (!add.length) { toast(this.clipLen ? 'No room to paste there' : 'The pattern is full. Make it longer in the channel rack.'); return; }
    add.forEach(n => { n.l = Math.min(n.l, this.limit() - n.t); }); this.items().push(...add); this.sel = new Set(add); commit(); this.edited(); this.dirty = true;
    return len;
  }
  pasteAuto() { const s = this.selected(), u = this.pasteUnit; this.paste(s.length ? Math.ceil(Math.max(...s.map(n => n.t + n.l)) / u) * u : Math.floor(Math.max(0, this.playTick()) / u) * u); }
  dup() { const s = this.selected(); if (!s.length) return; const keep = this.clip; this.clip = s.map(n => ({ ...n })); const a = Math.min(...s.map(n => n.t)), u = this.pasteUnit; this.paste(a + Math.max(u, Math.ceil((Math.max(...s.map(n => n.t + n.l)) - a) / u) * u)); this.clip = keep; }
  nudge(dt, dr) {
    const s = this.selected(); if (!s.length) return false;
    dt = clamp(dt, -Math.min(...s.map(n => n.t)), this.limit() - Math.max(...s.map(n => n.t + n.l)));
    if (s.some(n => { const r = this.rowOf(n) + dr; return r < this.rowMin() || r > this.rowMax(); })) dr = 0;
    s.forEach(n => { n.t += dt; this.setRow(n, this.rowOf(n) + dr); }); if (dr) this.touch(s[0]);
    commit(); this.edited(); this.dirty = true; return true;
  }
  playhead(tick, follow) {
    const on = tick >= 0, x = this.HX + tick * this.px, sl = this.root.scrollLeft;
    if (on && follow && !this.g && (x > sl + this.w - 8 || x < sl + this.HX)) this.root.scrollLeft = Math.max(0, x - this.HX - 30);
    const vis = on && x >= this.root.scrollLeft + this.HX - 1; if (this.head.hidden === vis) this.head.hidden = !vis;
    if (vis) this.head.style.transform = `translateX(${x}px)`;
  }
  text(s, x, y, w, font = FONT) { const c = this.x; c.font = font; if (w !== undefined && c.measureText(s).width > w) { while (s.length > 1 && c.measureText(s + '…').width > w) s = s.slice(0, -1); s += '…'; if (w < 14) return; } c.fillText(s, x, y); }
  lines(top, bot) {
    const c = this.x, a = Math.max(0, this.tickAt(this.HX)), b = Math.min(this.limit(), this.tickAt(this.w)); let st = Math.max(this.snap === 1 ? STEP : this.snap, 6); while (st * this.px < 9) st = st >= BAR ? st * 2 : st < STEP ? STEP : st < BEAT ? BEAT : BAR;
    const set = new Set([st, BEAT * this.px > 7 ? BEAT : BAR, BAR]);
    for (const u of [...set].sort((p, q) => p - q)) { c.fillStyle = u >= BAR ? C.bar : u >= BEAT ? C.beat : C.line; for (let t = Math.ceil(a / u) * u; t <= b; t += u) c.fillRect(Math.round(this.X(t)), top, 1, bot - top); }
  }
  ruler() {
    const c = this.x; c.fillStyle = C.panel; c.fillRect(0, 0, this.w, this.HY);
    let u = 1; while (u * BAR * this.px < 34) u *= 2;
    c.fillStyle = C.dim; c.textBaseline = 'middle'; c.textAlign = 'left';
    for (let b = Math.max(0, Math.floor(this.tickAt(this.HX) / BAR / u) * u); b * BAR < Math.min(this.limit(), this.tickAt(this.w)); b += u) { const X = this.X(b * BAR); if (X < this.HX - 3) continue; c.fillRect(Math.round(X), this.HY - 9, 1, 9); this.text(String(b + 1), X + 5, this.HY / 2 + 1, undefined, FONTB); }
  }
  boxDraw() { const g = this.g; if (!g || g.k !== 'box') return; const c = this.x, x0 = this.X(Math.min(g.x0, g.x1)), x1 = this.X(Math.max(g.x0, g.x1)), y0 = this.Y(Math.min(g.r0, g.r1)), y1 = this.Y(Math.max(g.r0, g.r1) + 1); c.fillStyle = C.acc + '22'; c.strokeStyle = C.acc; c.lineWidth = 1; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeRect(x0 + .5, y0 + .5, x1 - x0, y1 - y0); }
  render() {
    if (!this.dirty || !this.w || !this.root.offsetParent) return; this.dirty = false;
    const r = devicePixelRatio || 1, c = this.x; c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, this.w, this.h); this.draw(c);
  }
}

class PianoRoll extends Grid {
  constructor(root) { super(root, { label: 'Piano roll notes', HX: 58, rows: KEY_HI - KEY_LO + 1, rowH: 7, hi: KEY_HI, hot: null, vel: true, foot: 60, px: 1.35, pasteUnit: BEAT, lastL: 48, chord: 'Single note', scale: null, ghosts: true, maxPx: 8, minPx: 0.12 }); this.key = 9; this.live = new Set();
    this.cv.addEventListener('pointerleave', () => { if (this.hot !== null) { this.hot = null; this.dirty = true; } });
  }
  ready() { if (curCh()) return true; toast('Add a channel first'); return false; }
  span() { return patLen(curPat()) + (this.fit ? 0 : 40); }
  limit() { return patLen(curPat()); }
  items() { const c = curCh(); return c ? notesOf(curPat(), c.id) : []; }
  rowOf(n) { return this.hi - n.k; }
  setRow(n, r) { n.k = this.hi - r; }
  minLen() { return 3; }
  valid(n) { return n.k >= KEY_LO && n.k <= KEY_HI; }
  touch(n) { this.lastL = n.l; Player.preview(curCh(), n.k, n.v, 0.25); }
  remember(n) { this.lastL = n.l; }
  create(t, row) {
    const k = this.hi - row, out = CHORDS[this.chord].map(i => ({ t, l: Math.max(this.minLen(), Math.min(this.lastL, this.limit() - t)), k: k + i, v: 0.8 })).filter(n => this.valid(n));
    this.items().push(...out); out.forEach(n => Player.preview(curCh(), n.k, 0.8, 0.25)); return out;
  }
  edited() { Rack.soon(); playlist.dirty = true; }
  seek(t) { setMode('pattern'); Player.seek(Math.min(t, this.limit() - STEP)); }
  playTick() { return patPos(); }
  setVel(x, y) {
    const t = this.tickAt(x), v = clamp((this.h - 6 - y) / (this.foot - 14), 0.05, 1), sel = this.selected(), pool = sel.length > 1 ? sel : this.items(); let best = Infinity;
    for (const n of pool) best = Math.min(best, Math.abs(n.t - t));
    if (best * this.px > 14) return;
    for (const n of pool) if (Math.abs(Math.abs(n.t - t) - best) < 0.5) n.v = +v.toFixed(2);
  }
  header(e, x, y) { this.g = { k: 'head' }; this.headerMove(e, x, y); }
  headerMove(e, x, y) { const k = this.hi - this.rowAt(y); if (k === this.hk || k < KEY_LO || k > KEY_HI || !curCh()) return; this.hk = k; this.live = new Set([k]); Player.noteOn('mouse', curCh(), k); }
  headerUp() { finishNote(Player.noteOff('mouse')); this.hk = null; this.live.clear(); }
  quantize() { const s = this.selected(), u = this.snap === 1 ? STEP : this.snap, ns = s.length ? s : this.items(); if (!ns.length) return; for (const n of ns) { n.t = Math.min(Math.round(n.t / u) * u, this.limit() - u); n.l = clamp(Math.round(n.l / u) * u || u, 1, this.limit() - n.t); } commit(); this.edited(); this.dirty = true; toast((s.length ? 'Selected notes' : 'All notes') + ' moved to the grid'); }
  /* The whole 88-key piano is always on show: the keys share whatever height is left above the velocity lane. */
  fitRows() { this.foot = this.vel ? clamp(Math.round(this.h * 0.09), 30, 60) : 0; this.rowH = Math.max(1, (this.h - this.HY - this.foot - 1) / this.rows); }
  hover(x, y) { const r = this.rowAt(y), k = y > this.HY && y < this.h - this.foot && r >= 0 && r < this.rows ? this.hi - r : null; if (k !== this.hot) { this.hot = k; this.dirty = true; } }
  // Top edge and height of a key's row, on whole screen pixels so thin rows stay sharp.
  band(r) { const d = devicePixelRatio || 1, a = Math.round(this.Y(r) * d) / d; return [a, Math.round(this.Y(r + 1) * d) / d - a]; }
  centre() { this.layout(); }
  draw(c) {
    const pat = curPat(), ch = curCh(), bot = this.h - this.foot, end = Math.min(this.w, this.X(this.limit())), sc = this.scale && SCALES[this.scale], ci = ch ? P.channels.indexOf(ch) : 0, col = COLORS[ci % COLORS.length];
    c.fillStyle = C.dark; c.fillRect(0, 0, this.w, this.h);
    const gap = this.rowH >= 5 ? 1 : 0, black = pc => [1, 3, 6, 8, 10].includes(pc);
    for (let r = 0; r < this.rows; r++) { const k = this.hi - r, pc = k % 12, [y, H] = this.band(r); c.fillStyle = k === this.hot ? '#3a3b30' : sc ? (sc.includes((pc - this.key + 12) % 12) ? '#2a2a22' : C.off) : black(pc) ? C.bg : '#25261f'; c.fillRect(this.HX, y, end - this.HX, H - gap); if (pc === 0) { c.fillStyle = C.beat; c.fillRect(this.HX, y + H - 1, end - this.HX, 1); } }
    this.lines(this.HY, bot);
    c.save(); c.beginPath(); c.rect(this.HX, this.HY, this.w - this.HX, bot - this.HY); c.clip();
    const box = (n, pad) => { const x = this.X(n.t), w = Math.max(3, n.l * this.px - 1); if (x > this.w || x + w < this.HX) return null; const [y, H] = this.band(this.hi - n.k); return [x + 1, y + pad, w, Math.max(1, H - gap - pad * 2)]; };
    if (this.ghosts) { c.fillStyle = '#f2ecdc24'; for (const o of P.channels) if (o !== ch && o.kind !== 'drum') for (const n of pat.notes[o.id] || []) { const b = box(n, Math.min(3, this.rowH / 5)); if (b) c.fillRect(...b); } }
    const ns = ch ? pat.notes[ch.id] || [] : [];
    for (const n of ns) { const b = box(n, 0); if (!b) continue; const on = this.sel.has(n); c.globalAlpha = 0.45 + 0.55 * n.v; c.fillStyle = on ? C.ink : col; c.fillRect(...b); c.globalAlpha = 1; c.fillStyle = '#0006'; c.fillRect(b[0] + b[2] - 2, b[1], 2, b[3]); if (b[2] > 26 && this.rowH > 12) { c.fillStyle = '#17170f'; c.textBaseline = 'middle'; c.textAlign = 'left'; this.text(keyName(n.k), b[0] + 4, b[1] + b[3] / 2 + 1, undefined, FONTB); } }
    this.boxDraw(); c.restore();
    if (this.foot) {
      // velocity lane
      c.fillStyle = C.panel; c.fillRect(0, bot, this.w, this.foot); c.fillStyle = C.dark; c.fillRect(this.HX, bot + 2, Math.max(0, end - this.HX), this.foot - 2);
      c.save(); c.beginPath(); c.rect(this.HX, bot, this.w, this.foot); c.clip();
      for (const n of ns) { const x = this.X(n.t), H = (this.foot - 14) * n.v; c.fillStyle = this.sel.has(n) ? C.ink : col; c.fillRect(x + 1, this.h - 6 - H, 3, H); c.fillRect(x + 1, this.h - 6 - H, Math.max(7, Math.min(16, n.l * this.px - 2)), 3); }
      c.restore(); c.fillStyle = C.dim; c.textAlign = 'left'; c.textBaseline = 'middle'; this.text('Velocity', 5, bot + this.foot / 2);
    }
    // keys, drawn like a real keyboard: white keys meet behind the black ones
    const kw = this.HX - 1, bw = Math.round(this.HX * 0.6), fs = clamp(Math.round(this.rowH * 1.5), 9, 13);
    c.fillStyle = '#efe5cc'; c.fillRect(0, this.HY, kw, this.band(this.rows - 1)[0] + this.band(this.rows - 1)[1] - this.HY);
    for (let r = 0; r < this.rows; r++) {
      const k = this.hi - r, pc = k % 12, [y, H] = this.band(r), lit = this.live.has(k) ? C.acc : k === this.hot ? '#f0c43c' : null;
      if (black(pc)) { c.fillStyle = '#8f8770'; c.fillRect(bw, y + H / 2, kw - bw, 0.75); c.fillStyle = lit || '#1d1e1a'; c.fillRect(0, y, bw, H); }
      else { if (lit) { c.fillStyle = lit; c.fillRect(0, y, kw, H); } if (pc === 0 || pc === 5) { c.fillStyle = '#8f8770'; c.fillRect(0, y + H - 0.75, kw, 0.75); } }
    }
    c.fillStyle = '#1d1e1b'; c.textAlign = 'right'; c.textBaseline = 'middle';
    for (let k = Math.ceil(KEY_LO / 12) * 12; k <= KEY_HI; k += 12) { const [y, H] = this.band(this.hi - k); this.text(keyName(k), kw - 3, Math.max(this.HY + fs / 2, y + H / 2), undefined, '600 ' + fs + 'px Barlow, "Segoe UI", sans-serif'); }
    this.ruler(); c.fillStyle = C.panel; c.fillRect(0, 0, this.HX, this.HY);
    if (this.hot !== null) { c.fillStyle = C.ink; c.textAlign = 'center'; this.text(keyName(this.hot), this.HX / 2, this.HY / 2 + 1, undefined, FONTB); }
    if (ch && !ns.length) { c.fillStyle = C.dim; c.textAlign = 'center'; this.text('Click to draw notes for ' + ch.name + '. Right-click deletes.', (this.HX + Math.max(end, 300)) / 2, this.HY + 24); }
  }
}

class Playlist extends Grid {
  constructor(root) { super(root, { label: 'Playlist clips', HX: 122, rows: TRACKS, rowH: 46, px: 0.12, snap: BAR, pasteUnit: BAR, clipLen: true, minPx: 0.015, maxPx: 1.2 }); this.lastFor = {}; }
  ready() { return true; }
  span() { const e = songEnd(P); return Math.min(MAXBARS * BAR, this.fit ? Math.max(e + 4 * BAR, 16 * BAR) : Math.max(e + 16 * BAR, 40 * BAR)); }
  fitRows() { this.rowH = clamp(Math.floor((this.h - this.HY) / TRACKS), 14, 46); }
  limit() { return MAXBARS * BAR; }
  items() { return P.clips; }
  rowOf(n) { return n.tr; }
  setRow(n, r) { n.tr = r; }
  minLen() { return STEP; }
  valid() { return true; }
  touch(n) { if (S.pat !== n.p) selectPattern(n.p); }
  remember(n) { this.lastFor[n.p] = n.l; }
  create(t, tr) { const p = curPat(), n = { p: p.id, tr, t, l: Math.min(this.lastFor[p.id] || patLen(p), this.limit() - t), o: 0 }; P.clips.push(n); return [n]; }
  slice(n, t) { if (t <= n.t || t >= n.t + n.l) return; const p = getPat(n.p); P.clips.push({ ...n, t, l: n.t + n.l - t, o: (n.o + t - n.t) % patLen(p) }); n.l = t - n.t; this.dirty = true; commit(); this.edited(); }
  edited() { this.layout(); }
  seek(t) { setMode('song'); Player.seek(t); }
  playTick() { return S.mode === 'song' ? Player.pos() : 0; }
  loopDrag(a, b) { const u = Math.max(BEAT, this.snap); let x = Math.floor(Math.min(a, b) / u) * u, y = Math.ceil(Math.max(a, b) / u) * u; x = Math.max(0, x); P.loop = [x, Math.min(this.limit(), Math.max(y, x + u))]; Views.loopBtn(); }
  header(e, x, y) { const tr = this.rowAt(y); if (tr < 0 || tr >= this.rows) return; if (e.button === 2 || x > 28) { const t = P.tracks[tr]; if (e.button === 2 || e.detail > 1) askName('Rename track', t.name).then(v => { if (v) { t.name = v; commit(); this.dirty = true; } }); return; } P.tracks[tr].mute ^= 1; commit(); if (Player.playing) Player.g.silence(); this.dirty = true; }
  dbl(e) { const { x, y } = this.loc(e); if (x < this.HX && x > 28 && y > this.HY && !$('dlg').open) this.header({ button: 2 }, x, y); }
  draw(c) {
    c.fillStyle = C.dark; c.fillRect(0, 0, this.w, this.h);
    for (let r = 0; r < this.rows; r++) { const y = this.Y(r); c.fillStyle = r % 2 ? C.bg : C.alt; c.fillRect(this.HX, y, this.w, this.rowH - 1); }
    this.lines(this.HY, Math.min(this.h, this.Y(this.rows)));
    c.save(); c.beginPath(); c.rect(this.HX, this.HY, this.w, this.h); c.clip();
    const pats = new Map(P.patterns.map(p => [p.id, p])), rng = new Map();
    for (const n of P.clips) {
      const x = this.X(n.t), w = n.l * this.px - 1, y = this.Y(n.tr); if (x > this.w || x + w < this.HX || y > this.h || y + this.rowH < this.HY) continue;
      const p = pats.get(n.p), H = this.rowH - 2, slim = this.rowH < 34, top = slim ? 0 : 17, on = this.sel.has(n), mute = P.tracks[n.tr].mute, col = COLORS[p.color];
      c.globalAlpha = mute ? 0.35 : 1; c.fillStyle = col + '55'; c.fillRect(x + 1, y, w, H); c.fillStyle = on ? C.ink : col; if (!slim) c.fillRect(x + 1, y, w, 17); else c.fillRect(x + 1, y, 3, H);
      c.save(); c.beginPath(); c.rect(x + 1, y, w, H); c.clip(); c.textBaseline = 'middle'; c.textAlign = 'left'; const label = () => { const lx = Math.max(x, this.HX); if (slim) { c.font = FONTB; const tw = Math.min(w, c.measureText(p.name).width + 12); c.fillStyle = on ? C.ink : col; c.fillRect(lx + 1, y, tw, H); } c.fillStyle = '#17170f'; this.text(p.name, lx + 6, slim ? y + H / 2 + 1 : y + 9, w - 10, FONTB); }; if (!slim) label();
      if (!rng.has(p.id)) { const all = P.channels.flatMap((q, i) => (p.notes[q.id] || []).map(m => ({ t: m.t, l: m.l, k: q.kind === 'synth' || q.kind === 'grand' ? m.k : 200 + i }))), ks = [...new Set(all.map(m => m.k))].sort((a, b) => b - a), m = new Map(ks.map((k, i) => [k, i])); rng.set(p.id, all.map(q => ({ ...q, r: m.get(q.k) / Math.max(4, ks.length) }))); }
      c.fillStyle = on ? C.ink : col; const pl = patLen(p), h0 = H - top - 5, ps = rng.get(p.id);
      for (let s = -n.o; s < n.l; s += pl) { if (this.X(n.t + s + pl) < this.HX || this.X(n.t + s) > this.w) continue; if (s > 0) c.fillRect(this.X(n.t + s), y + top, 1, H - top); for (const q of ps) c.fillRect(this.X(n.t + s + q.t) + 1, y + top + 3 + q.r * h0, Math.max(1.5, q.l * this.px - 1), Math.max(2, h0 / 8)); }
      if (slim) label();
      c.restore(); if (on) { c.strokeStyle = C.ink; c.lineWidth = 2; c.strokeRect(x + 2, y + 1, w - 2, H - 2); } c.globalAlpha = 1;
    }
    this.boxDraw(); c.restore(); this.ruler();
    if (P.loop) { const a = Math.max(this.HX, this.X(P.loop[0])), b = this.X(P.loop[1]); if (b > a) { c.fillStyle = '#f0c43c'; c.fillRect(a, 0, b - a, 5); c.fillStyle = '#f0c43c14'; c.fillRect(a, this.HY, b - a, this.h); } }
    c.fillStyle = C.panel; c.fillRect(0, 0, this.HX, this.HY); c.save(); c.beginPath(); c.rect(0, this.HY, this.HX, this.h); c.clip();
    P.tracks.forEach((t, r) => { const y = this.Y(r); c.fillStyle = C.panel; c.fillRect(0, y, this.HX - 2, this.rowH - 1); c.fillStyle = t.mute ? '#50514a' : '#7bd14a'; c.beginPath(); c.arc(15, y + this.rowH / 2, 6, 0, 7); c.fill(); c.fillStyle = t.mute ? C.dim : C.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; this.text(t.name, 28, y + this.rowH / 2 + 1, this.HX - 36, FONTB); });
    c.restore();
    if (!P.clips.length) { c.fillStyle = C.dim; c.textAlign = 'center'; this.text('Pick a pattern above, then click here to place it.', (this.HX + this.w) / 2, this.HY + 26); }
  }
}
