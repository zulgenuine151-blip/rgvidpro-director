// ===== AI Cinematic Editor — analisis rough cut & keputusan suntingan =====
// Semua isyarat di sini DIUKUR daripada fail (ffmpeg): bingkai beku, bingkai hitam, persamaan komposisi
// antara shot berturutan, dan bila dialog tamat. Tiada model vision dalam Swdbot/laman ini, jadi aksi
// atau emosi berulang secara semantik TIDAK dikesan di sini (itu dikawal di peringkat skrip oleh dynPlan).
import { execFile } from "child_process";
import { promisify } from "util";
import { probe } from "./editing";

const run = promisify(execFile);
const execBuf = (args: string[]) => new Promise<Buffer>((res, rej) =>
  execFile("ffmpeg", args, { encoding: "buffer", maxBuffer: 16 * 1024 * 1024, timeout: 60000 }, (e, out) => (e ? rej(e) : res(out as Buffer))));

export interface ClipFacts {
  dur: number;
  freeze: [number, number][];   // selang imej beku (tiada pergerakan)
  black: [number, number][];    // selang bingkai hitam / kosong
  sig: number[] | null;         // tandatangan komposisi (16×9 kelabu) di tengah klip
}

export async function analyzeClip(file: string): Promise<ClipFacts> {
  const dur = (await probe(file)).duration || 0;
  let freeze: [number, number][] = [], black: [number, number][] = [];
  try {
    const { stderr } = await run("ffmpeg", ["-hide_banner", "-i", file, "-an", "-vf", "freezedetect=n=-55dB:d=0.6,blackdetect=d=0.25:pix_th=0.08", "-f", "null", "-"], { timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
    const fs = [...stderr.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => Number(m[1]));
    const fe = [...stderr.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => Number(m[1]));
    freeze = fs.map((a, k) => [a, fe[k] ?? dur]);
    black = [...stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  } catch {}
  let sig: number[] | null = null;
  try {
    const raw = await execBuf(["-v", "error", "-ss", (dur / 2).toFixed(2), "-i", file, "-frames:v", "1", "-vf", "scale=16:9,format=gray", "-f", "rawvideo", "-"]);
    if (raw.length >= 144) sig = [...raw.subarray(0, 144)];
  } catch {}
  return { dur, freeze, black, sig };
}

// Purata beza piksel (0–255) antara dua tandatangan; < 14 ≈ komposisi hampir sama
export const sigDiff = (a: number[] | null, b: number[] | null) => (a && b ? a.reduce((t, v, k) => t + Math.abs(v - b[k]), 0) / a.length : 999);

export interface ShotIn {
  i: number; kind: string; scene: number; facts: ClipFacts;
  speechEnd?: number;   // bila dialog tamat dalam audio akhir shot (saat), jika shot dialog
  contNext?: boolean;   // shot seterusnya ialah sambungan ayat yang sama
  isCont?: boolean;
  onlyInScene?: boolean;
}
export interface EditDecision {
  i: number; in: number; out: number; drop: boolean;
  actions: string[];     // apa yang editor buat (trim, buang)
  flags: string[];       // isu yang dikesan
  suggest?: string;      // cadangan pembaikan (cth jana semula) — tidak dibuat automatik
}

const DIALOG = new Set(["line", "cont"]);
const r1 = (x: number) => Math.round(x * 10) / 10;

export function decideEdits(shots: ShotIn[]): { decisions: EditDecision[]; notes: string[]; length: number } {
  const decisions: EditDecision[] = [];
  let prevKept: ShotIn | null = null;
  for (const s of shots) {
    const f = s.facts, d: EditDecision = { i: s.i, in: 0, out: f.dur, drop: false, actions: [], flags: [] };
    const dead = [...f.freeze, ...f.black].sort((a, b) => a[0] - b[0]);
    const head = dead.find(([a]) => a <= 0.15), tail = dead.find(([, b]) => b >= f.dur - 0.15);
    if (DIALOG.has(s.kind)) {
      // Dialog: permulaan TIDAK dipotong (lip-sync bermula 0:00); hujung dipotong selepas ayat tamat (+ruang bernafas)
      if (!s.contNext && s.speechEnd != null) {
        let out = Math.min(f.dur, Math.max(s.speechEnd + 0.7, 2.5));
        if (tail && tail[0] > s.speechEnd + 0.3) out = Math.min(out, tail[0]);
        if (f.dur - out >= 0.5) { d.out = out; d.actions.push(`trimmed ${r1(f.dur - out)}s of dead air after the line`); }
      }
      if (head && head[1] - head[0] > 1) d.flags.push("frozen picture at the start (dialogue kept intact)");
    } else {
      // Tanpa dialog: buang bingkai beku/hitam di awal & hujung
      if (head) { d.in = Math.min(head[1], 2); d.actions.push(`trimmed ${r1(d.in)}s frozen/black start`); }
      if (tail && tail[0] > d.in) { const cut = Math.max(tail[0], f.dur - 3); if (f.dur - cut >= 0.3) { d.out = cut; d.actions.push(`trimmed ${r1(f.dur - cut)}s frozen/black ending`); } }
      // Komposisi hampir sama dengan shot sebelumnya: pendekkan (elak shot berulang)
      if (prevKept && !DIALOG.has(prevKept.kind) && sigDiff(prevKept.facts.sig, f.sig) < 14 && d.out - d.in > 2.5) {
        d.out = d.in + 2.5; d.flags.push("framing almost identical to the previous shot"); d.actions.push("shortened to 2.5s to avoid a repeated shot");
      }
      if (d.out - d.in < 1.8 && !s.onlyInScene) { d.drop = true; d.actions.push("removed (almost no usable picture)"); d.suggest = "regenerate this shot if the scene feels short"; }
    }
    // Isu yang tak boleh dibaiki dengan trim: dicadangkan untuk jana semula (tidak automatik)
    const frozenAll = f.freeze.reduce((t, [a, b]) => t + (b - a), 0) > f.dur * 0.6;
    if (frozenAll && !d.drop) { d.flags.push("mostly frozen picture"); d.suggest = d.suggest || "regenerate this shot"; }
    decisions.push(d);
    if (!d.drop) prevKept = s;
  }
  const length = decisions.reduce((t, d) => t + (d.drop ? 0 : d.out - d.in), 0);
  const trimmed = decisions.filter((d) => !d.drop && d.actions.length).length, dropped = decisions.filter((d) => d.drop).length;
  const notes = [
    `Editor: ${decisions.length - dropped} shots used${trimmed ? `, ${trimmed} trimmed` : ""}${dropped ? `, ${dropped} removed` : ""}.`,
  ];
  return { decisions, notes, length };
}
