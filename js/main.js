'use strict';
let piano, playlist, saveTimer, storageOk = true;

function refresh() {
  if (!getPat(S.pat)) S.pat = P.patterns[0].id;
  if (!getCh(S.ch)) S.ch = P.channels.length ? P.channels[0].id : 0;
  Banks.ensure(P);
  paintApp(); Player.sync(); Bar.render(); Rack.render(); Inspector.render(); Mixer.render(); Views.toolbars();
  piano.layout(); playlist.layout();
}
function commit() { Player.sync(); if (History.commit()) autosave(); $('undo').disabled = !History.past.length; $('redo').disabled = !History.future.length; }
function autosave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); }
function saveNow() { clearTimeout(saveTimer); return Store.set('project', JSON.stringify(P)).then(ok => { if (!ok && storageOk) { storageOk = false; toast('This browser blocks storage. Use File, Save project to keep your work.'); } }); }

function selectChannel(id) { S.ch = id; paintApp(); piano.sel.clear(); piano.dirty = true; Rack.mark(); Inspector.render(); if ($('pr-ch')) $('pr-ch').value = id; }
function selectPattern(id) { S.pat = id; piano.sel.clear(); if (Player.playing && S.mode === 'pattern') Player.g.silence(); if (S.mode === 'pattern') Player.start = 0; Rack.page = 0; Bar.render(); Rack.render(); Views.plTools(); piano.centre(); playlist.dirty = true; }
function setMode(m) {
  if (S.mode === m) return;
  S.mode = m; Player.start = 0;
  if (Player.playing) { Player.recording = false; Player.stop(); Player.play(); }
  Bar.render();
}
function togglePlay() {
  if (Player.playing) stopAll(); else { if (S.mode === 'song' && !P.clips.length) toast('The playlist is empty. Switch to Pattern, or place clips first.'); Player.play(); }
  Bar.render();
}
function stopAll() { for (const k of [...Player.held.keys()]) finishNote(Player.noteOff(k)); Player.stop(); piano.live.clear(); piano.dirty = true; Bar.render(); }
function toggleRecord() {
  if (Player.recording) { Player.recording = false; Bar.render(); return; }
  if (!curCh()) { toast('Add a channel first'); return; }
  if (S.mode === 'song') { S.mode = 'pattern'; Player.start = 0; if (Player.playing) Player.stop(); }
  Player.recording = true;
  if (!Player.playing) { Player.play(true); toast('One bar count-in, then play the letter keys'); }
  Bar.render();
}
function finishNote(r) {
  if (!r) return;
  const pat = getPat(r.pat); if (!pat || !getCh(r.ch)) return;
  const u = piano.snap === 1 ? 1 : Math.min(piano.snap, BEAT), L = patLen(pat), t = Math.round(Math.max(0, r.t) / u) * u % L, l = Math.min(L - t, Math.max(u === 1 ? 6 : u, Math.round(r.l / u) * u)), a = notesOf(pat, r.ch);
  pat.notes[r.ch] = a.filter(n => !(n.t === t && n.k === r.k)); pat.notes[r.ch].push({ t, l, k: r.k, v: r.v || 0.8 });
  commit(); Rack.render(); piano.dirty = playlist.dirty = true;
}
function travel(which) { if (!History[which]()) return; piano.sel.clear(); playlist.sel.clear(); piano.g = playlist.g = null; autosave(); Buffers.loadAll(P).then(() => Inspector.render()); refresh(); }

/* Files */
let lastBeat = null;   // the project that was open before this one, kept across reloads
async function openProject(p, msg) {
  stopAll(); Shelf.open = null; lastBeat = JSON.stringify(P); Store.set('previous', lastBeat); P = p; S.pat = P.patterns[0].id; S.ch = P.channels.length ? P.channels[0].id : 0; S.strip = 1; S.mode = P.clips.length ? 'song' : 'pattern'; Player.start = 0; Library.swap = 0; Library.render();
  piano.sel.clear(); playlist.sel.clear(); playlist.lastFor = {};
  await Buffers.loadAll(P); commit(); refresh(); piano.centre(); if (msg) toast(msg);
  if (P.channels.some(c => c.kind === 'sample' && Buffers.missing.has(c.src))) toast('Some samples in this project are missing');
}
async function readProjectFile(f) {
  try {
    const o = JSON.parse(await f.text()), p = sanitize(o);
    if (o.samples && typeof o.samples === 'object') for (const c of p.channels) if (c.kind === 'sample' && typeof o.samples[c.src] === 'string' && !Buffers.raw.has(c.src)) try { const b = unb64(o.samples[c.src]); Buffers.raw.set(c.src, await Buffers.decode(b)); Buffers.missing.delete(c.src); await Store.set('sample:' + c.src, b); } catch { /* reported as missing by openProject */ }
    await openProject(p, p.name + ' opened. Undo returns to the last project.');
  } catch (e) { toast(e instanceof SyntaxError ? 'That file is not a Beat Maker project.' : e.message); }
}
const openFile = f => /\.midi?$/i.test(f.name) ? Midi.open(f) : readProjectFile(f);
async function saveProject() {
  try {
    const samples = {}; for (const c of P.channels) if (c.kind === 'sample' && !samples[c.src]) { const b = await Store.get('sample:' + c.src); if (b) samples[c.src] = b64(b); }
    if (await Files.save(fileName(P.name) + '.json', JSON.stringify({ ...P, samples }))) toast('Project saved');
  } catch (e) { toast(e.message); }
}
let exporting = false;
function exportDialog() {
  if (exporting) return;
  const hasSong = songEnd(P) > 0, zipped = Files.hosted(), radio = (name, v, label, on, off) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: on, disabled: off }), label), err = h('p', { style: 'color:var(--yellow)' });
  const d = dialog('Export audio', [h('fieldset', {}, h('legend', {}, 'What'), radio('what', 'song', hasSong ? 'The whole song' : 'The whole song (the playlist is empty)', hasSong, !hasSong), radio('what', 'pattern', 'Only ' + curPat().name, !hasSong)),
    h('fieldset', {}, h('legend', {}, 'Format'), radio('fmt', 'mp3', 'MP3, small and easy to share', true), radio('fmt', 'wav', 'WAV, full quality' + (zipped ? ' (inside a zip)' : '')), radio('fmt', 'stems', 'Stems, one WAV per channel (zip)')), err],
  [btn('Cancel', () => d.close()), btn('Export', async () => {
    const val = n => d.querySelector(`input[name=${n}]:checked`).value, what = val('what') === 'song' ? 'song' : 'pattern', fmt = val('fmt'), base = fileName(what === 'song' ? P.name : P.name + ' ' + curPat().name), pat = S.pat;
    const bar = h('progress', { max: 1, value: 0 }), note = h('p', {}, 'Rendering'); stopAll(); exporting = true;
    dialog('Exporting', [bar, note], [btn('Hide', () => d.close())]);
    let msg;
    try {
      let file, name;
      if (fmt === 'stems') {
        const snap = JSON.parse(JSON.stringify(P)), end = what === 'song' ? songEnd(P) : patLen(curPat()), used = new Set(notesBetween(snap, what, pat, 0, end).map(x => x.c.id)), cs = snap.channels.filter(c => used.has(c.id) && !c.mute), out = [];
        if (!cs.length) throw new Error('There are no notes to export yet.');
        for (let i = 0; i < cs.length; i++) { note.textContent = 'Rendering ' + cs[i].name; out.push({ name: `${String(i + 1).padStart(2, '0')} ${fileName(cs[i].name)}.wav`, data: wavBytes(await renderAudio(snap, what, pat, cs[i].id, v => { bar.value = (i + v) / cs.length; })) }); }
        file = zip(out); name = base + ' stems.zip';
      } else {
        const buf = await renderAudio(P, what, pat, null, v => { bar.value = v * (fmt === 'mp3' ? 0.5 : 1); });
        if (fmt === 'mp3') { note.textContent = 'Encoding MP3'; file = await mp3Blob(buf, v => { bar.value = 0.5 + v / 2; }); name = base + '.mp3'; }
        else if (zipped) { file = zip([{ name: base + '.wav', data: wavBytes(buf) }]); name = base + '.zip'; } else { file = new Blob([wavBytes(buf)], { type: 'audio/wav' }); name = base + '.wav'; }
      }
      const save = async () => { try { if (await Files.save(name, file)) { d.close(); toast(name + ' saved'); } else { note.textContent = 'Not saved. Press Save file to try again.'; } } catch (e) { note.textContent = e.message; } };
      bar.value = 1; note.textContent = `${name} is ready, ${(file.size / 1e6).toFixed(1)} MB.`; dialog('Export ready', [note], [btn('Close', () => d.close()), btn('Save file', save, { class: 'btn main', id: 'savefile' })]); $('savefile').focus();
    } catch (e) { msg = e.message || 'The export failed.'; dialog('Export stopped', [h('p', {}, msg)], [btn('Close', () => d.close())]); }
    exporting = false;
  }, { class: 'btn main', id: 'doexport' })]);
}
const KEYS = [['Space', 'Play or stop'], ['Z to M, Q to P', 'Play the selected channel like a piano'], ['Ctrl + R', 'Record into the pattern'], ['Ctrl + Z', 'Undo'], ['Ctrl + Shift + Z', 'Redo'], ['Ctrl + C, X, V', 'Copy, cut, paste notes or clips'], ['Ctrl + B', 'Repeat the selection after itself'], ['Ctrl + A', 'Select all'], ['Ctrl + Q', 'Quantize notes'], ['Ctrl + S', 'Save the project file'], ['Delete', 'Delete the selection'], ['Arrow keys', 'Move the selection. Shift jumps an octave.'], ['Right-click', 'Delete a step, note or clip'], ['Ctrl + drag', 'Select with a box'], ['Shift + drag', 'Copy while moving'], ['Ctrl + wheel', 'Zoom'], ['Double-click a knob', 'Reset it']];
function fileMenu() {
  const starts = () => menu($('menu'), [{ title: 'Start from' }, ...TEMPLATES.map(t => ({ label: t.name, note: t.about, run: () => openProject(t.make(), t.name + ' opened. Undo returns to the last project.') }))]);
  menu($('menu'), [{ label: 'New beat', note: 'Starters', run: starts }, { label: 'Surprise me', note: 'Writes a beat', run: () => Surprise.menu() }, { label: 'My beats', note: 'Kept here', run: () => Shelf.show() },
    lastBeat && { label: 'Back to ' + JSON.parse(lastBeat).name, note: 'Last open', run: () => openProject(sanitize(JSON.parse(lastBeat)), 'Your last project is open again') },
    { label: 'Open file', note: 'Project or MIDI', run: () => $('f-project').click() }, { label: 'Save project file', note: 'Ctrl+S', run: saveProject }, { label: 'Load sample', run: () => $('f-sample').click() }, '-',
    !Files.hosted() && { label: 'Share link', run: () => Share.show() }, { label: 'Export audio', note: 'MP3, WAV', run: exportDialog }, { label: 'Export MIDI', run: () => Midi.save() }, '-', { label: 'Connect MIDI keyboard', run: () => Midi.connect() },
    { label: 'Shortcuts', run: () => { const d = dialog('Shortcuts', [h('dl', { class: 'keys' }, KEYS.flatMap(([a, b]) => [h('dt', {}, keyText(a)), h('dd', {}, b)])), h('p', {}, 'Grand piano: Salamander Grand Piano by Alexander Holm, licensed CC BY 3.0, trimmed and compressed. Guitars: tonejs-instruments by Nicholaus P. Brosowsky, licensed CC BY 3.0, trimmed and compressed.')], [btn('Close', () => d.close(), { class: 'btn main' })]); } }]);
}

/* Keyboard */
const PIANO_KEYS = {}; ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'Comma', 'KeyL', 'Period', 'Semicolon', 'Slash'].forEach((k, i) => { PIANO_KEYS[k] = 48 + i; });
['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP'].forEach((k, i) => { PIANO_KEYS[k] = 60 + i; });
const typing = e => { const t = e.target; return t instanceof HTMLElement && (t.matches('input:not([type=checkbox]):not([type=radio]),select,textarea') || t.isContentEditable); };
const activeGrid = () => { const g = Views.top === 'piano' ? piano : playlist; return g.root.offsetParent ? g : null; };
function onKey(e) {
  if ($('dlg').open || !$('pop').hidden) return;
  if (typing(e)) { if (e.key === 'Escape' || (e.key === 'Enter' && e.target.id !== 'find')) e.target.blur(); return; }
  const mod = e.ctrlKey || e.metaKey, g = activeGrid(), k = e.key.toLowerCase();
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) togglePlay(); return; }
  if (mod) {
    const act = k === 'z' ? () => travel(e.shiftKey ? 'redo' : 'undo') : k === 'y' ? () => travel('redo') : k === 's' ? saveProject : k === 'r' && !e.shiftKey ? toggleRecord : g && { c: () => g.copy(), x: () => g.cut(), v: () => g.pasteAuto(), b: () => g.dup(), a: () => g.all(), q: () => g === piano && g.quantize() }[k];
    if (act) { e.preventDefault(); act(); } return;
  }
  if (e.altKey) return;
  if ((e.key === 'Delete' || e.key === 'Backspace') && g) { e.preventDefault(); g.remove(); return; }
  if (e.key === 'Escape') { if (g) { g.sel.clear(); g.dirty = true; } return; }
  if (e.key.startsWith('Arrow') && g && document.activeElement === g.cv) {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], s = g.snap === 1 ? 6 : g.snap;
    if (g.nudge(d[0] * s, d[1] * (e.shiftKey && g === piano ? 12 : 1))) e.preventDefault(); return;
  }
  const n = PIANO_KEYS[e.code], c = curCh();
  if (n !== undefined && c) { e.preventDefault(); if (e.repeat) return; Player.noteOn(e.code, c, n); piano.live.add(n); piano.dirty = true; const el = $('rack').querySelector(`.nm[data-id="${c.id}"]`); if (el) { el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 90); } }
}

function frame() {
  requestAnimationFrame(frame);
  const t = Player.pos(), q = Math.max(0, t), s = t < 0 ? 'Count in' : `${Math.floor(q / BAR) + 1}:${Math.floor(q % BAR / BEAT) + 1}:${Math.floor(q % BEAT / STEP) + 1}`;
  if ($('pos').textContent !== s) $('pos').textContent = s;
  piano.playhead(patPos(), Player.playing); playlist.playhead(S.mode === 'song' ? t : -1, Player.playing);
  Rack.lamp(); Mixer.meter(); piano.render(); playlist.render(); scope();
}
const scopeBuf = new Float32Array(1024); let scopeIdle = false;
function scope() {
  const cv = $('scope'), w = cv.clientWidth, H = cv.clientHeight; if (!w || (scopeIdle && !Player.g)) return;
  const r = devicePixelRatio || 1; if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(H * r); }
  const x = cv.getContext('2d'); if (Player.g) Player.g.strips[0].an.getFloatTimeDomainData(scopeBuf); scopeIdle = true;
  x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, H); x.strokeStyle = C.acc || '#f08f2e'; x.lineWidth = 1.5; x.beginPath();
  for (let i = 0; i < w; i++) x.lineTo(i, H / 2 - clamp(scopeBuf[Math.floor(i / w * 1024)], -1, 1) * H * .47); x.stroke();
}

async function start(kept) {
  let first = false;
  try { const s = kept && kept.p || await Store.get('project'); P = s ? sanitize(JSON.parse(s)) : null; } catch { P = null; }
  if (!P) { P = TEMPLATES[0].make(); first = true; }
  S.pat = P.patterns[0].id; S.ch = P.channels.length ? P.channels[0].id : 0; S.mode = P.clips.length ? 'song' : 'pattern';
  piano = new PianoRoll($('pr')); playlist = new Playlist($('pl')); Bar.init(); History.reset(); Rack.bind(); Library.render(); Rack.ro = new ResizeObserver(() => Rack.fit());
  Views.apply(); refresh(); Views.apply(); Rack.ro.observe($('rack'));
  $('navopen').onclick = () => Views.foldNav(false); $('menu').onclick = fileMenu; $('undo').onclick = () => travel('undo'); $('redo').onclick = () => travel('redo');
  $('pname').onclick = async () => { const v = await askName('Rename project', P.name); if (v) { P.name = v; commit(); Bar.render(); } };
  $('play').onclick = togglePlay; $('rec').onclick = toggleRecord; $('metro').onclick = () => { Player.metro = !Player.metro; Bar.render(); };
  $('m-pattern').onclick = () => setMode('pattern'); $('m-song').onclick = () => setMode('song');
  $('bpm').onchange = e => { const v = parseFloat(e.target.value); if (v > 0) P.bpm = clamp(v, 40, 240); e.target.value = P.bpm; commit(); };
  const taps = []; $('tap').onclick = () => { const n = performance.now(); if (taps.length && n - taps[taps.length - 1] > 2000) taps.length = 0; taps.push(n); if (taps.length > 8) taps.shift(); if (taps.length > 2) { P.bpm = clamp(Math.round(60000 * (taps.length - 1) / (n - taps[0])), 40, 240); $('bpm').value = P.bpm; commit(); } };
  $('patbtn').onclick = () => patternMenu($('patbtn')); $('patadd').onclick = () => { const p = newPattern(P); S.pat = p.id; if (S.mode === 'song' && !Player.playing) S.mode = 'pattern'; commit(); refresh(); };
  $('find').oninput = e => { Library.q = e.target.value; Library.render(); }; $('import').onclick = () => $('f-sample').click();
  $('f-sample').onchange = e => { const f = [...e.target.files]; e.target.value = ''; Library.import(f); }; $('f-project').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); };
  if (MAC) document.querySelectorAll('#bar [title]').forEach(e => { e.title = keyText(e.title); });
  addEventListener('keydown', onKey);
  addEventListener('keyup', e => { if (e.code === 'Space' && !typing(e) && !$('dlg').open && $('pop').hidden) e.preventDefault(); if (Player.held.has(e.code)) { finishNote(Player.noteOff(e.code)); piano.live.delete(PIANO_KEYS[e.code]); piano.dirty = true; } });
  addEventListener('blur', () => { for (const k of [...Player.held.keys()]) finishNote(Player.noteOff(k)); piano.live.clear(); piano.dirty = true; });
  addEventListener('resize', () => Views.apply()); addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  let depth = 0; const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (hasFiles(e)) { depth++; document.body.classList.add('drop'); } }); addEventListener('dragleave', e => { if (hasFiles(e) && --depth <= 0) { depth = 0; document.body.classList.remove('drop'); } }); addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; document.body.classList.remove('drop'); const f = [...e.dataTransfer.files], j = f.find(x => /\.(json|midi?)$/i.test(x.name)); if (j) openFile(j); else Library.import(f); });
  const sp = $('split'); let sy = null; const setSplit = v => { document.documentElement.style.setProperty('--bot', clamp(v, 22, 74) + '%'); };
  sp.onpointerdown = e => { sy = true; sp.setPointerCapture(e.pointerId); }; sp.onpointermove = e => { if (sy) { const r = $('work').getBoundingClientRect(); setSplit((r.bottom - e.clientY) / r.height * 100); } }; sp.onpointerup = sp.onpointercancel = () => { sy = null; };
  sp.onkeydown = e => { const d = { ArrowUp: 4, ArrowDown: -4 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setSplit((parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bot')) || 46) + d); } };
  window.claude?.hot?.snapshot?.(() => ({ p: JSON.stringify(P) }));
  lastBeat = await Store.get('previous') || null;
  await Buffers.loadAll(P); Inspector.render(); if (first) saveNow();
  if (document.fonts) document.fonts.ready.then(() => { piano.dirty = playlist.dirty = true; });
  frame(); await Share.check(); addEventListener('hashchange', () => Share.check()); installable();
  try { if ((await navigator.permissions.query({ name: 'midi' })).state === 'granted') Midi.connect(true); } catch { /* not every browser can ask */ }
}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
