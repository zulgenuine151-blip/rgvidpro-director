// Perancang shot untuk template: durasi 5 saat – 1 minit. Jika model tak boleh jana durasi itu sekali gus,
// video dipecah kepada beberapa shot yang dijana berasingan dan dicantum.
export const TEMPLATE_DURATIONS = [5, 10, 15, 20, 30, 45, 60];
export const MAX_TEMPLATE_SEC = 180; // had tertinggi (Music Video sehingga 3 minit)
export const durLabel = (d: number) => d < 60 ? `${d} sec` : d % 60 ? `${Math.floor(d / 60)}m ${d % 60}s` : `${d / 60} min`;
export const DIALOG_SHOT_SEC = 5; // satu ayat satu shot pendek supaya lip-sync tepat

export interface ShotPlan { shots: number; sec: number; total: number; multi: boolean; dialog: boolean }

// Pecahkan dialog "NAMA: \"ayat\" ; NAMA2: ..." kepada ayat-ayat
export function dialogLines(dialog: string): string[] {
  return (dialog || "").split(/\s*(?:;|\n)\s*/).map((x) => x.trim()).filter((x) => x.length > 1);
}

/**
 * durations: durasi yang model sokong. dialogShots: guna shot 5 saat (satu ayat satu shot) untuk lip-sync.
 * Shot tunggal jika model sokong durasi itu; jika tidak pilih panjang shot yang paling hampir dengan jumlah diminta.
 */
export function planShots(durations: number[], total: number, dialogShots = false, lines = 0): ShotPlan {
  total = Math.max(5, Math.min(MAX_TEMPLATE_SEC, Math.round(total)));
  const ds = (durations.length ? durations : [5, 10]).filter((d) => d > 0).sort((a, b) => a - b);
  const max = ds[ds.length - 1];
  if (total <= max && !dialogShots) {
    const one = ds.includes(total) ? total : ds.slice().sort((a, b) => Math.abs(a - total) - Math.abs(b - total))[0];
    if (ds.includes(total) || total < max) return { shots: 1, sec: one, total: one, multi: false, dialog: false };
  }
  if (dialogShots) {
    const sec = ds.includes(DIALOG_SHOT_SEC) ? DIALOG_SHOT_SEC : ds[0];
    const shots = Math.max(Math.ceil(total / sec), Math.min(lines, Math.floor(MAX_TEMPLATE_SEC / sec)), 1);
    return { shots, sec, total: shots * sec, multi: shots > 1, dialog: true };
  }
  // Kurangkan lebihan masa dahulu, kemudian kurangkan bilangan shot (kurang sambungan)
  let best = { shots: 0, sec: 0, over: 9e9 };
  for (const sec of ds.filter((d) => d <= total || d === ds[0])) {
    const shots = Math.ceil(total / sec), over = shots * sec - total;
    if (over < best.over || (over === best.over && shots < best.shots)) best = { shots, sec, over };
  }
  return { shots: best.shots, sec: best.sec, total: best.shots * best.sec, multi: best.shots > 1, dialog: false };
}

// Pelan template dengan dialog + lip-sync. Seedance hanya terima audio rujukan <= 15 s, jadi video berdialog
// lebih 15 s dipecah kepada shot 15 s (setiap shot lip-sync terus) dan dicantum.
export const LIP_REF_MAX_SEC = 15;
export function templatePlan(model: string, durations: number[], total: number, lipsync: boolean, lines: number): ShotPlan {
  // Seedance 2.5 Draft (cinAPI): babak 30 s penuh (video pendek <= 30 s = satu shot)
  if (model.startsWith("cinai:")) {
    const t = Math.max(4, Math.min(MAX_TEMPLATE_SEC, Math.round(total)));
    const shots = Math.ceil(t / 30), sec = shots === 1 ? t : 30;
    return { shots, sec, total: shots * sec, multi: true, dialog: false };
  }
  const plan = planShots(durations, total);
  if (!lipsync || !lines) return plan;
  const t = Math.max(5, Math.min(MAX_TEMPLATE_SEC, Math.round(total)));
  if (/seedance/i.test(model) && t > LIP_REF_MAX_SEC) {
    const ok = (durations.length ? durations : [5, 10]).filter((d) => d > 0 && d <= LIP_REF_MAX_SEC);
    const sec = ok.length ? Math.max(...ok) : LIP_REF_MAX_SEC;
    const shots = Math.ceil(t / sec);
    return { shots, sec, total: shots * sec, multi: shots > 1, dialog: true };
  }
  return plan.multi ? planShots(durations, total, true, lines) : plan;
}

// Arah kamera / rentak untuk setiap shot supaya video bergerak seperti satu cerita
export function shotBeat(k: number, n: number): string {
  if (n === 1) return "";
  if (k === 0) return "Opening shot: establish the place and the main subject with a wider shot, then move in.";
  if (k === n - 1) return "Final shot: bring the action to a satisfying close and hold the last moment for a clean ending.";
  const mids = [
    "Continue the same moment from a new angle: medium shot, gentle camera move, show the main action.",
    "Continue with a close-up on the key detail (face, hands or product), smooth camera move.",
    "Continue with a different angle (over-the-shoulder or low angle) showing the reaction and progress of the action.",
    "Continue with a wider moving shot that shows the subject in the setting, keeping the momentum.",
  ];
  return mids[(k - 1) % mids.length];
}

// Letak ayat dialog pada shot: diagihkan sama rata, shot pertama dibiarkan senyap jika ada ruang
export function placeLines(lines: string[], n: number): string[] {
  const out = new Array(n).fill("");
  if (!lines.length) return out;
  if (lines.length >= n) { lines.forEach((l, i) => { const k = Math.min(n - 1, Math.floor((i * n) / lines.length)); out[k] = out[k] ? `${out[k]} ; ${l}` : l; }); return out; }
  const start = n - lines.length >= 1 ? 1 : 0, span = n - start;
  lines.forEach((l, i) => { out[start + Math.floor((i * span) / lines.length)] = l; });
  return out;
}

// ===== Dua watak bercakap dalam satu shot (SWD Voice + lip-sync) =====
// Satu shot hanya untuk SATU penutur supaya suara dan bibir sepadan. Shot yang ada lebih daripada seorang
// penutur dipecah kepada shot pendek (5–8 saat, ikut panjang ayat) — satu shot bagi setiap giliran bercakap.
export const SPLIT_MIN_SEC = 5;
export const SPLIT_MAX_SEC = 8;
export const WORDS_PER_SEC = 2.2;
export const lineSpeaker = (l: string) => (/^\s*([^:："]{1,30})\s*[:：]/.exec(l)?.[1] || "").trim().toUpperCase();
const spoken = (l: string) => l.replace(/^\s*[^:："]{1,30}\s*[:：]\s*/, "").replace(/["“”]/g, "").trim();

// Giliran bercakap: ayat berturut-turut oleh penutur yang sama digabung
export function speakerTurns(line: string): { who: string; line: string }[] {
  const out: { who: string; line: string }[] = [];
  for (const p of dialogLines(line || "")) {
    const who = lineSpeaker(p) || out[out.length - 1]?.who || "";
    const last = out[out.length - 1];
    if (last && last.who === who) last.line = `${last.line} ; ${p}`;
    else out.push({ who, line: p });
  }
  return out;
}
export const multiSpeaker = (line: string) => speakerTurns(line).length > 1;

// Panjang shot untuk satu giliran: masa bercakap (~2.2 patah perkataan/saat) + ruang, 5–8 saat,
// dipadankan dengan durasi yang model sokong (lebih panjang jika ayat terlalu panjang, maks 15 s)
export function turnSec(line: string, durations: number[]): number {
  const words = dialogLines(line).map(spoken).join(" ").split(/\s+/).filter(Boolean).length;
  const need = Math.min(LIP_REF_MAX_SEC, Math.max(SPLIT_MIN_SEC, Math.ceil(words / WORDS_PER_SEC + 1.5)));
  const ds = (durations.length ? durations : [5, 10]).filter((d) => d > 0).sort((a, b) => a - b);
  const up = ds.filter((d) => d >= need && d <= Math.max(need, SPLIT_MAX_SEC));
  if (up.length) return up[0];
  const longer = ds.filter((d) => d >= need && d <= LIP_REF_MAX_SEC);
  return longer[0] ?? ds.filter((d) => d <= LIP_REF_MAX_SEC).pop() ?? ds[0];
}

export interface SubShot { src: number; line: string; sec?: number; who?: string; part: number; parts: number }
// Kembangkan senarai shot: shot dengan beberapa penutur → satu shot bagi setiap giliran. sec undefined = durasi asal.
export function splitDialogShots(lines: string[], durations: number[]): SubShot[] {
  const out: SubShot[] = [];
  lines.forEach((l, src) => {
    const turns = speakerTurns(l || "");
    if (turns.length < 2) { out.push({ src, line: l || "", part: 0, parts: 1 }); return; }
    turns.forEach((t, part) => out.push({ src, line: t.line, sec: turnSec(t.line, durations), who: t.who, part, parts: turns.length }));
  });
  return out;
}
export const splitNote = (who: string, part: number, parts: number) => /NARRAT|NARAT/i.test(who)
  ? `SHOT ${part + 1} OF ${parts} IN THIS SCENE — an off-screen narrator speaks over this shot; nobody on screen talks, mouths stay closed.`
  : `SHOT ${part + 1} OF ${parts} IN THIS SCENE — only the moment where ${who || "this character"} says this line: ${who || "the speaker"} speaks on camera, face clearly visible, lips in sync; everyone else listens and reacts with mouths closed.`;

// Susun atur template (dikongsi pelayan & borang): pelan shot + panjang setiap shot selepas dialog dua watak dipecah
export function templateLayout(model: string, durations: number[], total: number, lipsync: boolean, dialog: string) {
  let plan = templatePlan(model, durations, total, lipsync, dialogLines(dialog).length);
  if (!plan.multi && lipsync && multiSpeaker(dialog)) plan = { ...plan, multi: true, dialog: true };
  const lines = placeLines(dialogLines(dialog), plan.shots);
  const subs = lipsync && plan.multi ? splitDialogShots(lines, durations) : lines.map((line, src) => ({ src, line, sec: undefined as number | undefined, part: 0, parts: 1 }));
  const secs = subs.map((x) => x.sec || plan.sec);
  return { plan, secs, total: secs.reduce((a, b) => a + b, 0), split: subs.length > plan.shots };
}
