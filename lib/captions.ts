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

const FONTS = () => path.join(process.cwd(), "public", "fonts");

// Dengar audio video → baris kapsyen. lang "msa" untuk Bahasa Melayu.
export async function captionCues(video: string, lang?: string): Promise<Cue[]> {
  const key = elKey();
  if (!key || !existsSync(video)) return [];
  const mp3 = `${video}.cap.mp3`;
  await run("ffmpeg", ["-y", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libmp3lame", "-b:a", "64k", mp3], { timeout: 120000 });
  try { return buildCues((await transcribe(key, await readFile(mp3), lang)).words); }
  finally { await rm(mp3, { force: true }); }
}

// Bakar kapsyen ke <id>.mp4; salinan asal disimpan sebagai <id>.nocap.mp4, sari kata sebagai <id>.srt
export async function burnCaptions(id: number, cues: Cue[]): Promise<boolean> {
  const main = path.join(MEDIA_DIR, `${id}.mp4`), clean = path.join(MEDIA_DIR, `${id}.nocap.mp4`);
  if (!existsSync(main) || !cues.length) return false;
  await copyFile(main, clean);
  const info = await probe(clean);
  const w = info.width || 854, h = info.height || 480;
  const ass = path.join(MEDIA_DIR, `${id}.ass`), tmp = path.join(MEDIA_DIR, `${id}.captmp.mp4`);
  await writeFile(ass, toAss(cues, w, h));
  await writeFile(path.join(MEDIA_DIR, `${id}.srt`), toSrt(cues));
  const esc = (p: string) => p.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  try {
    await run("ffmpeg", ["-y", "-i", clean, "-vf", `subtitles='${esc(ass)}':fontsdir='${esc(FONTS())}'`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", tmp], { timeout: 600000 });
    await rename(tmp, main);
    return true;
  } catch (e) {
    await rm(tmp, { force: true });
    await rm(clean, { force: true }); await rm(path.join(MEDIA_DIR, `${id}.srt`), { force: true });
    throw e;
  } finally { await rm(ass, { force: true }); }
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
export async function captionVideo(id: number, opt: { lang?: string; userKey?: string | null; note?: string } = {}): Promise<{ ok: boolean; lines: number; error?: string }> {
  try {
    await rm(path.join(MEDIA_DIR, `${id}.cap.mp4`), { force: true }); // fail lama (jika kapsyen pernah dimatikan)
    const main = path.join(MEDIA_DIR, `${id}.mp4`);
    const cues = await captionCues(main, opt.lang);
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
