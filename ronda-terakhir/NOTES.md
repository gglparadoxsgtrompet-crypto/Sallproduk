# Ronda Terakhir: catatan produksi

- Gaya: wayang kulit, dibangun di atas core Kreatorlab 3D (bukan salah satu dari 24 gaya bawaan). Kelir = shader
  layar (cahaya blencong mengikuti kamera), wayang = kulit tipis hasil ekstrusi dengan tatahan berlubang, bayangan
  hantu = shader SDF lembut (makin jauh dari kelir, makin besar dan kabur).
- Kode: `src/scenes/ronda/` (timing.ts = jam naskah, Puppet.tsx = wayang + IK lengan, Sets.tsx = panggung, set, efek,
  Ronda.tsx = kamera, akting, suara, teks). Komposisi: `RondaPreview`, `RondaFinal`, `RondaFinalHD`.
- Timing VO: whisper tidak bisa diunduh di mesin cloud ini (403), jadi frasa diukur dengan `npm run vo` (42 frasa
  cocok satu-satu dengan naskah) dan enam "Tok." yang pelan dicari dengan silencedetect. Kalau rekaman diganti,
  ukur ulang frasanya di `timing.ts` → seluruh film ikut bergeser.
- Offset VO: 0 (VO dimulai di detik 0 film).
- Mesin ini tanpa GPU; Remotion memakai chrome-headless-shell yang sudah terpasang di `/opt/pw-browsers`
  (symlink di `node_modules/.remotion`, karena remotion.media diblokir).
- Potongan (cut) yang direncanakan: lihat `CUTS` di timing.ts (7,9 · 11,8 · 20,7 · 32,7 · 41,4 s).
- Final: `hasil/ronda-terakhir_1080x1920_60fps.mp4` (206 MB, terlalu besar untuk GitHub, tidak di-commit). Render ulang:
  `KREATORLAB_CONCURRENCY=4 npm run render:final -- --comp=RondaFinal --out=out/ronda-terakhir_1080x1920_60fps.mp4 --vo=public/audio/vo.mp3 --cuts=7.9,11.8,20.7,32.7,41.4 --sound --parts=12`
  (di mesin cloud tanpa GPU ±3,4 jam; mesin cloud ditidurkan saat sesi diam, jadi render harus dipantau sampai selesai).
