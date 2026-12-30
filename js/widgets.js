'use strict';
const $ = id => document.getElementById(id);
// Macs use the Command key. Quantize stays on Control there, because Command+Q closes the browser.
const MAC = /Mac|iP(hone|ad|od)/.test(navigator.platform || '');
const keyText = s => MAC && typeof s === 'string' ? s.replace(/Ctrl ?\+ ?(Shift ?\+ ?)?(?! ?Q)/g, (m, sh) => sh ? '⇧⌘' : '⌘') : s;
// h('div', {class, onclick, ...}, children): text always goes in as text, never as markup.
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) {
    const v = props[k];
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'c') e.style.setProperty('--c', v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : k === 'title' ? keyText(v) : v);
  }
  e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return e;
}
const pressed = v => v ? 'true' : 'false';

let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3200); }

/* Rotary knob or fader. o: {label, min, max, get, set, def, fmt, log, int, cls, fader} */
function dial(o) {
  const toP = v => o.log ? Math.log(v / o.min) / Math.log(o.max / o.min) : (v - o.min) / (o.max - o.min);
  const toV = p => { let v = o.log ? o.min * Math.pow(o.max / o.min, p) : o.min + p * (o.max - o.min); if (o.int) v = Math.round(v); return clamp(v, o.min, o.max); };
  const fmt = o.fmt || (v => Math.round(v * 100) + '%');
  const d = h('div', { class: o.fader ? 'fader' : 'dial', role: 'slider', tabindex: 0, 'aria-label': o.label, 'aria-valuemin': o.min, 'aria-valuemax': o.max }, o.fader ? h('i') : '');
  const cap = h('span', {}, o.label);
  const el = o.fader ? d : h('div', { class: 'kn ' + (o.cls || '') }, d, cap);
  let p = 0, timer;
  el.update = () => { const v = o.get(); p = clamp(toP(v), 0, 1); d.style.setProperty('--p', p); d.setAttribute('aria-valuenow', +v.toFixed(3)); d.setAttribute('aria-valuetext', fmt(v)); d.title = o.label + ': ' + fmt(v); };
  const show = on => { clearTimeout(timer); if (o.fader || o.cls === 's') { if (on) toast(o.label + ': ' + fmt(o.get())); } else { cap.textContent = on ? fmt(o.get()) : o.label; if (on) timer = setTimeout(() => show(false), 1400); } };
  const put = np => { p = clamp(np, 0, 1); o.set(toV(p)); const keep = p; Player.sync(); el.update(); p = keep; show(true); };
  let drag = null;
  d.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); d.focus({ preventScroll: true }); d.setPointerCapture(e.pointerId); drag = { y: e.clientY, p }; });
  d.addEventListener('pointermove', e => {
    if (!drag) return;
    const range = o.fader ? Math.max(40, d.clientHeight - 18) : 170;
    drag.p = clamp(drag.p + (drag.y - e.clientY) / range * (e.shiftKey ? 0.2 : 1), 0, 1); drag.y = e.clientY; put(drag.p);
  });
  const end = () => { if (drag) { drag = null; commit(); } };
  d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
  d.addEventListener('dblclick', () => { o.set(o.def); Player.sync(); el.update(); show(true); commit(); });
  d.addEventListener('wheel', e => { e.preventDefault(); put(o.int ? toP(clamp(o.get() - Math.sign(e.deltaY), o.min, o.max)) : p - Math.sign(e.deltaY) * 0.03); clearTimeout(d._w); d._w = setTimeout(commit, 400); }, { passive: false });
  d.addEventListener('keydown', e => {
    const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (e.key === 'Home' || e.key === 'End') put(e.key === 'End' ? 1 : 0);
    else if (s) put(o.int ? toP(clamp(o.get() + s, o.min, o.max)) : p + s * 0.02);
    else return;
    e.preventDefault(); e.stopPropagation(); commit();
  });
  el.update();
  return el;
}

/* Popup menu. items: {label, note, color, run} | '-' | {title} */
function menu(at, items) {
  const pop = $('pop'), back = document.activeElement;
  pop.replaceChildren(...items.filter(Boolean).map(i => i === '-' ? h('hr') : i.title ? h('p', {}, i.title) :
    h('button', { role: 'menuitem', onclick: () => { close(); i.run(); } }, h('span', { class: 'g' }, i.color ? h('i', { c: i.color }) : null, i.label), i.note ? h('small', {}, keyText(i.note)) : null)));
  pop.hidden = false;
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.clientX, bottom: at.clientY, top: at.clientY };
  const w = pop.offsetWidth, hh = pop.offsetHeight;
  pop.style.left = clamp(r.left, 6, Math.max(6, innerWidth - w - 6)) + 'px';
  pop.style.top = (r.bottom + hh + 6 > innerHeight ? Math.max(6, Math.min(r.top - hh - 4, innerHeight - hh - 6)) : r.bottom + 4) + 'px';
  const bs = [...pop.querySelectorAll('button')];
  if (bs[0]) bs[0].focus();
  function close() { pop.hidden = true; removeEventListener('pointerdown', out, true); pop.onkeydown = null; if (back && back.isConnected) back.focus({ preventScroll: true }); }
  function out(e) { if (!pop.contains(e.target)) close(); }
  pop.onkeydown = e => {
    const i = bs.indexOf(document.activeElement);
    if (e.key === 'Escape' || e.key === 'Tab') close(); else if (e.key === 'ArrowDown') bs[(i + 1) % bs.length].focus(); else if (e.key === 'ArrowUp') bs[(i - 1 + bs.length) % bs.length].focus(); else if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault();
    e.stopPropagation();
  };
  addEventListener('pointerdown', out, true);
}

function dialog(title, body, actions) {
  const d = $('dlg');
  d.replaceChildren(h('h2', {}, title), ...body, h('div', { class: 'act' }, actions));
  if (!d.open) d.showModal();
  return d;
}
function askName(title, value) {
  return new Promise(ok => {
    const inp = h('input', { type: 'text', value, maxlength: 60, 'aria-label': title }), d = $('dlg'); let res = null;
    const go = () => { res = inp.value.trim() || null; d.close(); };
    dialog(title, [inp], [h('button', { class: 'btn', onclick: () => d.close() }, 'Cancel'), h('button', { class: 'btn main', onclick: go }, 'Rename')]);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    inp.focus(); inp.select();
    d.addEventListener('close', () => ok(res), { once: true });
  });
}
const pct = v => Math.round(v * 100) + '%', panFmt = v => Math.abs(v) < 0.01 ? 'Centre' : Math.round(Math.abs(v) * 100) + (v < 0 ? ' left' : ' right');
const hz = v => v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : Math.round(v) + ' Hz', sec = v => v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s';
const dB = v => v <= 0.001 ? 'Silent' : (40 * Math.log10(v) + 20 * Math.log10(1.25)).toFixed(1) + ' dB', gainDb = v => (v > 0 ? '+' : '') + v.toFixed(1) + ' dB', semis = v => (v > 0 ? '+' : '') + v + ' st';
