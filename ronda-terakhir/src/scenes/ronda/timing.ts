// Script clock of "Ronda Terakhir · Bagian 1". The phrases are the recording's own spoken phrases, measured from the
// VO (npm run vo → public/audio/vo.timing.json, plus the six quiet "Tok." taps found with silencedetect). Word times
// inside a phrase are spread by word length, then the core script clock (voice) turns them into anchors + captions.
// Every camera key, event and sound cue of the film is written from T below, never as a typed second.

import { voice, type Word } from "../../core/film/naskah.ts";

/** [start, end, spoken text] in VO seconds */
export const PHRASES: [number, number, string][] = [
  [0.0, 1.1, "Di kampung kami,"],
  [1.48, 2.68, "kalau ronda sendirian,"],
  [3.06, 5.06, "kentongan cuma boleh dipukul tiga kali."],
  [5.87, 7.58, "Malam itu giliran Pak Darto."],
  [8.07, 11.34, "Temannya, Mas Yudi, mendadak demam dan nggak bisa ikut."],
  [11.94, 13.24, "Sebelum Pak Darto berangkat,"],
  [13.61, 15.18, "Mbah Karto menahan tangannya."],
  [15.78, 16.77, "Tiga kali, To."],
  [17.15, 17.93, "Jangan lebih."],
  [18.49, 20.17, "Pak Darto cuma tertawa kecil."],
  [20.89, 21.74, "Jam satu lewat,"],
  [22.09, 23.57, "listrik sekampung padam."],
  [23.98, 24.89, "Gang jadi gelap."],
  [25.47, 26.77, "Cuma senter di tangannya."],
  [27.46, 29.81, "Kabut turun pelan dari arah kebun bambu."],
  [30.36, 32.25, "Suara jangkrik tiba-tiba berhenti."],
  [32.9, 34.13, "Ia memukul kentongan."],
  [34.68, 34.8, "Tok."],
  [35.27, 35.39, "Tok."],
  [35.83, 35.95, "Tok."],
  [36.62, 37.65, "Dari ujung gang…"],
  [38.13, 39.25, "ada yang membalas."],
  [39.73, 39.86, "Tok."],
  [40.28, 40.41, "Tok."],
  [40.82, 40.96, "Tok."],
  [41.56, 42.47, "Pak Darto berhenti."],
  [42.96, 44.01, "Napasnya ditahan."],
  [44.53, 46.08, "Siapa yang ronda selain dia?"],
  [46.69, 48.23, "Pak Darto memanggil nama Yudi."],
  [48.76, 49.66, "Nggak ada jawaban."],
  [50.21, 52.16, "Ia memukul lagi, lebih keras."],
  [52.57, 53.22, "Satu…"],
  [53.67, 54.17, "dua…"],
  [54.59, 55.04, "tiga…"],
  [55.53, 55.98, "Lalu,"],
  [56.27, 57.22, "karena penasaran…"],
  [57.65, 57.99, "empat."],
  [58.66, 60.03, "Balasannya datang lagi."],
  [60.5, 62.01, "Kali ini jauh lebih dekat."],
  [62.43, 63.3, "Empat kali."],
  [63.64, 65.04, "Tepat di belakang punggungnya."],
  [65.57, 66.98, "Pak Darto menoleh pelan,"],
  [67.25, 68.44, "senternya gemetar."],
  [68.96, 69.99, "Gang itu kosong."],
  [70.45, 71.42, "Tapi di tanah,"],
  [71.77, 73.29, "tepat di samping sandalnya…"],
  [73.75, 75.23, "ada jejak kaki telanjang."],
  [75.77, 76.9, "Menghadap ke dia."],
];

const words: Word[] = PHRASES.flatMap(([a, b, text]) => {
  const ws = text.split(/\s+/);
  const w = ws.map((x) => x.replace(/[^\p{L}\p{N}]/gu, "").length + 1.5);
  const total = w.reduce((s, x) => s + x, 0);
  let acc = 0;
  return ws.map((x, i) => {
    const t = a + ((b - a) * acc) / total;
    acc += w[i];
    return { t, w: x };
  });
});

export const SCRIPT = PHRASES.map((p) => p[2]).join(" ");
export const S = voice(SCRIPT, words, { duration: 77.17 });

const tok = PHRASES.filter((p) => p[2] === "Tok.").map((p) => p[0]);

export const T = {
  hook: S.at("Di kampung kami"),
  rule: S.at("kentongan cuma boleh"),
  tigaKali: S.at("tiga kali."),
  giliran: S.at("Malam itu giliran"),
  yudi: S.at("Temannya, Mas Yudi"),
  sebelum: S.at("Sebelum Pak Darto"),
  menahan: S.at("menahan tangannya"),
  mbahBicara: S.at("Tiga kali, To."),
  jangan: S.at("Jangan lebih."),
  tertawa: S.at("cuma tertawa kecil"),
  jam: S.at("Jam satu lewat"),
  padam: S.at("padam."),
  gelap: S.at("Gang jadi gelap"),
  senter: S.at("senter di tangannya"),
  kabut: S.at("Kabut turun pelan"),
  jangkrik: S.at("Suara jangkrik"),
  berhenti: S.at("tiba-tiba berhenti"),
  memukul: S.at("Ia memukul kentongan"),
  tokDarto: tok.slice(0, 3),
  ujung: S.at("Dari ujung gang"),
  membalas: S.at("ada yang membalas"),
  tokBalas: tok.slice(3, 6),
  stop: S.at("Pak Darto berhenti"),
  napas: S.at("Napasnya ditahan"),
  siapa: S.at("Siapa yang ronda"),
  panggil: S.at("memanggil nama Yudi"),
  hening: S.at("Nggak ada jawaban"),
  lagi: S.at("Ia memukul lagi"),
  satu: S.at("Satu…"),
  dua: S.at("dua…"),
  tiga: S.at("tiga…"),
  lalu: S.at("Lalu,"),
  empat: S.at("empat."),
  balasLagi: S.at("Balasannya datang lagi"),
  dekat: S.at("Kali ini jauh"),
  empatKali: S.at("Empat kali."),
  belakang: S.at("Tepat di belakang"),
  menoleh: S.at("menoleh pelan"),
  gemetar: S.at("senternya gemetar"),
  kosong: S.at("Gang itu kosong"),
  tanah: S.at("Tapi di tanah"),
  sandal: S.at("tepat di samping sandalnya"),
  jejak: S.at("ada jejak kaki"),
  menghadap: S.at("Menghadap ke dia"),
  voEnd: S.end,
};

/** the four knocks that answer "Empat kali", right behind his back */
export const KNOCK4 = [0, 0.36, 0.72, 1.08].map((d) => T.empatKali + 0.05 + d);
/** the knocks that answer from closer ("Balasannya datang lagi") */
export const KNOCK_LAGI = [0, 0.42, 0.84].map((d) => T.balasLagi + 0.1 + d);
/** Darto's four strikes */
export const STRIKES2 = [T.satu, T.dua, T.tiga, T.empat].map((t) => t + 0.04);

export const BLACKOUT = T.voEnd + 0.15; // the blencong dies right after the last word
export const END_CARD = BLACKOUT + 0.75;
export const SECONDS = END_CARD + 3.2;

/** planned hard cuts (film seconds) — the QA gate allows camera jumps only here */
export const CUTS = [T.yudi - 0.17, T.sebelum - 0.14, T.jam - 0.19, T.memukul - 0.2, T.stop - 0.16];
