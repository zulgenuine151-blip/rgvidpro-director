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
