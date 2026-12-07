// ===== AI Director: perancang shot dinamik berasaskan audio sebenar (Seed / SWD Voice) =====
// Unit asas 5 saat. Durasi babak ikut kandungan cerita (bukan sama rata), durasi shot dialog ikut panjang
// suara SEBENAR yang dirakam, dialog > 15 s dipecah pada jeda semula jadi kepada klip bersambung.
// Fungsi di sini tulen (tiada I/O) supaya boleh diuji.

export const UNIT = 5;
export const CLIP_MAX = 15; // had model video & had rujukan audio Seedance
export const CLIP_MIN = 4;
const ceilU = (x: number) => Math.max(UNIT, Math.ceil((x - 1e-6) / UNIT) * UNIT);

export type ShotKind = "est" | "line" | "cont" | "react" | "action";

// Berat babak: babak dengan lebih banyak dialog & aksi diberi masa lebih
export function sceneWeights(texts: string[], dialogWords: number[]): number[] {
  return texts.map((t, i) => 1 + Math.min(2, (t || "").split(/\s+/).filter(Boolean).length / 150) + Math.min(3, (dialogWords[i] || 0) / 25));
}

// Sasaran setiap babak: gandaan 5 saat, jumlahnya = sasaran filem
export function sceneTargets(total: number, weights: number[]): number[] {
  const units = Math.max(weights.length, Math.round(total / UNIT));
  const W = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (w / W) * units);
  const out = raw.map((r) => Math.max(1, Math.floor(r)));
  let left = units - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k][1]]++;
  while (left < 0) { const i = out.indexOf(Math.max(...out)); out[i]--; left++; }
  return out.map((u) => u * UNIT);
}

export interface Measured {
  scene: number; who: string; line: string;
  end: number;                       // saat suara terakhir tamat dalam fail audio
  pauses: [number, number][];        // jeda (senyap) dalam fail audio
  hasAudio: boolean;
}
export interface Piece { from: number; to: number; sec: number; cutMidWord?: boolean }

// Pecah satu ayat kepada klip ≤ 15 s pada jeda semula jadi; klip terakhir dibundarkan ke unit 5 s
export function cutTurn(m: Measured): Piece[] {
  const L = m.end + 0.5;
  if (L <= CLIP_MAX) return [{ from: 0, to: Math.min(L, CLIP_MAX), sec: Math.min(CLIP_MAX, ceilU(L)) }];
  const out: Piece[] = [];
  let pos = 0;
  while (L - pos > CLIP_MAX) {
    const k = Math.ceil((L - pos) / CLIP_MAX), ideal = pos + (L - pos) / k;
    const mids = m.pauses.map(([a, b]) => (a + b) / 2).filter((t) => t > pos + CLIP_MIN && t < pos + CLIP_MAX - 0.3);
    const best = mids.sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
    const cut = best ?? pos + CLIP_MAX - 0.3;
    out.push({ from: pos, to: cut, sec: Math.min(CLIP_MAX, Math.max(CLIP_MIN, Math.ceil(cut - pos + 0.15))), cutMidWord: best == null });
    pos = cut;
  }
  out.push({ from: pos, to: L, sec: Math.min(CLIP_MAX, ceilU(L - pos)) });
  return out;
}

export interface ShotSpec {
  kind: ShotKind; scene: number; sec: number;
  who?: string; line?: string; listener?: string;
  turn?: number; from?: number; to?: number; // segmen audio (untuk line / cont)
  piece?: number; pieces?: number;
}

// Pecah masa tanpa dialog kepada shot ≤ 15 s (unit 5)
function actionChunks(b: number): number[] {
  const out: number[] = [];
  while (b > 0) { const n = Math.ceil(b / CLIP_MAX); const c = Math.min(CLIP_MAX, ceilU(b / n)); out.push(c); b -= c; }
  return out;
}

export function allocate(targets: number[], turns: Measured[]): { shots: ShotSpec[]; total: number; target: number; dialogue: number; notes: string[] } {
  const S = targets.length, target = targets.reduce((a, b) => a + b, 0);
  const cuts = turns.map(cutTurn);
  const D = Array.from({ length: S }, (_, s) => turns.reduce((a, t, k) => a + (t.scene === s ? cuts[k].reduce((x, p) => x + p.sec, 0) : 0), 0));
  const dialogue = D.reduce((a, b) => a + b, 0);
  // Masa tanpa dialog: diagih semula antara babak (babak yang dialognya melebihi sasaran "meminjam" dari babak lain)
  const R = Math.max(0, target - dialogue);
  const spare = targets.map((t, s) => Math.max(0, t - D[s]));
  const SP = spare.reduce((a, b) => a + b, 0);
  const B = spare.map((x) => (SP > 0 ? Math.floor(((x * Math.min(1, R / SP)) + 1e-6) / UNIT) * UNIT : 0));
  let left = R - B.reduce((a, b) => a + b, 0);
  const order = spare.map((x, s) => [x - B[s], s] as const).sort((a, b) => b[0] - a[0]);
  for (const [, s] of order) if (left >= UNIT && B[s] < spare[s]) { B[s] += UNIT; left -= UNIT; }
  // Babak tanpa dialog mesti ada sekurang-kurangnya satu shot
  for (let s = 0; s < S; s++) if (!D[s] && !B[s]) B[s] = UNIT;

  const shots: ShotSpec[] = [];
  for (let s = 0; s < S; s++) {
    const tk = turns.map((t, k) => k).filter((k) => turns[k].scene === s);
    let b = B[s];
    if (!tk.length) { for (const c of actionChunks(b)) shots.push({ kind: "action", scene: s, sec: c }); continue; }
    const cast = [...new Set(tk.map((k) => turns[k].who).filter((w) => w && !/NARRAT|NARAT/i.test(w)))];
    // 1) shot pembuka babak  2) reaksi pendengar sebelum dia membalas  3) pembuka lebih panjang  4) reaksi penutup
    let est = 0;
    if (b >= UNIT) { est = UNIT; b -= UNIT; }
    const react = new Set<number>();
    for (let j = 0; j < tk.length - 1 && b >= UNIT; j++) {
      const a = turns[tk[j]], n = turns[tk[j + 1]];
      if (a.who !== n.who && n.who && !/NARRAT|NARAT/i.test(n.who)) { react.add(j); b -= UNIT; }
    }
    if (est && b >= UNIT) { est += UNIT; b -= UNIT; }
    let closing = false;
    if (b >= UNIT && cast.length) { closing = true; b -= UNIT; }
    if (est) shots.push({ kind: "est", scene: s, sec: est });
    tk.forEach((k, j) => {
      const t = turns[k];
      cuts[k].forEach((p, q) => shots.push({ kind: q ? "cont" : "line", scene: s, sec: p.sec, who: t.who, line: t.line, turn: k, from: p.from, to: p.to, piece: q, pieces: cuts[k].length }));
      if (react.has(j)) shots.push({ kind: "react", scene: s, sec: UNIT, who: t.who, listener: turns[tk[j + 1]].who });
    });
    const lastWho = turns[tk[tk.length - 1]].who;
    if (closing) shots.push({ kind: "react", scene: s, sec: UNIT, who: lastWho, listener: cast.find((c) => c !== lastWho) || cast[0] });
    for (const c of actionChunks(b)) shots.push({ kind: "action", scene: s, sec: c });
  }
  const total = shots.reduce((a, x) => a + x.sec, 0);
  const notes: string[] = [];
  const mm = (x: number) => { const r = Math.round(x); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; };
  if (dialogue > target) notes.push(`The recorded dialogue alone needs ${mm(dialogue)}, longer than the ${mm(target)} target, so the film is ${mm(total)}. Dialogue was not cut or sped up — shorten the script if the film must be exactly ${mm(target)}.`);
  else if (Math.abs(total - target) > UNIT) notes.push(`Film length ${mm(total)} (target ${mm(target)}).`);
  const long = turns.filter((_, k) => cuts[k].length > 1).length;
  if (long) notes.push(`${long} long line(s) continue across ${cuts.reduce((a, c) => a + (c.length > 1 ? c.length : 0), 0)} connected clips, cut at natural pauses.`);
  if (cuts.some((c) => c.some((p) => p.cutMidWord))) notes.push(`A very long sentence had no pause, so it was cut at 15 s — consider splitting it into shorter sentences.`);
  return { shots, total, target, dialogue, notes };
}

// Anggaran tempoh rakaman yang diminta daripada Seed (longgar supaya ayat tidak dipotong)
export function voiceRequestSec(line: string): number {
  const words = line.replace(/^\s*[^:："]{1,30}\s*[:：]\s*/, "").split(/\s+/).filter(Boolean).length;
  return Math.max(5, Math.min(40, Math.ceil(words / 2.0 + 3)));
}

// Nota shot untuk prompt video
export function shotNote(x: ShotSpec, prevWho?: string): string {
  const narr = (w?: string) => !!w && /NARRAT|NARAT/i.test(w);
  switch (x.kind) {
    case "est": return `SHOT TYPE: opening/establishing shot of this scene (${x.sec}s) — show the location and the characters in their starting positions; nobody speaks yet, mouths closed; natural ambient sound only.`;
    case "line": return narr(x.who)
      ? `SHOT TYPE: narration (${x.sec}s) — an off-screen narrator speaks over this shot; nobody on screen talks, mouths closed.`
      : `SHOT TYPE: dialogue (${x.sec}s) — ONLY ${x.who || "the speaker"} speaks this line on camera, face clearly visible, lips in sync from the first word to the last; any other character listens and reacts naturally with mouth closed.${(x.pieces || 1) > 1 ? ` This is part 1 of ${x.pieces} of one continuous line: end on ${x.who} still mid-speech, holding the same framing.` : ""}`;
    case "cont": return `SHOT TYPE: CONTINUATION of the previous clip (${x.sec}s, part ${(x.piece || 0) + 1} of ${x.pieces}) — the SAME moment carries on with no cut: same camera angle, framing, lens and camera movement, same body position, expression, gaze direction, lighting and background. Start exactly from the final frame of the previous clip (the LAST reference image). ${narr(x.who) ? "The narrator keeps speaking off-screen." : `${x.who} keeps speaking, lips in sync.`}`;
    case "react": return `SHOT TYPE: reaction shot (${x.sec}s) — close on ${x.listener || "the listener"} silently reacting to what ${x.who || prevWho || "the other character"} just said: a clear, natural facial expression and body language that fits the emotion. Nobody speaks, mouths closed; soft ambient sound only.`;
    case "action": return `SHOT TYPE: action (${x.sec}s) — the scene action with no dialogue; nobody speaks, mouths closed; natural sound effects and ambience.`;
  }
}

// ===== Kesinambungan aksi (peringkat skrip) =====
// Teks babak dipecah kepada "beat" aksi mengikut ayat; setiap shot dalam babak mendapat beat seterusnya mengikut
// turutan masa, dan diberitahu apa yang SUDAH berlaku supaya aksi (cth jumpa resit, peluk) tidak diulang.
export function splitBeats(text: string): string[] {
  const parts = (text || "").replace(/\s+/g, " ").split(/(?<=[.!?…])\s+(?=[A-Z0-9"“(])/).map((x) => x.trim()).filter(Boolean);
  return parts.length ? parts : [text.trim()].filter(Boolean);
}

export interface BeatInfo { now: string; before: string; first: boolean; last: boolean }
// Beat bagi setiap shot (ikut indeks dalam senarai shots)
export function beatPlan(shots: ShotSpec[], texts: string[]): BeatInfo[] {
  const out: BeatInfo[] = new Array(shots.length);
  const summary = (s: number) => texts.slice(0, s).map((t, k) => `Scene ${k + 1}: ${t.length > 220 ? t.slice(0, 220) + "…" : t}`).join(" ");
  for (let s = 0; s < texts.length; s++) {
    const idx = shots.map((x, k) => (x.scene === s ? k : -1)).filter((k) => k >= 0);
    if (!idx.length) continue;
    const beats = splitBeats(texts[s]);
    const total = idx.reduce((a, k) => a + shots[k].sec, 0) || 1;
    let t = 0, next = 0;
    idx.forEach((k, j) => {
      // Beat TIDAK bertindih: setiap shot bermula selepas beat shot sebelumnya; jika beat sudah habis, shot meneruskan detik yang sama
      const B = beats.length;
      t += shots[k].sec;
      const left = idx.length - j - 1;
      let a = Math.min(next, B - 1);
      let b = Math.max(a, Math.min(B - 1 - Math.min(left, Math.max(0, B - 1 - a)), Math.round((t / total) * B) - 1));
      if (j === idx.length - 1) b = B - 1;
      const same = next > B - 1;
      next = b + 1;
      const prevScenes = s > 0 ? summary(s) : "";
      const inScene = beats.slice(0, same ? B - 1 : a).join(" ");
      out[k] = {
        now: same ? `${beats[B - 1]} (continue this same moment — do not restart the action)` : beats.slice(a, b + 1).join(" "),
        before: [prevScenes, inScene ? `Earlier in this scene: ${inScene}` : ""].filter(Boolean).join(" "),
        first: j === 0, last: j === idx.length - 1,
      };
    });
  }
  return out;
}

// Peraturan 180°: setiap watak kekal di sisi bingkai yang sama sepanjang filem
export function screenSides(turns: { who: string }[]): string {
  const cast = [...new Set(turns.map((t) => t.who).filter((w) => w && !/NARRAT|NARAT/i.test(w)))];
  if (cast.length < 2) return "";
  return `SCREEN DIRECTION (keep the 180° line across every shot): ${cast[0]} is always on the LEFT side of frame looking right; ${cast[1]} is always on the RIGHT side of frame looking left${cast.length > 2 ? `; ${cast.slice(2).join(", ")} stay in the background between them` : ""}. Close-ups, over-the-shoulder and reaction shots keep these sides and eyelines.`;
}

// Tahap dramatik babak dalam filem (untuk perkembangan emosi)
export function dramaticStage(scene: number, n: number): string {
  const p = n <= 1 ? 1 : scene / (n - 1);
  if (scene === n - 1 && n > 2) return "RESOLUTION — the conflict is over: emotions settle (relief, warmth). Do not repeat the climax actions; let the moment breathe.";
  if (p >= 0.6) return "CLIMAX — the emotional peak of the film; the turning point happens ONCE in this scene.";
  if (p >= 0.25) return "RISING TENSION — emotion grows from the previous scene; each shot is a step further, never the same expression again.";
  return "SETUP — calm, natural beginning; introduce the characters and place before the conflict.";
}

// ===== Watak dalam bingkai (peringkat skrip) =====
// Setiap shot diberitahu siapa yang KELIHATAN: watak yang disebut dalam aksi shot ini, yang bercakap, pendengar reaksi,
// dan watak yang sudah "masuk" ke babak ini lebih awal. Watak lain dilarang muncul (cth isteri belum pulang).
const mentions = (text: string, name: string) => new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "iu").test(text || "");

const ARRIVE = /\b(pulang|masuk|tiba|datang|sampai|muncul|balik|enters?|arrives?|comes? (in|home|back)|walks? in)\b/i;
const sentences = (t: string) => (t || "").split(/(?<=[.!?…])\s+/).map((x) => x.trim()).filter(Boolean);
// Watak sebagai SUBJEK ayat: nama muncul dalam 4 perkataan pertama ayat (cth "Aina terkaku", "Petang, Hafiz pulang")
const subjectsOf = (t: string, cast: string[]) => {
  const out = new Set<string>();
  for (const sn of sentences(t)) { const head = sn.split(/\s+/).slice(0, 4).join(" "); for (const c of cast) if (mentions(head, c)) out.add(c); }
  return out;
};

export function presencePlan(shots: ShotSpec[], beats: BeatInfo[], texts: string[], cast: string[]): string[] {
  const out: string[] = new Array(shots.length).fill("");
  if (!cast.length) return out;
  for (let s = 0; s < texts.length; s++) {
    const idx = shots.map((x, k) => (x.scene === s ? k : -1)).filter((k) => k >= 0);
    if (!idx.length) continue;
    // Watak babak: subjek dalam teks babak + penutur + pendengar reaksi
    const sceneCast = subjectsOf(texts[s], cast);
    for (const k of idx) { const x = shots[k]; if (x.who && cast.includes(x.who)) sceneCast.add(x.who); if (x.listener && cast.includes(x.listener)) sceneCast.add(x.listener); }
    if (!sceneCast.size) for (const c of cast) if (mentions(texts[s], c)) sceneCast.add(c);
    // Watak yang TIBA dalam babak ini: hanya kelihatan selepas ayat ketibaannya
    const arrival = new Map<string, string>();
    for (const sn of sentences(texts[s])) if (ARRIVE.test(sn)) for (const c of subjectsOf(sn, cast)) if (!arrival.has(c)) arrival.set(c, sn);
    for (const k of idx) {
      const x = shots[k], b = beats[k];
      const seen = `${(b?.before.split("Earlier in this scene: ")[1]) || ""} ${b?.now || ""}`;
      const inFrame = new Set<string>();
      for (const c of sceneCast) {
        const arr = arrival.get(c);
        const speaking = (x.kind === "line" || x.kind === "cont") && x.who === c;
        if (speaking || x.listener === c || !arr || seen.includes(arr.slice(0, 40))) inFrame.add(c);
      }
      if (!inFrame.size) continue;
      const absent = cast.filter((c) => !inFrame.has(c));
      out[k] = `CHARACTERS IN FRAME: ${[...inFrame].join(" and ")}${inFrame.size === 1 ? " only" : ""}.` +
        (absent.length ? ` ${absent.join(" and ")} must NOT appear anywhere in this shot — not in the background, not in a doorway, not as a reflection.` : "");
    }
  }
  return out;
}

// ===== Muzik latar ikut babak =====
// Mood muzik daripada kata kunci babak (Melayu/Inggeris) — teks cerita TIDAK dihantar ke model audio
// (model audio menyuarakan teks cerita sebagai suara orang jika ia dimasukkan dalam prompt)
const MOODS: [RegExp, string, string][] = [
  [/marah|tengkar|memuncak|meninggi|tampar|nampar|amuk|jerit|tengking|angry|fight|slap|shout/i, "tense and angry", "dark low strings, pounding low drums, dissonant swells"],
  [/sedih|nangis|tangis|air mata|kecewa|terduduk|retak|hancur|pilu|sad|cry|tears|grief/i, "sorrowful and melancholic", "solo piano with soft cello"],
  [/sesal|maaf|berlutut|insaf|regret|sorry|apolog/i, "regretful and tender", "slow piano and warm sustained strings"],
  [/curiga|rahsia|terjumpa|terkejut|pucat|kaku|berdebar|mesej|telefon|mengeras|genggam|notis|surat|suspic|secret|shock/i, "suspenseful and uneasy", "sparse plucked strings over a low drone"],
  [/gembira|senyum|peluk|bahagia|lega|tenang|syukur|happy|smile|hug|relief|warm/i, "warm and hopeful", "gentle acoustic guitar and soft strings"],
  [/pagi|bersiap|biasa|morning|calm/i, "calm and gentle", "light piano and soft pads"],
];

// Genre babak (diutamakan berbanding mood biasa): aksi/pertarungan, seram, suspen — dengan instrumen & tempo sendiri
type Genre = { mood: string; instruments: string; tempo: string; intensity?: string };
const GENRES: [RegExp, Genre][] = [
  [/silat|bertarung|pertarungan|berlawan|bertumbuk|tumbuk|sepak|serang|pukul(?!\s+(\d|satu|dua|tiga|empat|lima|enam|tujuh|lapan|sembilan|sepuluh|sebelas))|tikam|parang|pedang|keris|kejar|rompak|pencuri|penjahat|samseng|tembak|letup|perang|bergaduh|pergelutan|bergelut|fight|punch|kick|attack|chase|battle|combat|martial|sword|gunfight|shootout|explosion|action/i,
    { mood: "intense, aggressive and thrilling action / fight", instruments: "pounding taiko and war drums, driving staccato strings, heavy brass hits, distorted low synth pulses, metallic percussion", tempo: "Fast tempo (140-160 BPM) with a relentless driving rhythm and hard-hitting accents", intensity: "high and relentless, with powerful hits" }],
  [/hantu|seram|pontianak|toyol|pocong|syaitan|jembalang|puaka|ghost|horror|haunt|demon|possess|supernatural/i,
    { mood: "eerie, dark and terrifying horror", instruments: "dissonant string clusters, deep sub-bass drones, creepy music-box tones, sudden orchestral stingers", tempo: "Slow, creeping tempo with unsettling silences" }],
  [/mengendap|intip|bahaya|ancam|cemas|ketakutan|sembunyi|bersembunyi|mencurigakan|stalk|danger|threat|sneak|hiding|suspense|thriller/i,
    { mood: "tense, suspenseful and ominous", instruments: "ticking pulse, low ostinato strings, deep drones, rising tension swells", tempo: "Medium tempo with a steady, building pulse" }],
];
// Babak aksi/pertarungan: hanya babak ini dapat bunyi aksi tambahan (SFX dijana); babak lain kekalkan bunyi asal model
export const isActionScene = (text: string) => GENRES[0][0].test(text || "");
export function sceneGenre(text: string): Genre | null {
  const hit = GENRES.find(([re]) => re.test(text || ""));
  return hit ? hit[1] : null;
}
export function musicMood(text: string): { mood: string; instruments: string } {
  // Ikut urutan kemunculan dalam babak (cth curiga → marah)
  const hit = MOODS.map((m) => ({ m, at: (text || "").search(m[0]) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map((x) => x.m);
  if (!hit.length) return { mood: "cinematic and emotional", instruments: "soft piano and strings" };
  const last = hit.slice(0, 2);
  return { mood: last.map((h) => h[1]).join(", turning "), instruments: last.map((h) => h[2]).join(", then ") };
}

export function sceneMusicPrompt(o: { scene: number; n: number; text: string; context?: string; music?: string; sec: number }): string {
  // Nota muzik pengarah + teks babak menentukan genre; konteks filem hanya sandaran jika babak tiada petunjuk
  const brief = (o.music || "").replace(/\s+/g, " ").trim().slice(0, 400);
  const genre = sceneGenre(`${brief} ${o.text}`) || sceneGenre(o.context || "");
  const base = musicMood(o.text);
  const mood = genre ? genre.mood : base.mood, instruments = genre ? genre.instruments : base.instruments;
  const stage = dramaticStage(o.scene, o.n);
  const intensity = genre?.intensity || (/^CLIMAX/.test(stage) ? "high, building to a strong dramatic peak" : /^RISING/.test(stage) ? "medium, slowly building" : /^RESOLUTION/.test(stage) ? "low, settling and resolving softly" : "low and subtle");
  const tempo = genre ? genre.tempo : "Slow to medium tempo";
  const sec = Math.max(5, o.sec);
  return [
    `Instrumental background music only, a film underscore of ${sec} seconds.`,
    ...(brief ? [`Director's music brief (follow this closely): ${brief}.`] : []),
    `Mood: ${mood}. Intensity: ${intensity}. Instruments: ${instruments}. ${tempo}, no lead melody singing.`,
    `[0s:${sec}s] instrumental music only. Fade in softly at the start and fade out softly at the end.`,
    `Absolutely no human voice of any kind: no speaking, no narration, no dialogue, no words, no singing, no humming, no choir, no whispering, no breathing, no crowd. No sound effects.`,
  ].join(" ");
}
