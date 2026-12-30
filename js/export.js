'use strict';
/* Offline rendering and file writing. */
async function renderAudio(P, mode, patId, onlyCh, onStep) {
  const sr = 44100, end = mode === 'pattern' ? patLen(P.patterns.find(p => p.id === patId)) : songEnd(P);
  if (!end) throw new Error('The playlist is empty, so there is no song to export.');
  await Banks.loadAll(P);
  const Q = JSON.parse(JSON.stringify(P));
  if (onlyCh !== null && onlyCh !== undefined) { Q.channels.forEach(c => { c.solo = 0; if (c.id !== onlyCh) c.stem = 1; }); }
  const spt = 60 / Q.bpm / BEAT, tail = Math.min(5, 1 + Q.revSize), lead = 0.25, len = Math.ceil((lead + end * spt + tail) * sr);
  const ctx = new OfflineAudioContext(2, len, sr), g = new Graph(ctx, false);
  g.sync(Q);
  const list = notesBetween(Q, mode, patId, 0, end); let at = 0;
  const feed = until => {
    for (; at < list.length && warp(list[at].t, Q.swing) * spt + lead < until; at++) {
      const x = list[at], w = warp(x.t, Q.swing), node = g.ch.get(x.c.id);
      // A stem still needs the other tracks' kicks for ducking, so they are only disconnected.
      if (x.c.stem) { if (!x.c.p.sc) continue; if (!node.cutOff) { node.gain.disconnect(); node.cutOff = 1; } }
      g.trigger(Q, x.c, x.n.k, x.n.v, lead + w * spt, Math.max(0.01, (warp(x.t + x.l, Q.swing) - w) * spt));
    }
  };
  // Notes are handed over two seconds at a time, which renders several times faster than all at once. Firefox has no offline suspend.
  if (ctx.suspend) {
    feed(2.5);
    for (let t = 2; t < lead + end * spt; t += 2) ctx.suspend(t).then(() => { feed(t + 2.5); ctx.resume(); }, () => {});
  } else feed(Infinity);
  let timer; if (onStep) timer = setInterval(() => onStep(Math.min(1, ctx.currentTime * sr / len)), 100);
  // The compressors need a moment to settle, so rendering starts with a short silence that is cut off here.
  try {
    const full = await ctx.startRendering(), cut = Math.round(lead * sr), out = new AudioBuffer({ length: full.length - cut, numberOfChannels: 2, sampleRate: sr });
    for (let c = 0; c < 2; c++) out.copyToChannel(full.getChannelData(c).subarray(cut), c);
    return out;
  } finally { clearInterval(timer); }
}
function wavBytes(buf) {
  const n = buf.length, L = buf.getChannelData(0), R = buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0), out = new ArrayBuffer(44 + n * 4), d = new DataView(out), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, buf.sampleRate, true); d.setUint32(28, buf.sampleRate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 4, true);
  for (let i = 0, o = 44; i < n; i++, o += 4) { d.setInt16(o, clamp(L[i], -1, 1) * 32767, true); d.setInt16(o + 2, clamp(R[i], -1, 1) * 32767, true); }
  return new Uint8Array(out);
}
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
// A zip without compression; names are UTF-8.
function zip(files) {
  const parts = [], dir = [], enc = new TextEncoder(), now = new Date(), dt = ((now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate()), tm = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
  let off = 0, dl = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.data);
    const head = (sig, central) => { const h = new DataView(new ArrayBuffer(central ? 46 : 30)); let o = 0; const w2 = v => { h.setUint16(o, v, true); o += 2; }, w4 = v => { h.setUint32(o, v, true); o += 4; }; w4(sig); if (central) w2(20); w2(20); w2(0x800); w2(0); w2(tm); w2(dt); w4(crc); w4(f.data.length); w4(f.data.length); w2(name.length); w2(0); if (central) { w2(0); w2(0); w2(0); w4(0); w4(off); } return new Uint8Array(h.buffer); };
    dir.push(head(0x02014b50, true), name); dl += 46 + name.length;
    parts.push(head(0x04034b50, false), name, f.data); off += 30 + name.length + f.data.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dl, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('The MP3 encoder could not be downloaded. Check your connection, or export WAV.')); }; document.head.append(s); }); }
async function mp3Blob(buf, onStep) {
  if (!window.lamejs) await loadScript('js/lame.min.js');
  const enc = new lamejs.Mp3Encoder(2, buf.sampleRate, 192), conv = f => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = clamp(f[i], -1, 1) * 32767; return o; };
  const L = conv(buf.getChannelData(0)), R = conv(buf.getChannelData(1)), out = [], B = 1152;
  for (let i = 0; i < L.length; i += B) {
    const d = enc.encodeBuffer(L.subarray(i, i + B), R.subarray(i, i + B)); if (d.length) out.push(new Uint8Array(d));
    if (i / B % 200 === 0) { onStep(i / L.length); await new Promise(r => setTimeout(r)); }
  }
  const e = enc.flush(); if (e.length) out.push(new Uint8Array(e));
  return new Blob(out, { type: 'audio/mpeg' });
}
const Files = {
  api: undefined,
  hosted: () => !!window.claude,
  async save(filename, data) {
    if (this.hosted()) {
      if (this.api === undefined) this.api = await window.claude.use('downloads');
      if (!this.api) throw new Error('Saving files is not available in this view. Open the page on claude.ai while signed in.');
      try { await this.api.save({ filename, data }); return true; }
      catch (e) { if (e && e.code === 'declined') return false; throw new Error(e && e.code === 'rate_limited' ? 'A save is already waiting for your answer. Try again in a moment.' : 'The file could not be saved here' + (e && e.code ? ' (' + e.code + ').' : '.')); }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return true;
  },
};
const fileName = s => s.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'beat';
const b64 = bytes => { const u = new Uint8Array(bytes); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
