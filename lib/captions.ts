// Kapsyen (sari kata) automatik: dengar audio video (transkripsi SWD Music dengan masa setiap perkataan),
// bahagikan kepada baris pendek, kemudian "bakar" ke dalam video. Salinan tanpa kapsyen disimpan
// (<id>.nocap.mp4) supaya pengguna boleh matikan kapsyen tanpa jana semula.
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { copyFile, readFile, rename, rm, writeFile } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "./media";
import { probe } from "./editing";
import { elKey, transcribe, type HeardWord } from "./elevenlabs";

const run = promisify(execFile);
export type Cue = { start: number; end: number; text: string };

const MAX_CHARS = 42, MAX_SEC = 3.6, GAP = 0.7;
export function buildCues(words: HeardWord[]): Cue[] {
  const cues: Cue[] = [];
  let cur: HeardWord[] = [];
  const flush = () => {
    if (!cur.length) return;
    const text = cur.map((w) => w.text).join(" ").replace(/\s+([,.!?;:])/g, "$1").trim();
    if (text) cues.push({ start: cur[0].start, end: Math.max(cur[cur.length - 1].end, cur[0].start + 0.8), text });
    cur = [];
  };
  for (const w of words.filter((x) => x.text?.trim() && !/^\(.*\)$|^\[.*\]$/.test(x.text.trim()))) {
    const prev = cur[cur.length - 1];
    const len = cur.reduce((a, x) => a + x.text.length + 1, 0) + w.text.length;
    if (prev && (w.start - prev.end > GAP || len > MAX_CHARS || w.end - cur[0].start > MAX_SEC || w.speaker !== prev.speaker)) flush();
    cur.push(w);
    if (/[.!?…]$/.test(w.text)) flush();
  }
  flush();
  // Jangan bertindih; kekal di skrin sekurang-kurangnya 0.8 s jika ada ruang
  for (let k = 0; k < cues.length - 1; k++) cues[k].end = Math.min(Math.max(cues[k].end, cues[k].start + 0.8), cues[k + 1].start - 0.05);
  return cues.filter((c) => c.end > c.start);
}

const ts = (t: number, sep: string) => {
  const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
  return sep === "," ? `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`
    : `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(Math.floor((ms % 1000) / 10)).padStart(2, "0")}`;
};
export const toSrt = (cues: Cue[]) => cues.map((c, k) => `${k + 1}\n${ts(c.start, ",")} --> ${ts(c.end, ",")}\n${c.text}\n`).join("\n");

function toAss(cues: Cue[], w: number, h: number) {
  const size = Math.round(h * (w >= h ? 0.058 : 0.04)), margin = Math.round(h * 0.07), outline = Math.max(2, Math.round(size / 11));
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${w}`, `PlayResY: ${h}`, "WrapStyle: 0", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Default,Inter,${size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,${outline},1,2,${Math.round(w * 0.06)},${Math.round(w * 0.06)},${margin},1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...cues.map((c) => `Dialogue: 0,${ts(c.start, ".")},${ts(c.end, ".")},Default,,0,0,0,,${c.text.replace(/[{}]/g, "").replace(/\n/g, "\\N")}`),
  ].join("\n");
}

// Betulkan ejaan transkripsi menggunakan skrip dialog (penjajaran perkataan): perkataan yang sepadan
// atau hampir sama di kedudukan sejajar diganti dengan ejaan skrip.
const nrm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
function lev(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[b.length];
}
const sim = (a: string, b: string) => { const x = nrm(a), y = nrm(b); if (!x || !y) return 0; return 1 - lev(x, y) / Math.max(x.length, y.length); };
export function fixWithScript(words: HeardWord[], script: string): HeardWord[] {
  const S = script.split(/\s+/).filter((w) => nrm(w));
  const T = words;
  if (!S.length || !T.length || S.length * T.length > 400000) return words;
  const n = T.length, m = S.length, G = -0.6;
  const sc = (i: number, j: number) => { const v = sim(T[i].text, S[j]); return v === 1 ? 2 : v >= 0.45 ? v : -1; };
  const D: Float64Array[] = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = 1; i <= n; i++) D[i][0] = i * G;
  for (let j = 1; j <= m; j++) D[0][j] = 0; // skrip boleh bermula di mana-mana (babak tanpa dialog dll.)
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.max(D[i - 1][j - 1] + sc(i - 1, j - 1), D[i - 1][j] + G, D[i][j - 1] + (i === n ? 0 : G));
  let j = 0; for (let k = 1; k <= m; k++) if (D[n][k] > D[n][j]) j = k;
  const out = T.map((w) => ({ ...w }));
  const pair: (number | null)[] = Array(n).fill(null);
  let i = n;
  while (i > 0 && j > 0) {
    if (D[i][j] === D[i - 1][j - 1] + sc(i - 1, j - 1)) { pair[i - 1] = j - 1; i--; j--; }
    else if (D[i][j] === D[i - 1][j] + G) i--;
    else j--;
  }
  for (let k = 0; k < n; k++) {
    const q = pair[k];
    if (q == null) continue;
    const v = sim(T[k].text, S[q]);
    const nb = (pair[k - 1] != null && sim(T[k - 1].text, S[pair[k - 1]!]) === 1) && (pair[k + 1] != null && sim(T[k + 1].text, S[pair[k + 1]!]) === 1);
    if (v >= 0.45 || nb) out[k].text = S[q].replace(/^["“(]+|["”)]+$/g, "");
  }
  // Perkataan lebihan (cth "seorang samsang" bagi "sorang-sorang"): tiada pasangan, jiran sudah berpasangan
  // dengan perkataan skrip berturutan → gabung masa ke perkataan seterusnya dan buang
  const drop = new Set<number>();
  for (let k = 0; k < n; k++) {
    if (pair[k] != null) continue;
    const a = pair[k - 1], b = pair[k + 1];
    if (b != null && (a == null || b === a + 1) && sim(T[k].text, S[b]) >= 0.45) { drop.add(k); out[k + 1].start = Math.min(out[k + 1].start, out[k].start); }
  }
  return out.filter((_, k) => !drop.has(k));
}

const FONTS = () => path.join(process.cwd(), "public", "fonts");

// Dengar audio video → baris kapsyen. lang "msa" untuk Bahasa Melayu.
export async function captionCues(video: string, lang?: string, script?: string): Promise<Cue[]> {
  const key = elKey();
  if (!key || !existsSync(video)) return [];
  const mp3 = `${video}.cap.mp3`;
  await run("ffmpeg", ["-y", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "64k", mp3], { timeout: 120000 });
  try { const w = (await transcribe(key, await readFile(mp3), lang)).words; return buildCues(script?.trim() ? fixWithScript(w, script) : w); }
  finally { await rm(mp3, { force: true }); }
}

// Bakar kapsyen ke <id>.mp4; salinan asal disimpan sebagai <id>.nocap.mp4, sari kata sebagai <id>.srt
export async function burnCaptions(id: number, cues: Cue[], ass?: (w: number, h: number) => string): Promise<boolean> {
  const main = path.join(MEDIA_DIR, `${id}.mp4`), clean = path.join(MEDIA_DIR, `${id}.nocap.mp4`);
  if (!existsSync(main) || !cues.length) return false;
  await copyFile(main, clean);
  const info = await probe(clean);
  const w = info.width || 854, h = info.height || 480;
  const assFile = path.join(MEDIA_DIR, `${id}.ass`), tmp = path.join(MEDIA_DIR, `${id}.captmp.mp4`);
  await writeFile(assFile, ass ? ass(w, h) : toAss(cues, w, h));
  await writeFile(path.join(MEDIA_DIR, `${id}.srt`), toSrt(cues));
  const esc = (p: string) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  try {
    await run("ffmpeg", ["-y", "-i", clean, "-vf", `subtitles='${esc(assFile)}':fontsdir='${esc(FONTS())}'`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", tmp], { timeout: 600000 });
    await rename(tmp, main);
    return true;
  } catch (e) {
    await rm(tmp, { force: true });
    await rm(clean, { force: true }); await rm(path.join(MEDIA_DIR, `${id}.srt`), { force: true });
    throw e;
  } finally { await rm(assFile, { force: true }); }
}

// Hidup / matikan kapsyen tanpa jana semula (tukar fail utama dengan salinan yang disimpan)
export async function setCaptions(id: number, on: boolean): Promise<boolean> {
  const main = path.join(MEDIA_DIR, `${id}.mp4`), clean = path.join(MEDIA_DIR, `${id}.nocap.mp4`), cap = path.join(MEDIA_DIR, `${id}.cap.mp4`);
  if (on) { if (!existsSync(cap)) return false; await rename(cap, main); return true; }
  if (!existsSync(clean)) return false;
  await copyFile(main, cap); await copyFile(clean, main); return true;
}
export const captionState = (id: number) => ({
  has: existsSync(path.join(MEDIA_DIR, `${id}.nocap.mp4`)),
  on: existsSync(path.join(MEDIA_DIR, `${id}.nocap.mp4`)) && !existsSync(path.join(MEDIA_DIR, `${id}.cap.mp4`)),
  srt: existsSync(path.join(MEDIA_DIR, `${id}.srt`)),
});

// Kapsyen untuk satu video (filem, template, edit): dengar → bakar → caj kredit Swdbot pengguna (kos + markup)
export async function captionVideo(id: number, opt: { lang?: string; userKey?: string | null; note?: string; script?: string; fresh?: boolean } = {}): Promise<{ ok: boolean; lines: number; error?: string }> {
  try {
    await rm(path.join(MEDIA_DIR, `${id}.cap.mp4`), { force: true }); // fail lama (jika kapsyen pernah dimatikan)
    const main = path.join(MEDIA_DIR, `${id}.mp4`), clean = path.join(MEDIA_DIR, `${id}.nocap.mp4`);
    // fresh (lalai): <id>.mp4 baru dihasilkan tanpa kapsyen → buang salinan lama. Bukan fresh (jana semula
    // kapsyen): pulihkan dahulu versi tanpa kapsyen supaya kapsyen tidak dibakar dua kali.
    if (opt.fresh === false) { if (existsSync(clean)) await copyFile(clean, main); }
    else await rm(clean, { force: true });
    const cues = await captionCues(main, opt.lang, opt.script);
    if (!cues.length) return { ok: false, lines: 0, error: "no speech heard" };
    await burnCaptions(id, cues);
    if (opt.userKey) {
      const { chargeCredits } = await import("./swdbot");
      const { usdToCredits } = await import("./userkey");
      const dur = (await probe(main)).duration || 0;
      const usd = (dur / 3600) * (Number(process.env.SWD_STT_USD_PER_HOUR) > 0 ? Number(process.env.SWD_STT_USD_PER_HOUR) : 0.4);
      await chargeCredits(opt.userKey, usdToCredits(usd), `Captions · ${opt.note || `video #${id}`}`, `rgvid-cap-${id}-${Math.round(dur)}`).catch(() => {});
    }
    return { ok: true, lines: cues.length };
  } catch (e: any) { return { ok: false, lines: 0, error: String(e.message || e).slice(0, 160) }; }
}

// ── Music Video: lirik di skrin ──────────────────────────────────────────────────────────────────────────
// Didengar daripada VOKAL terasing (jauh lebih tepat daripada campuran lagu), dibahagi ikut frasa nyanyian,
// kemudian dibakar sebagai karaoke (perkataan bertukar warna ikut nyanyian) atau minimal (baris lembut).
export type LyricStyle = "karaoke" | "minimal";
export type LyricCue = Cue & { words: HeardWord[] };

export function buildLyricCues(words: HeardWord[]): LyricCue[] {
  const ws = words.filter((x) => x.text?.trim() && !/^\(.*\)$|^\[.*\]$/.test(x.text.trim()));
  const out: LyricCue[] = [];
  let cur: HeardWord[] = [];
  const flush = () => { if (cur.length) out.push({ start: cur[0].start, end: cur[cur.length - 1].end, text: cur.map((w) => w.text).join(" "), words: cur }); cur = []; };
  for (const w of ws) {
    const prev = cur[cur.length - 1];
    const len = cur.reduce((a, x) => a + x.text.length + 1, 0) + w.text.length;
    if (prev && (w.start - prev.end > 0.6 || len > 34 || w.end - cur[0].start > 4.5)) flush();
    cur.push(w);
    if (/[.!?…]$/.test(w.text)) flush();
  }
  flush();
  // Baris muncul sedikit lebih awal & kekal sedikit selepas perkataan terakhir, tanpa bertindih
  for (let k = 0; k < out.length; k++) {
    const prevEnd = k ? out[k - 1].end : 0, next = out[k + 1]?.start ?? Infinity;
    out[k].start = Math.max(prevEnd + 0.02, out[k].start - 0.25, 0);
    out[k].end = Math.min(out[k].end + 0.4, next - 0.05);
  }
  return out.filter((c) => c.end > c.start);
}

const cs = (sec: number) => Math.max(0, Math.round(sec * 100));
export function lyricAss(cues: LyricCue[], style: LyricStyle, w: number, h: number) {
  const portrait = h > w;
  const size = Math.round(h * (style === "karaoke" ? (portrait ? 0.042 : 0.066) : (portrait ? 0.032 : 0.05)));
  const outline = style === "karaoke" ? Math.max(2, Math.round(size / 10)) : Math.max(1, Math.round(size / 16));
  const marginV = Math.round(h * (portrait ? 0.16 : 0.08)), side = Math.round(w * 0.07);
  // ASS: &HAABBGGRR. Karaoke: perkataan dinyanyikan = emas, belum = putih
  const primary = style === "karaoke" ? "&H003DC8FF" : "&H00FFFFFF", secondary = "&H00FFFFFF";
  const esc = (t: string) => t.replace(/[{}\\]/g, "");
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${w}`, `PlayResY: ${h}`, "WrapStyle: 0", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Lyric,Inter,${size},${primary},${secondary},&H00000000,&H78000000,-1,0,0,0,100,100,${style === "minimal" ? 1 : 0},0,1,${outline},${style === "karaoke" ? 2 : 1},2,${side},${side},${marginV},1`,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...cues.map((c) => {
      let body: string;
      if (style === "karaoke") {
        const lead = cs(c.words[0].start - c.start);
        body = (lead ? `{\\k${lead}}` : "") + c.words.map((x, k) => {
          const nxt = c.words[k + 1];
          return `{\\kf${Math.max(1, cs((nxt ? nxt.start : x.end) - x.start))}}${esc(x.text)}${nxt ? " " : ""}`;
        }).join("");
      } else body = esc(c.text);
      return `Dialogue: 0,${ts(c.start, ".")},${ts(c.end, ".")},Lyric,,0,0,0,,{\\fad(${style === "karaoke" ? 120 : 220},${style === "karaoke" ? 120 : 220})}${body}`;
    }),
  ].join("\n");
}

/** Lirik untuk Music Video: dengar `audio` (vokal terasing, bermula 0:00 = awal video) → bakar → caj pengguna. */
export async function lyricVideo(id: number, opt: { audio: string; style: LyricStyle; lyrics?: string; userKey?: string | null; note?: string }): Promise<{ ok: boolean; lines: number; error?: string }> {
  try {
    const key = elKey();
    if (!key) return { ok: false, lines: 0, error: "SWD Music is not connected" };
    if (!existsSync(opt.audio)) return { ok: false, lines: 0, error: "vocals not found" };
    await rm(path.join(MEDIA_DIR, `${id}.cap.mp4`), { force: true });
    await rm(path.join(MEDIA_DIR, `${id}.nocap.mp4`), { force: true });
    const main = path.join(MEDIA_DIR, `${id}.mp4`);
    const vdur = (await probe(main)).duration || 0;
    let words = (await transcribe(key, await readFile(opt.audio))).words.filter((x) => !vdur || x.start < vdur - 0.2);
    if (opt.lyrics?.trim()) words = fixWithScript(words, opt.lyrics);
    const cues = buildLyricCues(words);
    if (!cues.length) return { ok: false, lines: 0, error: "no singing heard" };
    await burnCaptions(id, cues, (w, h) => lyricAss(cues, opt.style, w, h));
    if (opt.userKey) {
      const { chargeCredits } = await import("./swdbot");
      const { usdToCredits } = await import("./userkey");
      const usd = (vdur / 3600) * (Number(process.env.SWD_STT_USD_PER_HOUR) > 0 ? Number(process.env.SWD_STT_USD_PER_HOUR) : 0.4);
      await chargeCredits(opt.userKey, usdToCredits(usd), `Lyrics · ${opt.note || `video #${id}`}`, `rgvid-lyr-${id}-${Math.round(vdur)}`).catch(() => {});
    }
    return { ok: true, lines: cues.length };
  } catch (e: any) { return { ok: false, lines: 0, error: String(e.message || e).slice(0, 160) }; }
}
