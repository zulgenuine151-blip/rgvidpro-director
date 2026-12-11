// Teaser daripada VIDEO PENGGUNA SENDIRI: potong video jadi shot pendek ikut rentak gaya, selitkan hingga 2 gambar
// rujukan (zoom perlahan), cantum, kemudian kad tajuk + gred warna + kesan bunyi (lib/teaserCards.ts) dan skor
// SWD Music (pilihan). Semua diproses di pelayan dengan ffmpeg — tiada kredit video AI.
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { mkdir, rename, rm, writeFile } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "./media";
import { probe } from "./editing";
import { planShots, tooDark, encodeShot } from "./teaserCut";
import { updateJob } from "./db";
import { renderTeaserCards } from "./teaserCards";
import { cutLen, TEASER_END_SEC, type TeaserStyle } from "./teaserStyles";
import { composeMusic } from "./elevenlabs";
import { chargeCredits } from "./swdbot";
import { musicCredits } from "./swdPrice";

const run = promisify(execFile);
const g = globalThis as any;
/** Kerja teaser yang sedang berjalan dalam proses ini (untuk mengesan gangguan selepas pelayan dimulakan semula) */
export const teaserRunning: Set<number> = g.__rgTeaser || (g.__rgTeaser = new Set());
let queue: Promise<unknown> = g.__rgTeaserQ || Promise.resolve();

export const TEASER_MAX_VIDEOS = 6, TEASER_MAX_IMAGES = 2;

export interface TeaserJob {
  id: number; style: TeaserStyle; sources: string[]; images: string[]; // fail tempatan
  want: number; title: string; lines: string[]; release?: string; credit?: string;
  swdKey: string;
  music: { key: string; swdKey: string; credits: number } | null;
}

async function addScore(file: string, work: string, music: Buffer) {
  const p = await probe(file), total = p.duration;
  const mp3 = path.join(work, "score.mp3");
  await writeFile(mp3, music);
  const out = path.join(work, "scored.mp4");
  // Skor di bawah, kesan bunyi & kad tetap menonjol; pudar keluar di hujung kad tajuk
  await run("ffmpeg", ["-y", "-i", file, "-i", mp3, "-filter_complex",
    `[1:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${total.toFixed(2)},afade=t=in:d=0.8,afade=t=out:st=${Math.max(0, total - 2).toFixed(2)}:d=2,volume=0.62,apad=whole_dur=${total.toFixed(2)}[m];` +
    `[0:a]aresample=44100,aformat=channel_layouts=stereo[a];[a][m]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.95[out]`,
    "-map", "0:v", "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out], { timeout: 300000 });
  await rename(out, file);
}

async function build(j: TeaserJob) {
  const work = path.join(MEDIA_DIR, "tmp", `teaser-${j.id}`);
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });
  const srcs = [];
  for (const f of j.sources) srcs.push({ file: f, ...(await probe(f)) });
  // Orientasi ikut video pertama: landskap 1280×720 atau menegak 720×1280
  const portrait = srcs[0].height > srcs[0].width * 1.1;
  const W = portrait ? 720 : 1280, H = portrait ? 1280 : 720;
  const shots = planShots(srcs.map((s) => ({ file: s.file, dur: s.duration })), j.images, j.want, cutLen(j.style));
  await updateJob(j.id, { status: "processing", progress: 20, error: `Cutting your video into ${shots.length} teaser shots…` });
  const parts: string[] = [], cuts: number[] = [];
  let t = 0;
  for (let k = 0; k < shots.length; k++) {
    const s = shots[k];
    // Elak bingkai hitam: anjak sedikit jika shot terlalu gelap
    if (s.kind === "video" && (await tooDark(s.src, s.at + s.len / 2))) {
      const d = srcs.find((x) => x.file === s.src)!.duration;
      for (const shift of [s.len, -s.len, s.len * 2]) {
        const at = s.at + shift;
        if (at >= 0 && at + s.len <= d && !(await tooDark(s.src, at + s.len / 2))) { s.at = at; break; }
      }
    }
    const out = path.join(work, `s${String(k).padStart(2, "0")}.mp4`);
    await encodeShot(s, out, W, H);
    parts.push(out); t += s.len; cuts.push(t);
    await updateJob(j.id, { status: "processing", progress: 20 + Math.round((50 * (k + 1)) / shots.length) });
  }
  const list = path.join(work, "list.txt");
  await writeFile(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"));
  const file = path.join(MEDIA_DIR, `${j.id}.mp4`), joined = path.join(work, "joined.mp4");
  await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", joined], { timeout: 300000 });
  await updateJob(j.id, { status: "processing", progress: 75, error: "Adding title cards, colour grade and sound design…" });
  await renderTeaserCards(joined, path.join(work, "cards"), {
    style: j.style, title: j.title, lines: j.lines, release: j.release, credit: j.credit, cuts: cuts.slice(0, -1), baseVol: 0.35,
  });
  // Harga tetap teaser: dicaj hanya selepas video siap; jika caj gagal, video tidak diserahkan
  let base = 0;
  try {
    base = (await chargeCredits(j.swdKey, TEASER_PRICE, `Film teaser · #${j.id}`, `rgvid-teaser-${j.id}`)).charged;
  } catch (e: any) {
    await rm(work, { recursive: true, force: true });
    throw new Error(`the ${TEASER_PRICE} credits could not be charged (${String(e?.message || e).slice(0, 100)}) — check your Swdbot balance`);
  }
  // Skor SWD Music (pilihan): dicaj kredit Swdbot hanya selepas berjaya
  let note = "", charged = 0;
  if (j.music) {
    await updateJob(j.id, { status: "processing", progress: 88, error: "Composing the trailer score…" });
    try {
      const len = (await probe(joined)).duration;
      await addScore(joined, work, await composeMusic(j.music.key, j.style.music, Math.ceil(len) + 1));
      charged = (await chargeCredits(j.music.swdKey, j.music.credits, `Teaser score · #${j.id}`, `rgvid-teaser-music-${j.id}`).catch(() => ({ charged: 0 }))).charged;
    } catch (e: any) { note = `The trailer score could not be added (${String(e.message || e).slice(0, 120)}), so the teaser uses its own sound design only.`; }
  }
  for (const img of j.images) await rm(img, { force: true });
  await rename(joined, file);
  await rm(work, { recursive: true, force: true });
  const info = await probe(file);
  await updateJob(j.id, {
    status: "completed", progress: 100, result_url: `/api/media/${j.id}`, credits: Math.round(((base || TEASER_PRICE) + (charged || 0)) * 100) / 100,
    error: [`${j.style.name}: ${shots.length} shots from your video${j.images.length ? ` + ${j.images.length} image(s)` : ""}, ${Math.round(info.duration)} s with title cards.`, note].filter(Boolean).join(" "),
  });
}

/** Masukkan ke giliran (satu render pada satu masa — CPU pelayan). */
export function startTeaser(j: TeaserJob) {
  teaserRunning.add(j.id);
  const p = queue.then(() => build(j)).catch(async (e: any) => {
    console.log(`[teaser] ${j.id}: ${e?.message || e}`);
    await updateJob(j.id, { status: "failed", error: `The teaser could not be made: ${String(e?.message || e).slice(0, 160)}. Nothing was charged.` }).catch(() => {});
  }).finally(() => teaserRunning.delete(j.id));
  queue = g.__rgTeaserQ = p;
}

export const teaserTotal = (want: number) => want + TEASER_END_SEC;
/** Harga tetap setiap teaser (kredit Swdbot). */
export const TEASER_PRICE = 5;
export const teaserMusicCredits = (want: number) => musicCredits(teaserTotal(want) + 1);
export const imagePath = (id: number, k: number) => path.join(MEDIA_DIR, "tmp", `teaser-${id}-img${k}.jpg`);
export const exists = existsSync;
