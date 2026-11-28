#!/usr/bin/env node
// Kreatorlab — suara: VO dibuat langsung di ElevenLabs oleh Claude (satu suara atau banyak tokoh), plus penyambung
// potongan suara. Dipakai Kreatorlab Motion Graphics dan Motion 3D.
//   node <skill>/scripts/suara.mjs cek                              status sambungan ElevenLabs (+ sisa kredit)
//   node <skill>/scripts/suara.mjs kunci <API-key>                  cek kuncinya, lalu simpan di komputer ini
//                                                                    (~/.kreatorlab/elevenlabs.json, hanya bisa dibaca pemiliknya)
//   node <skill>/scripts/suara.mjs lepas                            hapus kunci yang tersimpan
//   node <skill>/scripts/suara.mjs daftar [--cari <kata>] [--json]  suara di akun ElevenLabs: nama, ciri, id
//   node <skill>/scripts/suara.mjs rencana <naskah> [--tulis <suara.json>] [--json]
//        siapa bicara (narator + tokoh), jumlah karakter, perkiraan kredit; --tulis = templat pilihan suara per tokoh
//   node <skill>/scripts/suara.mjs buat <naskah> <keluar.mp3|.wav> --suara <suara.json> [--model eleven_v4] [--ya]
//        VO seluruh naskah, tiap tokoh dengan suaranya. Tanpa --ya hanya menampilkan perkiraan kredit (exit 3):
//        --ya baru dipakai setelah pembeli setuju, karena kreditnya dari akun pembeli.
//   node <skill>/scripts/suara.mjs gabung <keluar.wav> <potongan…> [--jeda 0.45] [--naskah <naskah>]
//        sambung potongan suara jadi satu file (urut nama file: 01-…, 02-…): hening di ujung dipotong, keras-pelan
//        tiap potongan disamakan, jeda wajar di antaranya. --naskah: tampilkan giliran bicara di naskah untuk dicocokkan.
// Naskah (format NASKAH): baris `NAMA: teks` = tokoh bicara; baris lain = narator; `[huruf kecil]` = aba-aba ekspresi
// (ikut dikirim ke Eleven v4/v3); dilewati: `JUDUL:`/`TOKOH:`, baris arahan `[HURUF BESAR] …`, dan `SUARA:` (ciri suara:
// `SUARA: Pak Darsa = bapak tua, logat Jawa`; tanpa `=` → ciri narator).
// Kunci: ELEVENLABS_API_KEY atau ~/.kreatorlab/elevenlabs.json. Kunci tidak pernah dicetak utuh.
// Baris pertama keluaran (untuk Claude): ELEVENLABS TERSAMBUNG · BELUM TERSAMBUNG · KUNCI DITOLAK · TIDAK BISA MENGHUBUNGI ·
// KREDIT KURANG · PERLU PERSETUJUAN · VO SIAP · GABUNG SIAP · GAGAL. Node bawaan saja (+ ffmpeg untuk gabung/potongan).
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, chmodSync, unlinkSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const BASE = (process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io').replace(/\/+$/, '');
const HOME = os.homedir();
const KEY_FILE = path.join(HOME, '.kreatorlab', 'elevenlabs.json');
const MODEL = 'eleven_v4'; // v4: tag ekspresi [whispers] dll. ikut terbaca; --model eleven_v3 juga bisa
const MAX_CHARS = 1800; // Text to Dialogue: ≤ 2.000 karakter per permintaan (semua teks digabung)
const SR = 48000;

const [cmd, ...rest] = process.argv.slice(2);
const flags = {}; const pos = [];
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a.startsWith('--')) { const [k, v] = a.slice(2).split('='); if (v !== undefined) flags[k] = v; else if (rest[i + 1] && !rest[i + 1].startsWith('--') && !['ya', 'json'].includes(k)) flags[k] = rest[++i]; else flags[k] = true; }
  else pos.push(a);
}
const out = (...l) => console.log(l.join('\n'));
const die = (code, ...l) => { out(...l); process.exit(code); };
const fmt = (n) => Math.round(n).toLocaleString('id-ID');

// ------------------------------------------------------------------------------------------------ kunci
const readKey = () => {
  if (process.env.ELEVENLABS_API_KEY?.trim()) return {key: process.env.ELEVENLABS_API_KEY.trim(), dari: 'ELEVENLABS_API_KEY'};
  try { const j = JSON.parse(readFileSync(KEY_FILE, 'utf8')); if (j.key) return {key: j.key, dari: KEY_FILE}; } catch {}
  return null;
};
const mask = (k) => (k.length > 8 ? `${k.slice(0, 3)}…${k.slice(-4)}` : '…');

// ------------------------------------------------------------------------------------------------ http
const api = async (key, method, url, body, {audio = false, tries = 3} = {}) => {
  for (let i = 0; ; i++) {
    let res;
    try {
      res = await fetch(BASE + url, {method, headers: {'xi-api-key': key, ...(body ? {'Content-Type': 'application/json'} : {}), Accept: audio ? 'audio/mpeg' : 'application/json'},
        body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(audio ? 240000 : 30000)});
    } catch (e) {
      if (i + 1 < tries) { await new Promise((r) => setTimeout(r, 1500 * (i + 1))); continue; }
      return {ok: false, net: true, status: 0, msg: String(e?.cause?.code ?? e?.message ?? e)};
    }
    if (res.ok) return {ok: true, status: res.status, data: audio ? Buffer.from(await res.arrayBuffer()) : await res.json()};
    const txt = await res.text();
    let det = txt; try { const j = JSON.parse(txt); det = j.detail ?? j; } catch {}
    const status = typeof det === 'object' ? det.status ?? det.code ?? '' : '';
    const msg = typeof det === 'object' ? det.message ?? JSON.stringify(det) : String(det).slice(0, 300);
    if ((res.status === 429 || res.status >= 500) && i + 1 < tries && status !== 'quota_exceeded') { await new Promise((r) => setTimeout(r, [2000, 5000, 10000][i] ?? 10000)); continue; }
    return {ok: false, status: res.status, code: String(status), msg};
  }
};
const failLine = (r) => {
  if (r.net) return ['TIDAK BISA MENGHUBUNGI ElevenLabs dari sini (' + r.msg + ').', 'Sandbox/jaringan ini tidak mengizinkan api.elevenlabs.io: pakai pilihan tempel teks, rekam sendiri, atau kirim file.'];
  if (r.status === 401 && /permission/i.test(r.code + r.msg)) return ['KUNCI DITOLAK: kunci ini tidak punya izin untuk fitur itu (' + r.msg + ').', 'Buat kunci baru dengan izin Text to Speech + Voices (baca).'];
  if (r.status === 401) return ['KUNCI DITOLAK: kunci API ElevenLabs tidak dikenali (' + r.msg + ').'];
  if (r.status === 402 || /quota|credit/i.test(r.code)) return ['KREDIT KURANG: ' + r.msg];
  return [`GAGAL (HTTP ${r.status}${r.code ? ' ' + r.code : ''}): ${r.msg}`];
};
const exitFor = (r) => (r.net ? 4 : r.status === 401 ? 6 : r.status === 402 || /quota|credit/i.test(r.code) ? 5 : 1);

const subscription = async (key) => {
  const r = await api(key, 'GET', '/v1/user/subscription');
  if (!r.ok) return r;
  const d = r.data;
  return {ok: true, tier: d.tier, sisa: Math.max(0, (d.character_limit ?? 0) - (d.character_count ?? 0)), batas: d.character_limit, reset: d.next_character_count_reset_unix};
};
const voices = async (key) => {
  let all = [], token = null;
  for (let page = 0; page < 10; page++) {
    const r = await api(key, 'GET', `/v2/voices?page_size=100${token ? `&next_page_token=${encodeURIComponent(token)}` : ''}`);
    if (!r.ok) {
      if (page === 0 && r.status === 404) { const r1 = await api(key, 'GET', '/v1/voices'); return r1.ok ? {ok: true, list: r1.data.voices ?? []} : r1; }
      return r;
    }
    all = all.concat(r.data.voices ?? []);
    if (!r.data.has_more || !r.data.next_page_token) break;
    token = r.data.next_page_token;
  }
  return {ok: true, list: all};
};

// ------------------------------------------------------------------------------------------------ naskah
const HEADER = /^(JUDUL|TOKOH)\s*:/;
const SUARA = /^SUARA\s*:\s*(.*)$/;
const DIRECTION = /^\[[A-ZÀ-Þ0-9][A-ZÀ-Þ0-9 _'’.-]*\]/;
const LABEL = /^([A-ZÀ-Þ][A-ZÀ-Þ0-9.'’ -]{0,40}?)\s*:\s+(\S.*)$/;
const NARRATOR = new Set(['NARATOR', 'NARRATOR', 'NARASI', 'PENCERITA']);
const keyOf = (s) => { const k = s.toUpperCase().replace(/\s+/g, ' ').trim(); return NARRATOR.has(k) ? 'NARATOR' : k; };
const parseNaskah = (text) => {
  const ciri = {}; const turns = []; const masalah = [];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || HEADER.test(line) || DIRECTION.test(line) || /^#/.test(line) || /^```/.test(line)) continue;
    const sv = line.match(SUARA);
    if (sv) { const [a, b] = sv[1].split('='); if (b !== undefined) ciri[keyOf(a)] = b.trim(); else if (a.trim()) ciri.NARATOR = a.trim(); continue; }
    const m = line.match(LABEL);
    const who = m ? keyOf(m[1]) : 'NARATOR';
    let t = (m ? m[2] : line).replace(/\*/g, '').replace(/[ \t]{2,}/g, ' ').trim();
    if (/<<[^>]*>>/.test(t)) masalah.push(`masih ada isian kosong: ${t.match(/<<[^>]*>>/)[0]}`);
    if (!t) continue;
    const last = turns[turns.length - 1];
    if (last && last.who === who) last.text += '\n' + t; else turns.push({who, text: t}); // satu baris naskah = satu baris (jeda alami)
  }
  const speakers = {};
  for (const tr of turns) { const s = (speakers[tr.who] ??= {baris: 0, karakter: 0}); s.baris++; s.karakter += tr.text.length; }
  return {turns, speakers, ciri, masalah, karakter: turns.reduce((n, t) => n + t.text.length, 0)};
};
const splitLong = (t) => {
  if (t.length <= MAX_CHARS) return [t];
  const parts = t.match(/[^.!?…]+[.!?…]+["”’)]*\s*|[^.!?…]+$/g) ?? [t];
  const res = []; let cur = '';
  for (const p of parts) { if ((cur + p).length > MAX_CHARS && cur) { res.push(cur.trim()); cur = ''; } cur += p; }
  if (cur.trim()) res.push(cur.trim());
  return res.flatMap((x) => (x.length > MAX_CHARS ? x.match(new RegExp(`.{1,${MAX_CHARS}}(\\s|$)`, 'g')).map((y) => y.trim()) : [x]));
};
const chunksOf = (turns) => {
  const pieces = turns.flatMap((t) => splitLong(t.text).map((text) => ({who: t.who, text})));
  const chunks = []; let cur = []; let n = 0;
  for (const p of pieces) { if (n + p.text.length > MAX_CHARS && cur.length) { chunks.push(cur); cur = []; n = 0; } cur.push(p); n += p.text.length; }
  if (cur.length) chunks.push(cur);
  return chunks;
};

// ------------------------------------------------------------------------------------------------ audio (ffmpeg)
const ffmpegBin = () => {
  for (const c of [process.env.KREATORLAB_FFMPEG, path.join(HOME, '.kreatorlab', 'env', 'bin', 'ffmpeg'), path.join(HOME, '.voynann', 'env', 'bin', 'ffmpeg'), 'ffmpeg']) {
    if (!c) continue;
    const r = spawnSync(c, ['-version'], {encoding: 'utf8'});
    if (r.status === 0) return c;
  }
  return null;
};
const decode = (ff, file, {trim = false, level = false} = {}) => {
  const af = [];
  if (trim) af.push('silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05', 'areverse', 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08', 'areverse');
  if (level) af.push('loudnorm=I=-19:TP=-2:LRA=11');
  const r = spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-i', file, ...(af.length ? ['-af', af.join(',')] : []), '-ar', String(SR), '-ac', '1', '-f', 's16le', '-'], {maxBuffer: 1 << 30});
  if (r.status !== 0) throw new Error(`ffmpeg tidak bisa membaca ${path.basename(file)}: ${String(r.stderr).slice(0, 200)}`);
  return r.stdout;
};
const wavOf = (pcm) => {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
};
const silence = (s) => Buffer.alloc(Math.round(s * SR) * 2);
const writeAudio = (ff, pcm, dest) => {
  mkdirSync(path.dirname(path.resolve(dest)), {recursive: true});
  if (dest.toLowerCase().endsWith('.wav')) { writeFileSync(dest, wavOf(pcm)); return; }
  const tmp = dest + '.tmp.wav'; writeFileSync(tmp, wavOf(pcm));
  const r = spawnSync(ff, ['-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, '-c:a', 'libmp3lame', '-b:a', '192k', dest]);
  unlinkSync(tmp);
  if (r.status !== 0) throw new Error('ffmpeg gagal menulis ' + dest);
};
const natural = (a, b) => path.basename(a).localeCompare(path.basename(b), undefined, {numeric: true, sensitivity: 'base'});

// ------------------------------------------------------------------------------------------------ perintah
const main = async () => {
  if (cmd === 'cek') {
    const k = readKey();
    if (!k) die(1, 'BELUM TERSAMBUNG: belum ada kunci API ElevenLabs di komputer ini.');
    const s = await subscription(k.key);
    if (s.ok) die(0, `ELEVENLABS TERSAMBUNG · paket ${s.tier} · sisa ±${fmt(s.sisa)} kredit dari ${fmt(s.batas)} · kunci ${mask(k.key)} (${k.dari === KEY_FILE ? 'tersimpan' : k.dari})`);
    if (s.status === 401 && !/permission/i.test(s.code + s.msg)) die(6, ...failLine(s));
    if (s.net) die(4, ...failLine(s));
    const v = await voices(k.key); // kunci terbatas tanpa izin baca akun: cukup bisa membaca suara
    if (v.ok) die(0, `ELEVENLABS TERSAMBUNG · ${v.list.length} suara · sisa kredit tidak terbaca (izin kunci terbatas) · kunci ${mask(k.key)}`);
    die(exitFor(v), ...failLine(v));
  }
  if (cmd === 'kunci') {
    const key = (pos[0] ?? '').trim();
    if (!/^[A-Za-z0-9_\-]{20,}$/.test(key)) die(2, 'Pakai: suara.mjs kunci <API-key ElevenLabs> (dari elevenlabs.io › Developers › API Keys).');
    const v = await voices(key);
    if (!v.ok) die(exitFor(v), ...failLine(v), 'Kunci TIDAK disimpan.');
    mkdirSync(path.dirname(KEY_FILE), {recursive: true, mode: 0o700});
    writeFileSync(KEY_FILE, JSON.stringify({key, tersimpan: new Date().toISOString()}, null, 1) + '\n', {mode: 0o600});
    try { chmodSync(KEY_FILE, 0o600); } catch {}
    const s = await subscription(key);
    die(0, `ELEVENLABS TERSAMBUNG · kunci ${mask(key)} disimpan di ${KEY_FILE} · ${v.list.length} suara${s.ok ? ` · sisa ±${fmt(s.sisa)} kredit` : ''}`);
  }
  if (cmd === 'lepas') {
    if (existsSync(KEY_FILE)) { unlinkSync(KEY_FILE); die(0, `KUNCI DIHAPUS dari ${KEY_FILE}.`); }
    die(0, 'Tidak ada kunci tersimpan.' + (process.env.ELEVENLABS_API_KEY ? ' (ELEVENLABS_API_KEY masih ada di lingkungan.)' : ''));
  }
  if (cmd === 'daftar') {
    const k = readKey(); if (!k) die(1, 'BELUM TERSAMBUNG: belum ada kunci API ElevenLabs.');
    const v = await voices(k.key); if (!v.ok) die(exitFor(v), ...failLine(v));
    const q = typeof flags.cari === 'string' ? flags.cari.toLowerCase() : '';
    const rows = v.list.map((x) => ({nama: x.name, id: x.voice_id, kategori: x.category, ...(x.labels ?? {}), keterangan: (x.description ?? '').replace(/\s+/g, ' ').slice(0, 90)}))
      .filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q));
    if (flags.json) die(0, JSON.stringify(rows, null, 1));
    die(0, `SUARA DI AKUN: ${rows.length}${q ? ` (cari "${q}")` : ''}`, ...rows.map((r) => `- ${r.nama} · ${[r.gender, r.age, r.accent, r.use_case ?? r.descriptive, r.kategori].filter(Boolean).join(', ')} · id ${r.id}${r.keterangan ? ' · ' + r.keterangan : ''}`));
  }
  if (cmd === 'rencana' || cmd === 'buat') {
    const file = pos[0];
    if (!file || !existsSync(file)) die(2, `Pakai: suara.mjs ${cmd} <naskah.txt> …`);
    const N = parseNaskah(readFileSync(file, 'utf8'));
    if (!N.turns.length) die(2, 'GAGAL: tidak ada baris yang dibaca di naskah ini.');
    if (N.masalah.length) die(2, 'GAGAL: ' + N.masalah.join('; ') + ' — lengkapi naskahnya dulu.');
    const chunks = chunksOf(N.turns);
    const summary = [`NASKAH: ${Object.keys(N.speakers).length} suara · ${fmt(N.karakter)} karakter · ±${fmt(N.karakter)} kredit (±1 per karakter) · ${chunks.length} permintaan`,
      ...Object.entries(N.speakers).map(([w, s]) => `- ${w}: ${s.baris} giliran, ${fmt(s.karakter)} karakter${N.ciri[w] ? ' — ' + N.ciri[w] : ''}`)];
    if (cmd === 'rencana') {
      if (flags.tulis) {
        const dest = flags.tulis; let cur = {};
        try { cur = JSON.parse(readFileSync(dest, 'utf8')); } catch {}
        const suara = {};
        for (const w of Object.keys(N.speakers)) suara[w] = {id: cur.suara?.[w]?.id ?? null, nama: cur.suara?.[w]?.nama ?? null, ciri: N.ciri[w] ?? cur.suara?.[w]?.ciri ?? ''};
        mkdirSync(path.dirname(path.resolve(dest)), {recursive: true});
        writeFileSync(dest, JSON.stringify({model: cur.model ?? MODEL, suara}, null, 1) + '\n');
        summary.push(`Templat pilihan suara: ${dest} (isi "id" + "nama" tiap tokoh dari \`suara.mjs daftar\`).`);
      }
      if (flags.json) die(0, JSON.stringify({speakers: N.speakers, ciri: N.ciri, karakter: N.karakter, permintaan: chunks.length, giliran: N.turns}, null, 1));
      die(0, ...summary);
    }
    // ---- buat
    const dest = pos[1];
    if (!dest || !/\.(mp3|wav)$/i.test(dest)) die(2, 'Pakai: suara.mjs buat <naskah> <keluar.mp3|.wav> --suara <suara.json> [--ya]');
    if (existsSync(dest)) die(2, `GAGAL: ${dest} sudah ada; pilih nama baru (file suara lama tidak ditimpa).`);
    if (typeof flags.suara !== 'string' || !existsSync(flags.suara)) die(2, 'GAGAL: --suara <suara.json> belum ada. Buat dengan `suara.mjs rencana <naskah> --tulis input/suara.json`, lalu isi id suaranya.');
    const pilih = JSON.parse(readFileSync(flags.suara, 'utf8'));
    const model = typeof flags.model === 'string' ? flags.model : pilih.model ?? MODEL;
    const kurang = Object.keys(N.speakers).filter((w) => !pilih.suara?.[w]?.id);
    if (kurang.length) die(2, `GAGAL: belum ada suara untuk ${kurang.join(', ')} di ${flags.suara}.`);
    const k = readKey(); if (!k) die(1, 'BELUM TERSAMBUNG: belum ada kunci API ElevenLabs.');
    const s = await subscription(k.key);
    if (s.net) die(4, ...failLine(s));
    if (s.ok && s.sisa < N.karakter) die(5, `KREDIT KURANG: naskah ini butuh ±${fmt(N.karakter)} kredit, sisa di akun ±${fmt(s.sisa)}.`);
    if (!flags.ya) die(3, `PERLU PERSETUJUAN: ±${fmt(N.karakter)} kredit dari akun ElevenLabs pembeli${s.ok ? ` (sisa ±${fmt(s.sisa)})` : ''}. Setelah pembeli setuju, jalankan lagi dengan --ya.`, ...summary.slice(1).map((l) => l + ` → ${pilih.suara[l.slice(2, l.indexOf(':'))]?.nama ?? ''}`));
    const ff = chunks.length > 1 || dest.toLowerCase().endsWith('.wav') ? ffmpegBin() : null;
    if ((chunks.length > 1 || dest.toLowerCase().endsWith('.wav')) && !ff) die(1, 'GAGAL: perlu ffmpeg untuk menyambung potongan (jalankan setup-tools), atau keluarkan sebagai .mp3.');
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'kreatorlab-suara-'));
    const parts = [];
    try {
      for (const [i, ch] of chunks.entries()) {
        const voicesIn = [...new Set(ch.map((p) => p.who))];
        const r = voicesIn.length === 1
          ? await api(k.key, 'POST', `/v1/text-to-speech/${encodeURIComponent(pilih.suara[voicesIn[0]].id)}?output_format=mp3_44100_128`, {text: ch.map((p) => p.text).join(' '), model_id: model}, {audio: true})
          : await api(k.key, 'POST', '/v1/text-to-dialogue?output_format=mp3_44100_128', {inputs: ch.map((p) => ({text: p.text, voice_id: pilih.suara[p.who].id})), model_id: model}, {audio: true});
        if (!r.ok) die(exitFor(r), ...failLine(r), i ? `(${i} dari ${chunks.length} potongan sudah jadi; belum ada file yang ditulis)` : '');
        const f = path.join(tmp, `p${String(i).padStart(3, '0')}.mp3`); writeFileSync(f, r.data); parts.push(f);
      }
      let dur = null;
      if (parts.length === 1 && !ff) { mkdirSync(path.dirname(path.resolve(dest)), {recursive: true}); writeFileSync(dest, readFileSync(parts[0])); }
      else {
        const pcm = Buffer.concat(parts.flatMap((p, i) => [decode(ff, p, {trim: parts.length > 1}), ...(i < parts.length - 1 ? [silence(0.35)] : [])]));
        dur = pcm.length / 2 / SR; writeAudio(ff, pcm, dest);
      }
      writeFileSync(dest.replace(/\.(mp3|wav)$/i, '.suara.json'), JSON.stringify({model, suara: pilih.suara, karakter: N.karakter, potongan: parts.length, naskah: path.basename(file), dibuat: new Date().toISOString()}, null, 1) + '\n');
      die(0, `VO SIAP: ${dest}${dur ? ` · ${dur.toFixed(1)} dtk` : ''} · ${fmt(N.karakter)} karakter · ${Object.keys(N.speakers).length} suara · ${parts.length} permintaan`);
    } finally { rmSync(tmp, {recursive: true, force: true}); }
  }
  if (cmd === 'gabung') {
    const [dest, ...files0] = pos;
    if (!dest || !files0.length) die(2, 'Pakai: suara.mjs gabung <keluar.wav> <potongan…> [--jeda 0.45] [--naskah <naskah>]');
    if (existsSync(dest)) die(2, `GAGAL: ${dest} sudah ada; pilih nama baru.`);
    const files = files0.flatMap((f) => (existsSync(f) && statSync(f).isDirectory() ? readdirSync(f).filter((x) => /\.(mp3|wav|m4a|aac|ogg|opus|flac|aiff?)$/i.test(x)).map((x) => path.join(f, x)) : [f])).sort(natural);
    const hilang = files.filter((f) => !existsSync(f)); if (hilang.length) die(2, 'GAGAL: file tidak ada: ' + hilang.join(', '));
    const ff = ffmpegBin(); if (!ff) die(1, 'GAGAL: perlu ffmpeg (jalankan setup-tools).');
    const gap = Number(flags.jeda ?? 0.45);
    const bufs = files.map((f) => decode(ff, f, {trim: true, level: true}));
    const pcm = Buffer.concat([silence(0.3), ...bufs.flatMap((b, i) => [b, silence(i < bufs.length - 1 ? gap : 0.4)])]);
    writeAudio(ff, pcm, dest);
    const lines = [`GABUNG SIAP: ${dest} · ${(pcm.length / 2 / SR).toFixed(1)} dtk · ${files.length} potongan (urutan di bawah)`,
      ...files.map((f, i) => `${String(i + 1).padStart(2)}. ${path.basename(f)} · ${(bufs[i].length / 2 / SR).toFixed(1)} dtk`)];
    if (typeof flags.naskah === 'string' && existsSync(flags.naskah)) {
      const N = parseNaskah(readFileSync(flags.naskah, 'utf8'));
      lines.push(`Giliran bicara di naskah (${N.turns.length}) — cocokkan dengan urutan file:`, ...N.turns.map((t, i) => `${String(i + 1).padStart(2)}. ${t.who}: ${t.text.replace(/\[[^\]]*\]\s*/g, '').slice(0, 60)}`));
    }
    die(0, ...lines);
  }
  die(2, readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).slice(0, 16).map((l) => l.slice(3)).join('\n'));
};
main().catch((e) => die(1, 'GAGAL: ' + (e?.message ?? e)));
