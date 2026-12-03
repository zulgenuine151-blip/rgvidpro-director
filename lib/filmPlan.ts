// Perancang filem panjang (dikongsi browser & pelayan): pecah cerita kepada babak, bina prompt setiap babak.
import { directionPrompt, splitDirection, type Direction } from "./direction";

export const SCENE_SEC = 15; // panjang babak lalai (model yang had 15 saat)
export const LONG_SCENE_SEC = 30; // model yang sokong 30 saat (cth Seedance 2.5) — kurang sambungan, lebih lancar
export const SCENE_CHOICES = [15, 30];
export const MAX_MINUTES = 5;
export const STORY_MAX_WORDS = 5000; // ringkasan/cerita penuh sehingga 5000 patah perkataan
export const STORY_MAX_CHARS = 60000;
export const SCENE_TEXT_MAX = 1500; // aksara setiap babak
export const LONG_STORY_WORDS = 150; // idea sepanjang ini dianggap cerita penuh
export const SKIP_QUESTIONS_WORDS = 3000; // cerita sepanjang ini: tiada soalan wajib, terus bina babak
export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
// Potong kepada had perkataan & aksara tanpa merosakkan baris
export function clampWords(s: string, max = STORY_MAX_WORDS) {
  const t = s.slice(0, STORY_MAX_CHARS);
  if (wordCount(t) <= max) return t;
  let n = 0;
  const m = t.match(/\S+\s*/g) || [];
  return m.filter(() => ++n <= max).join("");
}
// Ringkaskan babak yang terlalu panjang: potong pada sempadan ayat
function fitScene(s: string) {
  if (s.length <= SCENE_TEXT_MAX) return s;
  const cut = s.slice(0, SCENE_TEXT_MAX - 1);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return (end > SCENE_TEXT_MAX * 0.6 ? cut.slice(0, end + 1) : cut) + "…";
}
export const MAX_SCENES = (MAX_MINUTES * 60) / SCENE_SEC; // 20

export const FILM_STYLES: Record<string, string> = {
  Sinematik: "cinematic photorealistic film, anamorphic lens, rich color grading, subtle film grain",
  "Drama Melayu": "photorealistic Malaysian TV drama look, natural skin tones, warm practical lighting",
  "Realistik Telefon": "authentic handheld smartphone footage, natural daylight, realistic texture",
  Anime: "high-quality 2D anime film, expressive characters, painterly backgrounds",
  "3D Pixar-like": "stylized 3D animated film, soft global illumination, appealing characters",
  "Hitam Putih": "black and white film noir, high contrast lighting, deep shadows",
};

// Bila satu ayat perlu diregangkan kepada beberapa babak, setiap babak dapat sudut cerita berbeza
const SHOTS = [
  "Shot luas memperkenalkan suasana dan tempat:",
  "Shot dekat pada wajah dan emosi watak:",
  "Aksi utama berlaku:",
  "Reaksi watak dan peralihan ke babak seterusnya:",
];

export const sceneCount = (minutes: number, sec = SCENE_SEC) => Math.max(1, Math.min(MAX_SCENES, Math.round((minutes * 60) / sec)));

// Pecah cerita ikut ayat ke dalam n babak; jika ayat kurang, isi ikut struktur cerita (pembukaan → klimaks → kesudahan)
export function splitStory(story: string, n: number): string[] {
  const sents = story.replace(/\s+/g, " ").split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);
  if (!sents.length) return Array.from({ length: n }, () => "");
  if (sents.length >= n) {
    return Array.from({ length: n }, (_, k) => fitScene(sents.slice(Math.floor((k * sents.length) / n), Math.floor(((k + 1) * sents.length) / n)).join(" ")));
  }
  // Ayat kurang daripada babak: setiap ayat dapat beberapa babak berturut-turut dengan sudut berbeza
  return Array.from({ length: n }, (_, k) => {
    const si = Math.min(sents.length - 1, Math.floor((k * sents.length) / n));
    const first = sents.findIndex((_, j) => j === si) === -1 ? k : Array.from({ length: n }, (_, x) => x).find((x) => Math.min(sents.length - 1, Math.floor((x * sents.length) / n)) === si)!;
    const count = Array.from({ length: n }, (_, x) => x).filter((x) => Math.min(sents.length - 1, Math.floor((x * sents.length) / n)) === si).length;
    const pos = k - first;
    const shot = count === 1 ? "" : SHOTS[Math.min(SHOTS.length - 1, Math.floor((pos * SHOTS.length) / count))] + " ";
    return fitScene(shot + sents[si]);
  });
}

// Tampal rancangan dari Claude/ChatGPT: "BABAK 1: ...", "Babak 2 - ...", "Scene 3: ..."
// "BABAK 3: aksi … | Peralihan: … | Dialog: AMIR: "…" ; NARATOR: "…"" → { scenes, lines }
export function parseScript(text: string): { scenes: string[]; lines: string[]; dirs: Partial<Direction>[] } {
  const raw = parseScenes(text);
  const scenes: string[] = [], lines: string[] = [], dirs: Partial<Direction>[] = [];
  for (const r of raw) {
    const parts = r.split("|").map((x) => x.trim()).filter(Boolean);
    const keep: string[] = [], d: Partial<Direction> = {};
    let line = "";
    parts.forEach((seg, k) => {
      const dm = /^(?:dialog|dialogue|naratif|narasi|suara)\s*[:\-–]\s*(.*)$/i.exec(seg);
      if (k > 0 && dm) { line = dm[1].trim(); return; }
      const dir = k > 0 ? splitDirection(seg) : null;
      if (dir) { d[dir.key] = dir.value; return; }
      keep.push(seg);
    });
    scenes.push(keep.join(" | "));
    lines.push(/^[-–—.]*$|^tiada/i.test(line) ? "" : line);
    dirs.push(d);
  }
  return { scenes, lines, dirs };
}

export function parseScenes(text: string): string[] {
  const out: string[] = [];
  let cur: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*[*#>-]*\s*(?:babak|scene|adegan)\s*\d+\s*[*]*\s*[:.\-–—)]\s*[*]*\s*(.*)$/i.exec(line);
    if (/^\s*[*#>-]*\s*watak\s*[*]*\s*[:\-–]/i.test(line)) { if (cur !== null) out.push(cur.trim()); cur = null; continue; }
    if (m) { if (cur !== null) out.push(cur.trim()); cur = m[1].replace(/\*+/g, "").trim(); }
    else if (cur !== null && line.trim()) cur += " " + line.trim();
  }
  if (cur !== null) out.push(cur.trim());
  return out.filter(Boolean).slice(0, MAX_SCENES);
}

export function scenePrompt(o: { style: string; character: string; scenes: string[]; i: number; refs: number; title?: string; context?: string; line?: string; lang?: string; sec?: number; dir?: Partial<Direction>; audio?: boolean }) {
  const sec = o.sec || SCENE_SEC;
  const n = o.scenes.length;
  const prev = o.i > 0 ? o.scenes[o.i - 1] : "";
  return [
    `${FILM_STYLES[o.style] || FILM_STYLES.Sinematik}. Short film${o.title ? ` "${o.title}"` : ""}, scene ${o.i + 1} of ${n}, ${sec} seconds.`,
    sec >= 20 ? `This ${sec}-second scene unfolds as 2–3 consecutive shots with natural cuts or camera moves (establishing → action → reaction), keeping the story moving the whole time.` : "",
    o.context?.trim() ? `Genre, mood and world of the film: ${o.context.trim()}.` : "",
    o.character.trim() ? `Recurring characters — keep their face, age, hair, body and clothing IDENTICAL in every scene: ${o.character.trim()}.` : "",
    o.refs ? "Match the people, products and places in the reference images exactly." : "",
    prev ? `This scene continues directly from the previous scene: ${prev.length > 500 ? prev.slice(0, 500) + "…" : prev}` : "This is the opening scene.",
    `Scene action: ${o.scenes[o.i]}`,
    directionPrompt(o.dir, o.audio !== false),
    o.line?.trim() ? `Spoken audio in ${o.lang || "Malay (Bahasa Melayu)"} — say these lines exactly, natural voices, lips in sync for on-screen characters, a narrator line is an off-screen voice-over: ${o.line.trim()}` : "",
    `(Descriptions may be written in Malay.) ${o.dir?.shots?.trim() ? "Follow the shot list in order with motivated cuts and camera moves" : "Smooth continuous camera movement"}, consistent lighting, wardrobe and location continuity with the previous scene. No on-screen text, subtitles, logos or watermarks.`,
  ].filter(Boolean).join(" ");
}

export function claudeBrief(o: { title: string; story: string; character: string; minutes: number; style: string; answers?: Partial<Record<string, string>>; sec?: number }) {
  const sec = o.sec || SCENE_SEC;
  const n = sceneCount(o.minutes, sec);
  const a = o.answers || {};
  const known = QUESTIONS.map((q) => `- ${q.label}: ${q.key === "idea" && (a.idea || "").trim() && (a.idea || "").trim() === o.story.trim() ? "(lihat cerita di atas)" : (a[q.key] || "").trim() || "(BELUM DIJAWAB)"}`);
  return [
    "Anda ialah pengarah & penulis skrip filem pendek untuk RG Vid Pro.",
    `Tajuk: ${o.title || "(cadangkan)"}. Panjang: ${o.minutes} minit = ${n} babak × ${sec} saat. Gaya visual: ${o.style}.`,
    o.story ? `Idea/cerita saya: ${o.story}` : "",
    o.character ? `Watak: ${o.character}` : "",
    "",
    "Maklumat setakat ini:",
    ...known,
    "",
    "CARA KERJA:",
    "1. Temu bual saya dahulu. Tanya SATU soalan pada satu masa dalam Bahasa Melayu untuk setiap perkara (BELUM DIJAWAB) di atas, dan apa-apa lagi yang anda perlukan supaya jalan cerita tersusun (motivasi watak, sebab-akibat, hubungan antara watak, perubahan watak di akhir, sama ada mahu dialog watak atau naratif suara latar dan dalam bahasa apa). Beri 2–3 cadangan pilihan untuk setiap soalan supaya mudah dijawab.",
    "2. Selepas semua jelas, ringkaskan cerita dalam 5 baris (pembukaan, konflik, twist, klimaks, pengakhiran) dan minta saya sahkan.",
    `3. Kemudian tulis TEPAT ${n} babak ikut struktur 3 babak (pengenalan ~25%, konflik & twist ~50%, klimaks & pengakhiran ~25%). Setiap babak mesti bersambung terus dari babak sebelumnya (sebab-akibat jelas), sebut lokasi & masa, aksi watak, emosi, gerakan kamera, dan akhiri dengan cara peralihan ke babak seterusnya. Format, satu baris setiap babak:`,
    "BABAK 1: <apa berlaku, siapa, di mana, bila> | Peralihan: <cara bersambung ke babak 2> | Dialog: <NAMA: \"ayat\" ; NARATOR: \"ayat\"> (tulis 'Dialog: -' jika babak tiada suara) | Shot: <2–3 shot berturutan: saiz shot, sudut & gerakan kamera, cth wide drone turun → medium dolly-in → close-up> | Cahaya: <sumber cahaya, mood & palet warna> | Lakonan: <emosi, gerak badan, blocking watak> | SFX: <bunyi ambien & kesan bunyi> | Muzik: <jenis muzik & bila masuk/naik/hilang> | VFX: <kesan visual atau 'tiada'>",
    "Fikir sebagai pengarah filem/drama profesional: setiap babak mesti ada arahan shot, cahaya, lakonan, bunyi, muzik dan VFX yang sesuai dengan emosi babak itu, dan bersambung lancar dengan babak sebelum dan selepas.",
    `Dialog mesti pendek (muat dalam ${sec} saat, maksimum ${sec >= 20 ? "4–5" : "2–3"} ayat setiap babak), dalam bahasa yang saya pilih, dan menggerakkan cerita.`,
    sec >= 20 ? `Setiap babak ${sec} saat — huraikan 2–3 shot berturut-turut dalam babak itu supaya tidak statik.` : "",
    "BABAK 2: ...",
    "WATAK: <rupa tetap setiap watak: nama, umur, rambut, pakaian>",
    "Saya akan tampal hasil ini di https://director.rgvidpro.com/filem (butang Tampal rancangan).",
  ].filter((x) => x !== "").join("\n");
}

// ===== Soal jawab cerita =====
export type QType = "text" | "chips";
export interface Question { key: string; label: string; hint?: string; required?: boolean; type: QType; options?: string[] }

export const QUESTIONS: Question[] = [
  { key: "idea", label: "Ringkasan / idea cerita (sehingga 5000 patah perkataan)", type: "text", required: true, hint: "Cth: lelaki miskin ditolak kekasih, cuba merompak tapi tersalah rumah bekas kekasihnya. Boleh tampal cerita penuh sehingga 5000 patah perkataan." },
  { key: "genre", label: "Genre / rasa filem", type: "chips", required: true, options: ["Drama", "Romantik", "Komedi", "Thriller", "Aksi", "Seram", "Inspirasi", "Keluarga"] },
  { key: "protag", label: "Watak utama (nama, umur, rupa, pakaian, sifat)", type: "text", required: true, hint: "Cth: Amir, 28 tahun, kurus, rambut pendek, baju-T kelabu lusuh, pendiam tapi nekad" },
  { key: "support", label: "Watak lain (pilihan)", type: "text", hint: "Cth: Aina, 26 tahun, bertudung krim, baju kurung biru — bekas kekasih Amir" },
  { key: "setting", label: "Lokasi utama dan tempat lain", type: "text", required: true, hint: "Cth: flat kos rendah di KL, kedai mamak, banglo mewah di Damansara" },
  { key: "time", label: "Masa cerita berlaku", type: "chips", options: ["Siang", "Senja", "Malam", "Campur siang & malam"] },
  { key: "opening", label: "Bagaimana cerita bermula? (babak pertama)", type: "text", required: true, hint: "Cth: Amir melamar Aina di taman tetapi ditolak kerana dia tidak berduit" },
  { key: "conflict", label: "Apa masalah / konflik utama?", type: "text", required: true, hint: "Cth: Amir kecewa, dibuang kerja, terdesak dan merancang merompak" },
  { key: "twist", label: "Ada kejutan / twist? (pilihan)", type: "text", hint: "Cth: rumah yang dirompak rupanya rumah Aina" },
  { key: "climax", label: "Apa berlaku di kemuncak?", type: "text", required: true, hint: "Cth: Aina pulang dan bersemuka dengan Amir yang bertopeng" },
  { key: "ending", label: "Jenis pengakhiran", type: "chips", required: true, options: ["Gembira", "Sedih", "Tergantung", "Pengajaran"] },
  { key: "endingDetail", label: "Apa berlaku di akhir? (pilihan)", type: "text", hint: "Cth: Amir menyerah diri, Aina menangis melihat dia dibawa polis" },
  { key: "message", label: "Perasaan / mesej untuk penonton (pilihan)", type: "text", hint: "Cth: wang bukan segalanya; keputusan terdesak memusnahkan" },
  { key: "music", label: "Muzik latar", type: "chips", options: ["Ikut genre (auto)", "Tiada muzik", "Piano & strings sedih", "Orkestra sinematik", "Tradisional Melayu", "Moden / elektronik"] },
  { key: "dialog", label: "Dialog / suara dalam filem", type: "chips", options: ["Tiada dialog (bunyi & muzik sahaja)", "Dialog watak", "Naratif suara latar", "Dialog + naratif"] },
  { key: "voiceLang", label: "Bahasa dialog / naratif", type: "chips", options: ["Bahasa Melayu", "English", "Campur Melayu-English"] },
  { key: "transition", label: "Gaya peralihan antara babak", type: "chips", options: ["Kamera bersambung", "Potongan lancar", "Fade perlahan", "Match cut", "Masa berlalu"] },
];

// Jika idea sudah cerita penuh (≥150 patah perkataan), soalan jalan cerita jadi pilihan
const PLOT_KEYS = ["opening", "conflict", "climax", "ending"];
export const isFullStory = (a: Partial<Record<string, string>>) => wordCount(a.idea || "") >= LONG_STORY_WORDS;
export const isLongStory = (a: Partial<Record<string, string>>) => wordCount(a.idea || "") >= SKIP_QUESTIONS_WORDS;
export const missingRequired = (a: Partial<Record<string, string>>) =>
  isLongStory(a) ? [] : QUESTIONS.filter((q) => q.required && !(a[q.key] || "").trim() && !(isFullStory(a) && PLOT_KEYS.includes(q.key)));

const TRANSITIONS: Record<string, string> = {
  "Kamera bersambung": "kamera terus bergerak tanpa putus ke babak seterusnya",
  "Potongan lancar": "potongan terus yang lancar pada aksi yang sama",
  "Fade perlahan": "fade perlahan ke babak seterusnya",
  "Match cut": "match cut — bentuk atau gerakan yang sama menyambung ke babak seterusnya",
  "Masa berlalu": "peralihan masa berlalu (cahaya berubah, jam bergerak) ke babak seterusnya",
};

const firstName = (s: string) => (s.split(/[,—\-–(]/)[0] || "").trim().split(/\s+/).slice(0, 2).join(" ") || "watak utama";

// Struktur 3 babak: 7 rentak cerita, setiap rentak dapat sekurang-kurangnya 1 babak
const BEAT_SHOTS = ["Shot luas:", "Shot sederhana mengikut aksi:", "Shot dekat pada wajah dan emosi:", "Reaksi watak:"];

export function planFromAnswers(a: Partial<Record<string, string>>, n: number): string[] {
  const t = (k: string) => (a[k] || "").trim();
  // Cerita penuh ditampal: pecahkan cerita itu sendiri ikut susunan asal
  if (isFullStory(a)) return splitStory(t("idea"), n);
  const name = firstName(t("protag"));
  const sup = t("support") ? firstName(t("support")) : "";
  const when = t("time") ? ` (${t("time").toLowerCase()})` : "";
  const beats = [
    { w: 1, text: `Pembukaan${when}: ${t("opening") || t("idea")}. Shot luas memperkenalkan suasana, kemudian perkenalkan ${name}.` },
    { w: 1.5, text: `Perkenalan: kehidupan ${name}${sup ? ` dan hubungannya dengan ${sup}` : ""}; tunjukkan apa yang ${name} mahukan dan rasakan.` },
    { w: 2, text: `Konflik bermula: ${t("conflict") || t("idea")}.` },
    { w: 1.5, text: t("twist") ? `Kejutan: ${t("twist")}.` : `Konflik bertambah buruk untuk ${name}: ${t("conflict")}.` },
    { w: 1.5, text: `Akibat: ${name} bertindak balas${t("twist") ? " terhadap kejutan itu" : ""}; ketegangan memuncak, emosi ${t("genre") ? t("genre").toLowerCase() : "kuat"}.` },
    { w: 2, text: `Kemuncak: ${t("climax") || t("conflict")}.` },
    { w: 1.5, text: `Pengakhiran ${t("ending") ? t("ending").toLowerCase() : ""}: ${t("endingDetail") || `penyelesaian kisah ${name}`}.${t("message") ? ` Perasaan akhir: ${t("message")}.` : ""}` },
  ];
  // pilih rentak bila babak sedikit
  const pick = n >= 7 ? [0, 1, 2, 3, 4, 5, 6] : n === 6 ? [0, 1, 2, 3, 5, 6] : n === 5 ? [0, 2, 3, 5, 6] : n === 4 ? [0, 2, 5, 6] : n === 3 ? [0, 2, 6] : [0, 6].slice(0, n);
  const B = pick.map((i) => beats[i]);
  const tw = B.reduce((x, b) => x + b.w, 0);
  const cnt = B.map((b) => Math.max(1, Math.floor((b.w / tw) * n)));
  while (cnt.reduce((x, y) => x + y, 0) < n) { const r = cnt.map((c, j) => c / B[j].w); cnt[r.indexOf(Math.min(...r))]++; }
  while (cnt.reduce((x, y) => x + y, 0) > n) { const k = cnt.indexOf(Math.max(...cnt)); cnt[k]--; }
  const tr = TRANSITIONS[t("transition")] || TRANSITIONS["Kamera bersambung"];
  const out: string[] = [];
  B.forEach((b, bi) => {
    for (let j = 0; j < cnt[bi]; j++) {
      const shot = cnt[bi] === 1 ? "" : BEAT_SHOTS[Math.min(BEAT_SHOTS.length - 1, Math.floor((j * BEAT_SHOTS.length) / cnt[bi]))] + " ";
      const lastOfBeat = j === cnt[bi] - 1;
      const isLast = bi === B.length - 1 && lastOfBeat;
      const link = isLast ? " Akhiri dengan fade ke hitam." : lastOfBeat ? ` | Peralihan: ${tr}.` : " | Peralihan: sambung terus ke shot seterusnya di tempat yang sama.";
      out.push(`${shot}${b.text}${link}`.replace(/\s+/g, " ").trim());
    }
  });
  return out.slice(0, n);
}

export const wantsDialog = (a: Partial<Record<string, string>>) => !!a.dialog && !/^Tiada/.test(a.dialog);
export const langOf = (a: Partial<Record<string, string>>) => a.voiceLang === "English" ? "English" : a.voiceLang?.startsWith("Campur") ? "Malay mixed with English (Manglish)" : "Malay (Bahasa Melayu)";

export function contextFromAnswers(a: Partial<Record<string, string>>) {
  const t = (k: string) => (a[k] || "").trim();
  return [t("genre") && `genre ${t("genre")}`, t("setting") && `setting ${t("setting")}`, t("time") && `time of day ${t("time")}`, t("message") && `theme ${t("message")}`].filter(Boolean).join("; ");
}
