// Perancang filem panjang (dikongsi browser & pelayan): pecah cerita kepada babak, bina prompt setiap babak.
import { directionPrompt, splitDirection, type Direction } from "./direction";
import { refRules, type Roles } from "./refs";

export const SCENE_SEC = 15; // panjang babak lalai (model yang had 15 saat)
export const LONG_SCENE_SEC = 30; // model yang sokong 30 saat (cth Seedance 2.5) — kurang sambungan, lebih lancar
export const SCENE_CHOICES = [15, 30];
export const MAX_MINUTES = 5;
export const STORY_MAX_WORDS = 5000; // ringkasan/cerita penuh sehingga 5000 patah perkataan
export const STORY_MAX_CHARS = 60000;
export const SCENE_TEXT_MAX = 6000; // aksara setiap babak (±900 patah perkataan) — babak terperinci dari Claude/ChatGPT muat penuh
export const SCENE_PROMPT_TEXT_MAX = 2500; // teks babak dalam prompt video (model video tak perlukan setiap ayat; dialog dihantar berasingan)
export const PASTE_MAX_WORDS = 20000; // jawapan penuh Claude/ChatGPT (babak + arahan pengarah)
export const PASTE_MAX_CHARS = 160000;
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
// Potong teks pada hujung ayat terdekat (tidak di tengah perkataan)
function fitTo(s: string, max: number) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.lastIndexOf("” "));
  return (end > max * 0.6 ? cut.slice(0, end + 1) : cut) + "…";
}
function fitScene(s: string) {
  if (s.length <= SCENE_TEXT_MAX) return s;
  const cut = s.slice(0, SCENE_TEXT_MAX - 1);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return (end > SCENE_TEXT_MAX * 0.6 ? cut.slice(0, end + 1) : cut) + "…";
}
export const MAX_SCENES = (MAX_MINUTES * 60) / SCENE_SEC; // 20

export const FILM_STYLES: Record<string, string> = {
  Cinematic: "cinematic photorealistic film, anamorphic lens, rich color grading, subtle film grain",
  "Malay TV Drama": "photorealistic Malaysian TV drama look, natural skin tones, warm practical lighting",
  "Phone Realistic": "authentic handheld smartphone footage, natural daylight, realistic texture",
  Anime: "high-quality 2D anime film, expressive characters, painterly backgrounds",
  "3D Pixar-like": "stylized 3D animated film, soft global illumination, appealing characters",
  "Black & White": "black and white film noir, high contrast lighting, deep shadows",
};

// Bila satu ayat perlu diregangkan kepada beberapa babak, setiap babak dapat sudut cerita berbeza
const SHOTS = [
  "Wide shot establishing the atmosphere and place:",
  "Close-up on the character's face and emotion:",
  "The main action happens:",
  "Character reaction and transition to the next scene:",
];

export const sceneCount = (minutes: number, sec = SCENE_SEC) => Math.max(1, Math.min(MAX_SCENES, Math.round((minutes * 60) / sec)));

// Pecah cerita ikut ayat ke dalam n babak; jika ayat kurang, isi ikut struktur cerita (pembukaan → klimaks → kesudahan)
// Dialog gaya novel: perenggan yang hanya mengandungi petikan ("…") tanpa nama penutur.
// Penutur = nama watak pertama dalam perenggan sebelumnya. Hasil: HAKIM: "…" (dikenali oleh extractDialog).
const QUOTE_ONLY = /^\s*["“][^"”]{1,600}["”]\s*$/;
export function characterNames(story: string): string[] {
  const counts = new Map<string, number>();
  for (const m of story.matchAll(/(?<![\p{L}'-])([A-Z][a-z][\p{L}'-]*)(?:\s+([A-Z][a-z][\p{L}'-]*))?/gu)) {
    // Bukan nama: kata ganti/peranan ("Isterinya", "Suaminya" — berakhir -nya), "Si", "Sang"
    for (const w of [m[1], m[2]]) if (w && !NOT_NAMES.has(w) && !TITLES.has(w) && !/nya$/i.test(w) && !/^(Si|Sang|Para|Kedua|Mereka)$/.test(w)) counts.set(w, (counts.get(w) || 0) + 1);
  }
  return [...counts].filter(([, c]) => c >= 2).map(([w]) => w);
}
const TITLES = new Set(["Cikgu", "Encik", "Puan", "Cik", "Tuan", "Datuk", "Dato", "Datin", "Tan", "Sri", "Haji", "Hajah", "Pak", "Mak", "Abang", "Kakak", "Adik", "Ustaz", "Ustazah", "Doktor", "Dr", "Mr", "Mrs", "Ms", "Miss", "Namun", "Walaupun", "Sekarang", "Semua", "Kasih", "Silap", "Babak", "Scene", "Ayah", "Abah", "Ibu", "Emak", "Mama", "Papa", "Bapa", "Kamu", "Saya", "Aku", "Anak", "Tamat", "The", "End"]);
export function attributeDialog(story: string): { text: string; found: number; named: number } {
  const names = characterNames(story);
  const paras = story.split(/\n\s*\n|\n/);
  let found = 0, named = 0, lastSpeaker = "";
  const out = paras.map((para, i) => {
    if (!QUOTE_ONLY.test(para)) return para;
    found++;
    let who = "";
    // 1) Watak Melayu kerap menyebut nama sendiri ("Hakim takut gagal", "Maafkan Hakim") — tetapi bukan nama yang dipanggil ("Hakim, jangan!")
    const q = para.trim().replace(/^["“]|["”]$/g, "");
    const self = names.filter((nm) => new RegExp(`(?<![\\p{L}])${nm}(?![\\p{L}])`, "u").test(q) && !new RegExp(`^${nm}\\s*[,!]|(?:kepada|untuk|dengan|pada)\\s+${nm}(?![\\p{L}])`, "u").test(q));
    if (self.length === 1) who = self[0];
    // 2) Jika tidak: nama watak pertama dalam perenggan naratif sebelumnya
    for (let j = i - 1; j >= 0 && !who; j--) {
      if (QUOTE_ONLY.test(paras[j]) || !paras[j].trim()) continue;
      const hits = names.map((nm) => ({ nm, at: paras[j].search(new RegExp(`(?<![\\p{L}])${nm}(?![\\p{L}])`, "u")) })).filter((h) => h.at >= 0).sort((a, b) => a.at - b.at);
      who = hits[0]?.nm || "";
      break;
    }
    // Dua petikan berturut-turut tanpa naratif di antara = penutur bergilir; jika tiada nama langsung, biar "CHARACTER"
    if (!who && lastSpeaker) who = lastSpeaker;
    if (who) { named++; lastSpeaker = who; }
    return `${(who || "CHARACTER").toUpperCase()}: ${para.trim()}`;
  });
  return { text: out.join("\n\n"), found, named };
}
// Pecah kepada ayat tanpa memotong di dalam petikan; dialog melekat pada ayat sebelumnya (babak yang sama)
function storyUnits(story: string): string[] {
  const raw = story.replace(/\s+/g, " ").split(/(?<=[.!?…”"])\s+/).map((x) => x.trim()).filter(Boolean);
  const units: string[] = [];
  let open = false;
  for (const r of raw) {
    if (open) units[units.length - 1] += " " + r; else units.push(r);
    const opens = (r.match(/“/g) || []).length, closes = (r.match(/”/g) || []).length, straight = (r.match(/"/g) || []).length;
    open = open ? !(closes > opens || straight % 2 === 1) : opens > closes || straight % 2 === 1;
  }
  // "HAKIM: “…”" → gabung dengan ayat sebelumnya supaya konteks dan dialog dalam babak yang sama
  const merged: string[] = [];
  for (const u of units) {
    if (/^[A-Z][A-Z' ]{1,24}:\s*["“]/.test(u) && merged.length) merged[merged.length - 1] += " " + u; else merged.push(u);
  }
  return merged;
}

export function splitStory(story: string, n: number): string[] {
  const sents = storyUnits(attributeDialog(story).text);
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
// Brief yang laman sediakan untuk Claude/ChatGPT (bukan jawapan mereka) — jangan dibaca sebagai babak
export function isBriefText(text: string) {
  return /short-film director & screenwriter for SWD Vid Pro|^\s*HOW TO WORK:|I will paste this result at https?:\/\/[^\s]*\/filem/im.test(text);
}
// Ambil cerita & watak dari dalam brief (bila user tertampal brief, bukan jawapan Claude)
export function storyFromBrief(text: string): { story: string; characters: string } {
  const story = (/My idea\/story:\s*([\s\S]*?)(?:\n\s*Characters:|\n\s*What I've told you|\n\s*HOW TO WORK:|$)/i.exec(text)?.[1] || "").trim();
  const characters = (/\n\s*Characters:\s*([\s\S]*?)(?:\n\s*What I've told you|\n\s*HOW TO WORK:|$)/i.exec(text)?.[1] || "").trim();
  return { story, characters };
}
export function parseScript(text: string): { scenes: string[]; lines: string[]; dirs: Partial<Direction>[] } {
  // Baris contoh format ("SCENE 1: <what happens, …>", "SCENE 2: ...") bukan babak sebenar
  const raw = parseScenes(text).filter((r) => !/<\s*what happens|^\s*\.{2,}\s*$|^\s*…\s*$/i.test(r));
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
    if (/^\s*[*#>-]*\s*(?:watak|characters?)\s*[*]*\s*[:\-–]/i.test(line)) { if (cur !== null) out.push(cur.trim()); cur = null; continue; }
    if (m) { if (cur !== null) out.push(cur.trim()); cur = m[1].replace(/\*+/g, "").trim(); }
    else if (cur !== null && line.trim()) cur += " " + line.trim();
  }
  if (cur !== null) out.push(cur.trim());
  return out.filter(Boolean).slice(0, MAX_SCENES);
}

// Garis masa shot ikut senarai shot pengarah (cth "wide → medium → close-up") supaya 30 s diisi kandungan baharu, bukan ulangan
export function shotTimeline(shots: string | undefined, sec: number): string {
  const list = (shots || "").split(/→|->|;/).map((x) => x.trim()).filter(Boolean).slice(0, 6);
  if (list.length < 2 || sec < 12) return "";
  const step = sec / list.length;
  return `Timeline: ${list.map((x, k) => `${Math.round(k * step)}–${Math.round((k + 1) * step)}s ${x}`).join("; ")}.`;
}
// Buang dialog (petikan) daripada konteks babak sebelum — jika tidak, model video menyebutnya semula
export const stripDialog = (t: string) => t.replace(/\b\p{Lu}[\p{Lu} .'-]{0,24}:\s*["“][^"”]*["”]/gu, "").replace(/["“][^"”]{2,}["”]/g, "").replace(/\s{2,}/g, " ").trim();
// Untuk prompt yang sudah disimpan: bersihkan bahagian "ALREADY HAPPENED …" sebelum "Scene action:"
export const cleanPrevInPrompt = (p: string) => p
  .replace(/(ALREADY HAPPENED[^:]*:)([\s\S]*?)(\s+Scene action:)/, (_m, a, b, c) => `${a} ${stripDialog(b)}${c}`)
  .replace(/(continues directly from the previous scene[^:]*:)([\s\S]*?)(\s+Scene action:)/, (_m, a, b, c) => `${a} ${stripDialog(b)}${c}`);
// Prompt untuk model yang ada had panjang: buang ringkasan babak lalu (jika panjang) dan pecahkan kepada baris
// supaya pemendekan memotong ayat penerangan yang panjang — bukan "Scene action" / dialog di hujung.
export function compactForModel(p: string, max = 5000): string {
  let out = p;
  if (out.length > max) out = out.replace(/ALREADY HAPPENED[^:]*:[\s\S]*?(?=\s+Scene action:)/, "This scene continues the story — do NOT replay any earlier events.")
    .replace(/This scene continues directly from the previous scene[^:]*:[\s\S]*?(?=\s+Scene action:)/, "This scene continues the story — do NOT replay any earlier events.");
  const lines = out.replace(/\s+(Scene action:|Spoken audio|Timeline:|NO REPETITION|Only [A-Z][A-Z ]+ speak|Recurring characters|IMPORTANT:|\(Descriptions)/g, "\n$1").split("\n");
  // Baris dilindungi (kandungan babak ini) — pendekkan baris lain dahulu (gaya, watak, arahan umum)
  const keep = (l: string) => /^(Scene action:|Spoken audio|Only [A-Z]|IMPORTANT:|This scene continues)/.test(l);
  for (let guard = 0; guard < 40 && lines.join("\n").length > max; guard++) {
    const over = lines.join("\n").length - max;
    let k = -1; lines.forEach((l, i) => { if (!keep(l) && l.length > 120 && (k < 0 || l.length > lines[k].length)) k = i; });
    if (k < 0) break;
    const target = Math.max(100, lines[k].length - over - 2), cut = lines[k].slice(0, target);
    const e = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "), cut.lastIndexOf(", "));
    lines[k] = (e > target * 0.5 ? cut.slice(0, e + 1) : cut).trimEnd() + "…";
  }
  return lines.join("\n");
}

// Siapa yang bercakap dalam babak ini (NAMA: "…") → hanya mereka boleh bersuara (cth panggilan telefon: sebelah lagi tidak didengar)
export function speakersRule(text: string): string {
  const who = [...new Set([...(text || "").matchAll(/\b(\p{Lu}[\p{Lu} .'-]{0,24}):\s*["“]/gu)].map((m) => m[1].trim()))];
  return who.length ? `Only ${who.join(" and ")} speak${who.length === 1 ? "s" : ""} in this scene — nobody else's voice is heard (on a phone call, the other side is NOT heard).` : "";
}
// Pakaian & peranan dikunci: model tidak boleh menukar baju watak antara babak, atau memakaikan seorang pelakon dengan peranan lain
export const WARDROBE_RULE = "WARDROBE & ROLE LOCK: each person wears the outfit given for them (in the character list or the scene text) — never swap to different clothes between scenes unless this scene's action explicitly describes changing; one face = one character = one role for the whole film (never give one actor's face to two different roles).";
// Elak glitch kolaj: model kadang-kadang meniru susunan gambar rujukan menjadi grid muka
export const SINGLE_FRAME = "Every frame is ONE single full-screen camera shot — never a split screen, grid, collage, picture-in-picture or multiple panels, and never show the reference photos themselves.";
// Long Film: babak seterusnya dirantai (tunggu + bingkai terakhir) jika ia berlaku di lokasi yang sama
export function sameLocation(prev: string, cur: string, places?: string[]): boolean {
  const names = (places || []).map((p) => p.trim()).filter((p) => p.length >= 3);
  if (!names.length) return true;
  const first = (t: string) => { const low = t.toLowerCase(); let best = -1, hit = ""; for (const n of names) { const k = low.indexOf(n.toLowerCase()); if (k >= 0 && (best < 0 || k < best)) { best = k; hit = n; } } return hit; };
  const a = first(prev), b = first(cur);
  return !a || !b || a === b;
}
export const NO_REPEAT = "NO REPETITION: speak ONLY this scene's own lines (never any line from earlier scenes); every spoken line is said exactly ONCE, in the order written — never repeat a line, a shot, a camera angle or an action. After the last line, fill the remaining time with NEW silent action, reactions and camera moves that move the story forward until the scene ends.";

export function scenePrompt(o: { style: string; character: string; scenes: string[]; i: number; refs: number; roles?: Roles; prev?: string; title?: string; context?: string; line?: string; lang?: string; sec?: number; dir?: Partial<Direction>; audio?: boolean }) {
  const sec = o.sec || SCENE_SEC;
  const n = o.scenes.length;
  const prev = o.i > 0 ? o.scenes[o.i - 1] : "";
  return [
    `${FILM_STYLES[o.style] || FILM_STYLES.Cinematic}. Short film${o.title ? ` "${o.title}"` : ""}, scene ${o.i + 1} of ${n}, ${sec} seconds.`,
    sec >= 20 ? `This ${sec}-second scene unfolds as 2–3 consecutive shots with natural cuts or camera moves (establishing → action → reaction), keeping the story moving the whole time.` : "",
    o.context?.trim() ? `Genre, mood and world of the film: ${o.context.trim()}.` : "",
    o.character.trim() ? `Recurring characters — keep their face, age, hair, body and clothing IDENTICAL in every scene: ${o.character.trim()}.` : "",
    o.roles && (o.roles.chars || o.roles.places) ? refRules(o.roles.chars, o.roles.places, false, o.roles.names, o.roles.placeNames) : o.refs ? "Match the people, products and places in the reference images exactly." : "",
    o.roles?.chars || o.character.trim() ? "Every character keeps the same face, outfit and accessories in this scene as in all other scenes." : "",
    o.roles?.chars || o.character.trim() ? WARDROBE_RULE : "",
    o.prev != null
      ? (o.prev.trim() ? `ALREADY HAPPENED (do NOT show these actions again and do NOT speak any of their dialogue — continue from where they left off): ${(() => { const c = stripDialog(o.prev); return c.length > 900 ? "…" + c.slice(-900) : c; })()}` : "This is the opening of the film.")
      : prev ? `This scene continues directly from the previous scene (do NOT speak its dialogue again): ${(() => { const c = stripDialog(prev); return c.length > 500 ? c.slice(0, 500) + "…" : c; })()}` : "This is the opening scene.",
    `Scene action: ${o.scenes[o.i].length > SCENE_PROMPT_TEXT_MAX ? fitTo(o.scenes[o.i], SCENE_PROMPT_TEXT_MAX) : o.scenes[o.i]}`,
    directionPrompt(o.dir, o.audio !== false),
    sec >= 12 ? shotTimeline(o.dir?.shots, sec) : "",
    sec >= 12 ? NO_REPEAT : "",
    o.line?.trim() ? `Spoken audio in ${o.lang || "the same language the lines are written in"} — say these lines exactly, natural voices, lips in sync for on-screen characters, a narrator line is an off-screen voice-over: ${o.line.trim()}` : "",
    `(Descriptions may be written in Malay.) ${o.dir?.shots?.trim() ? "Follow the shot list in order with motivated cuts and camera moves" : "Smooth continuous camera movement"}, consistent lighting, wardrobe and location continuity with the previous scene. ${SINGLE_FRAME} No on-screen text, subtitles, logos or watermarks.`,
  ].filter(Boolean).join(" ");
}

export function claudeBrief(o: { title: string; story: string; character: string; minutes: number; style: string; answers?: Partial<Record<string, string>>; sec?: number; voice?: boolean }) {
  const sec = o.sec || SCENE_SEC;
  const n = sceneCount(o.minutes, sec);
  // Panjang penerangan setiap babak: 30 s ≈ 450 patah perkataan, 15 s ≈ 225 (muat dalam SCENE_TEXT_MAX)
  const perSceneWords = sec >= 30 ? "400–500" : sec >= 20 ? "300–350" : "200–250";
  const totalWords = n * (sec >= 30 ? 450 : sec >= 20 ? 325 : 225);
  const maxSceneWords = Math.floor(SCENE_TEXT_MAX / 6.5);
  const a = o.answers || {};
  const known = QUESTIONS.map((q) => `- ${q.label}: ${q.key === "idea" && (a.idea || "").trim() && (a.idea || "").trim() === o.story.trim() ? "(see story above)" : (a[q.key] || "").trim() || "(NOT ANSWERED YET)"}`);
  return [
    "You are a short-film director & screenwriter for SWD Vid Pro.",
    `Title: ${o.title || "(suggest one)"}. Length: ${o.minutes} minute(s) = ${n} scenes × ${sec} seconds. Visual style: ${o.style}.`,
    o.story ? `My idea/story: ${o.story}` : "",
    o.character ? `Characters: ${o.character}` : "",
    "",
    "What I've told you so far:",
    ...known,
    "",
    "HOW TO WORK:",
    "1. Interview me first. Ask ONE question at a time for every item marked (NOT ANSWERED YET) above, plus anything else you need for a well-structured plot (character motivation, cause and effect, relationships between characters, how the character changes by the end, whether I want character dialogue or voice-over narration and in which language). Give 2–3 suggested options for each question so it's easy to answer.",
    "2. Once everything is clear, summarise the story in 5 lines (opening, conflict, twist, climax, ending) and ask me to confirm.",
    `3. Then write EXACTLY ${n} scenes following a 3-act structure (setup ~25%, conflict & twist ~50%, climax & resolution ~25%). Every scene must follow directly from the previous one (clear cause and effect). Use only a few fixed locations (1–3 is best, never more than 6) and list them under LOCATIONS — I will upload one photo of each, so every scene must take place in one of those listed places, named exactly as in the list, using the furniture and props in it. Keep each character's face, outfit and accessories exactly the same in every scene, and in EVERY scene description name what each visible character is wearing (the same as the scene before, unless the story changes it on screen). One character = one role: never let one person appear as two different characters. State the time, character action, emotion, camera movement, and end with how it transitions to the next scene.`,
    `LENGTH: write each scene in DETAIL — about ${perSceneWords} words of scene description per scene (≈${totalWords.toLocaleString("en-US")} words for the whole plan, never more than ${maxSceneWords} words in one scene). Describe moment by moment what each character does, their facial expressions and body language, the setting and props, the weather and light, and what the audience sees and hears, so a video AI can film it exactly. Do NOT summarise in one line.`,
    "Write the whole plan in your reply; if it is too long, stop after a complete scene and continue from the next SCENE number when I say \"continue\".",
    "FORMAT: start every scene with \"SCENE <number>:\" on a new line (the description may run over several lines), then the fields separated by \" | \":",
    "SCENE 1: <detailed description: what happens, who, where, when> | Transition: <how it connects to scene 2> | Dialogue: <NAME: \"line\" ; NARRATOR: \"line\"> (write 'Dialogue: -' if the scene has no speech) | Shot: <2–3 consecutive shots: shot size, camera angle & movement, e.g. wide drone descending → medium dolly-in → close-up> | Lighting: <light source, mood & colour palette> | Acting: <emotion, body language, blocking> | SFX: <ambience & sound effects> | Music: <music type & when it enters/rises/fades> | VFX: <visual effects or 'none'>",
    "Think like a professional film/drama director: every scene must have shot, lighting, acting, sound, music and VFX directions that fit its emotion, and flow smoothly from the scene before and into the scene after.",
    o.voice
      // SWD Voice: dialog lebih padat supaya setiap shot 5–8 s tidak kosong; satu penutur satu ayat (dipecah kepada shot sendiri)
      ? `DIALOGUE (voiced by SWD Voice and lip-synced shot by shot): write enough speech that no shot feels empty or silent — about ${Math.max(2, Math.round(sec / 6.5))} lines per ${sec}-second scene, each line 12–16 words (one 5–8 second shot). ONE speaker per line, never two characters in one line; when two characters talk, alternate their lines separated by " ; " (e.g. AINA: "…" ; HAFIZ: "…") — each line becomes its own shot. A narrator line can fill a scene where nobody talks. In the language I choose, and every line must move the story forward.`
      : `Dialogue must be short (fits in ${sec} seconds, max ${sec >= 20 ? "4–5" : "2–3"} lines per scene), in the language I choose, and must move the story forward.`,
    sec >= 20 ? `Each scene is ${sec} seconds — describe 2–3 consecutive shots within the scene so it isn't static.` : "",
    "SCENE 2: ...",
    "CHARACTERS: (one per line, every character who appears on screen; use exactly these names in every scene and dialogue)",
    "AINA — <age, face, hair or hijab, exact outfit with colours, shoes, accessories>",
    "HAFIZ — <...>",
    "LOCATIONS: (one per line, every place used in the scenes)",
    "Living room — <type of place, layout, furniture, props, colours, time of day>",
    "COPY-READY OUTPUT: when you write the final plan, put it inside ONE code block (``` … ```) labelled \"SCENE PLAN\" — all SCENE lines, then CHARACTERS and LOCATIONS — so I can press the Copy button. Put ONLY the plan inside the code block (no explanations or markdown like ** inside it). Above the block write: \"Copy this whole block into Director → Paste plan\".",
    "If the plan is too long for one reply, put each part in its own code block labelled \"SCENE PLAN (part 1)\", \"SCENE PLAN (part 2)\"… and tell me to paste all parts one after another into the same Paste plan box.",
    "After the plan, also give the CHARACTERS and LOCATIONS lines again in a separate code block labelled \"CAST\", with the heading \"Copy this into Director → Paste the CHARACTERS & LOCATIONS list (only if the photo slots are empty)\".",
    "I will paste this result at https://director.rgvidpro.com/filem (Paste plan button).",
  ].filter((x) => x !== "").join("\n");
}

// ===== Soal jawab cerita =====
export type QType = "text" | "chips";
export interface Question { key: string; label: string; hint?: string; required?: boolean; type: QType; options?: string[] }

export const QUESTIONS: Question[] = [
  { key: "idea", label: "Story summary / idea (up to 5000 words)", type: "text", required: true, hint: "E.g. a poor man rejected by his girlfriend tries a robbery but breaks into his ex-girlfriend's house by mistake. You can paste a full story of up to 5000 words." },
  { key: "genre", label: "Genre / feel of the film", type: "chips", required: true, options: ["Drama", "Romance", "Comedy", "Thriller", "Action", "Horror", "Inspirational", "Family"] },
  { key: "protag", label: "Main character (name, age, look, clothing, personality)", type: "text", required: true, hint: "E.g. Amir, 28, thin, short hair, faded grey T-shirt, quiet but determined" },
  { key: "support", label: "Other characters (optional)", type: "text", hint: "E.g. Aina, 26, cream headscarf, blue baju kurung — Amir's ex-girlfriend" },
  { key: "setting", label: "Main location and other places", type: "text", required: true, hint: "E.g. low-cost flat in KL, mamak restaurant, luxury bungalow in Damansara" },
  { key: "time", label: "Time of day", type: "chips", options: ["Day", "Dusk", "Night", "Mixed day & night"] },
  { key: "opening", label: "How does the story begin? (first scene)", type: "text", required: true, hint: "E.g. Amir proposes to Aina in a park but she turns him down because he has no money" },
  { key: "conflict", label: "What is the main problem / conflict?", type: "text", required: true, hint: "E.g. Amir is heartbroken, loses his job, gets desperate and plans a robbery" },
  { key: "twist", label: "Any surprise / twist? (optional)", type: "text", hint: "E.g. the house he robs turns out to be Aina's" },
  { key: "climax", label: "What happens at the climax?", type: "text", required: true, hint: "E.g. Aina comes home and confronts the masked Amir" },
  { key: "ending", label: "Type of ending", type: "chips", required: true, options: ["Happy", "Sad", "Open-ended", "Moral lesson"] },
  { key: "endingDetail", label: "What happens at the end? (optional)", type: "text", hint: "E.g. Amir turns himself in, Aina cries as police take him away" },
  { key: "message", label: "Feeling / message for the audience (optional)", type: "text", hint: "E.g. money isn't everything; desperate decisions destroy" },
  { key: "music", label: "Background music", type: "chips", options: ["Match genre (auto)", "No music", "Sad piano & strings", "Cinematic orchestra", "Traditional Malay", "Modern / electronic"] },
  { key: "dialog", label: "Dialogue / voice in the film", type: "chips", options: ["No dialogue (sound & music only)", "Character dialogue", "Voice-over narration", "Dialogue + narration"] },
  { key: "voiceLang", label: "Dialogue / narration language", type: "chips", options: ["Malay", "English", "Mixed Malay-English"] },
  { key: "transition", label: "Transition style between scenes", type: "chips", options: ["Continuous camera", "Smooth cut", "Slow fade", "Match cut", "Time passing"] },
];

// Jika idea sudah cerita penuh (≥150 patah perkataan), soalan jalan cerita jadi pilihan
const PLOT_KEYS = ["opening", "conflict", "climax", "ending"];
export const isFullStory = (a: Partial<Record<string, string>>) => wordCount(a.idea || "") >= LONG_STORY_WORDS;
export const isLongStory = (a: Partial<Record<string, string>>) => wordCount(a.idea || "") >= SKIP_QUESTIONS_WORDS;
export const missingRequired = (a: Partial<Record<string, string>>) =>
  isLongStory(a) ? [] : QUESTIONS.filter((q) => q.required && !(a[q.key] || "").trim() && !(isFullStory(a) && PLOT_KEYS.includes(q.key)));

const TRANSITIONS: Record<string, string> = {
  "Continuous camera": "the camera keeps moving without a cut into the next scene",
  "Smooth cut": "a smooth straight cut on the same action",
  "Slow fade": "a slow fade into the next scene",
  "Match cut": "match cut — the same shape or movement links to the next scene",
  "Time passing": "a time-passing transition (light changes, clock moves) into the next scene",
};

const firstName = (s: string) => (s.split(/[,—\-–(]/)[0] || "").trim().split(/\s+/).slice(0, 2).join(" ") || "the main character";

// Struktur 3 babak: 7 rentak cerita, setiap rentak dapat sekurang-kurangnya 1 babak
const BEAT_SHOTS = ["Wide shot:", "Medium shot following the action:", "Close-up on face and emotion:", "Character reaction:"];

export function planFromAnswers(a: Partial<Record<string, string>>, n: number): string[] {
  const t = (k: string) => (a[k] || "").trim();
  // Cerita penuh ditampal: pecahkan cerita itu sendiri ikut susunan asal
  if (isFullStory(a)) return splitStory(t("idea"), n);
  const name = firstName(t("protag"));
  const sup = t("support") ? firstName(t("support")) : "";
  const when = t("time") ? ` (${t("time").toLowerCase()})` : "";
  const beats = [
    { w: 1, text: `Opening${when}: ${t("opening") || t("idea")}. A wide shot establishes the atmosphere, then introduces ${name}.` },
    { w: 1.5, text: `Introduction: ${name}'s life${sup ? ` and relationship with ${sup}` : ""}; show what ${name} wants and feels.` },
    { w: 2, text: `The conflict begins: ${t("conflict") || t("idea")}.` },
    { w: 1.5, text: t("twist") ? `Twist: ${t("twist")}.` : `The conflict gets worse for ${name}: ${t("conflict")}.` },
    { w: 1.5, text: `Consequence: ${name} reacts${t("twist") ? " to the twist" : ""}; tension peaks, ${t("genre") ? t("genre").toLowerCase() : "strong"} emotions.` },
    { w: 2, text: `Climax: ${t("climax") || t("conflict")}.` },
    { w: 1.5, text: `${t("ending") ? t("ending") + " ending" : "Ending"}: ${t("endingDetail") || `the resolution of ${name}'s story`}.${t("message") ? ` Final feeling: ${t("message")}.` : ""}` },
  ];
  // pilih rentak bila babak sedikit
  const pick = n >= 7 ? [0, 1, 2, 3, 4, 5, 6] : n === 6 ? [0, 1, 2, 3, 5, 6] : n === 5 ? [0, 2, 3, 5, 6] : n === 4 ? [0, 2, 5, 6] : n === 3 ? [0, 2, 6] : [0, 6].slice(0, n);
  const B = pick.map((i) => beats[i]);
  const tw = B.reduce((x, b) => x + b.w, 0);
  const cnt = B.map((b) => Math.max(1, Math.floor((b.w / tw) * n)));
  while (cnt.reduce((x, y) => x + y, 0) < n) { const r = cnt.map((c, j) => c / B[j].w); cnt[r.indexOf(Math.min(...r))]++; }
  while (cnt.reduce((x, y) => x + y, 0) > n) { const k = cnt.indexOf(Math.max(...cnt)); cnt[k]--; }
  const tr = TRANSITIONS[t("transition")] || TRANSITIONS["Continuous camera"];
  const out: string[] = [];
  B.forEach((b, bi) => {
    for (let j = 0; j < cnt[bi]; j++) {
      const shot = cnt[bi] === 1 ? "" : BEAT_SHOTS[Math.min(BEAT_SHOTS.length - 1, Math.floor((j * BEAT_SHOTS.length) / cnt[bi]))] + " ";
      const lastOfBeat = j === cnt[bi] - 1;
      const isLast = bi === B.length - 1 && lastOfBeat;
      const link = isLast ? " End with a fade to black." : lastOfBeat ? ` | Transition: ${tr}.` : " | Transition: continue straight into the next shot in the same place.";
      out.push(`${shot}${b.text}${link}`.replace(/\s+/g, " ").trim());
    }
  });
  return out.slice(0, n);
}

export const wantsDialog = (a: Partial<Record<string, string>>) => !!a.dialog && !/^No dialogue/.test(a.dialog);
export const langOf = (a: Partial<Record<string, string>>) => a.voiceLang === "English" ? "English" : a.voiceLang === "Malay" ? "Malay (Bahasa Melayu)" : a.voiceLang?.startsWith("Mixed") ? "Malay mixed with English (Manglish)" : "the same language the lines are written in";

export function contextFromAnswers(a: Partial<Record<string, string>>) {
  const t = (k: string) => (a[k] || "").trim();
  return [t("genre") && `genre ${t("genre")}`, t("setting") && `setting ${t("setting")}`, t("time") && `time of day ${t("time")}`, t("message") && `theme ${t("message")}`].filter(Boolean).join("; ");
}

// Ambil dialog "NAMA: \"ayat\"" daripada teks babak bila medan dialog kosong, dan muatkan dalam masa babak (~2.2 patah perkataan/saat)
// Juga faham prosa biasa: Hafiz berkata perlahan: "…" / Mak Jah …, lalu berkata: "…" / "…," kata Aina.
const NOT_NAMES = new Set(["Dia", "Ia", "Mereka", "Kami", "Kita", "Lalu", "Kemudian", "Selepas", "Sebelum", "Pada", "Di", "Ke", "Dari", "Dengan", "Sambil", "Seorang", "Sebuah", "Satu", "Tiba", "Akhirnya", "Apabila", "Bila", "Ketika", "Semasa", "Tetapi", "Namun", "Dan", "Lampu", "Pintu",
  "He", "She", "They", "We", "I", "It", "The", "A", "An", "Then", "When", "After", "Before", "Suddenly", "Finally", "But", "And", "In", "At", "On", "With", "While"]);
function speakerOf(before: string): string {
  // ayat semasa sahaja (sebelum tanda petik)
  const sent = before.split(/[.!?…\n]\s+|["”]\s*/).pop() || "";
  const runs = sent.match(/(?:^|[\s,(])((?:[A-Z][\p{L}'-]*)(?:\s+[A-Z][\p{L}'-]*){0,2})/gu) || [];
  for (const r of runs) {
    const words = r.replace(/^[\s,(]+/, "").split(/\s+/);
    while (words.length && NOT_NAMES.has(words[0])) words.shift();
    if (words.length) return words.join(" ");
  }
  return "";
}
export function extractDialog(text: string, sec: number): string {
  const out: string[] = []; let words = 0; const budget = Math.max(8, Math.floor(sec * 2.2) - 4);
  const push = (who: string, said: string) => {
    said = said.trim().replace(/[,，]$/, "");
    if (!said) return true;
    const w = said.split(/\s+/).length;
    if (words + w > budget) return out.length === 0; // ayat pertama terlalu panjang → cuba seterusnya
    out.push(`${who ? who.toUpperCase() : "CHARACTER"}: "${said}"`); words += w; return true;
  };
  // 1) NAMA: "ayat"  2) …berkata/kata/said…: "ayat"  3) "ayat," kata Nama
  const re = /(?:([A-Z][A-Z' ]{1,24})\s*:\s*|:\s*)["“]([^"”]{1,300})["”](?:[\s,]*(?:kata|ujar|jawab|bisik|tanya|said|says|asked|replied|whispered)\s+([A-Z][\p{L}'-]*(?:\s+[A-Z][\p{L}'-]*)?))?|["“]([^"”]{1,300})["”][\s,]*(?:kata|ujar|jawab|bisik|tanya|said|says|asked|replied|whispered)\s+([A-Z][\p{L}'-]*(?:\s+[A-Z][\p{L}'-]*)?)/gu;
  for (let m; (m = re.exec(text)); ) {
    const said = m[2] ?? m[4];
    const who = (m[1] || m[3] || m[5] || (m[2] != null ? speakerOf(text.slice(0, m.index)) : "")).trim();
    if (!push(who, said)) break;
  }
  return out.join(" ; ");
}
