// SWD Smart Edit — enjin sandaran apabila enjin utama gagal.
// Klip dipecah kepada bahagian ≤15 s, setiap bahagian diedit (gerakan & masa kekal), kemudian dicantum semula
// dengan audio asal klip supaya dialog & lip-sync tidak berubah.
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, writeFile, rm } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { nereoKey, submitVideoEdit, editStatus, downloadAudio, EDIT_MODELS } from "./nereo";
import { publishVideo } from "./publicAudio";

const run = promisify(execFile);
const PART_TIMEOUT = 25 * 60000;

export interface EditPart { start: number; len: number; src?: string; model: number; tries: number; statusUrl?: string; since?: number; url?: string; done?: boolean; error?: string }
export interface NereoEdit { parts: EditPart[]; prompt: string; images: string[]; aspect?: string; since: number }

export const nereoEditReady = () => !!nereoKey();

const dur = async (file: string) => Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { timeout: 30000 }).catch(() => ({ stdout: "0" }))).stdout) || 0;

// Bahagian sama panjang, setiap satu ≤15 s dan ≥3 s
export function planParts(sec: number): { start: number; len: number }[] {
  const n = Math.max(1, Math.ceil(sec / 15 - 1e-6));
  const len = sec / n;
  return Array.from({ length: n }, (_, k) => ({ start: Math.round(k * len * 1000) / 1000, len: Math.round(len * 1000) / 1000 }));
}

// Anggaran kos (USD) ikut enjin pertama — enjin kedua lebih murah
export const nereoEditUsd = (sec: number) => sec * EDIT_MODELS[0].usdPerSec;
// Kos sebenar ikut enjin yang berjaya bagi setiap bahagian
export const nereoEditCost = (e: NereoEdit) => e.parts.reduce((t, p) => t + Math.ceil(p.len) * (EDIT_MODELS[p.model]?.usdPerSec || EDIT_MODELS[0].usdPerSec), 0);

async function submitPart(key: string, e: NereoEdit, p: EditPart) {
  const r = await submitVideoEdit(key, p.model, { video_url: p.src!, prompt: e.prompt, images: e.images, aspect: e.aspect });
  p.statusUrl = r.statusUrl; p.since = Date.now(); p.tries += 1; p.error = undefined;
}

// Potong klip kepada bahagian, terbitkan URL awam, hantar semua bahagian
export async function startNereoEdit(clip: string, workDir: string, origin: string, o: { prompt: string; images: string[]; aspect?: string }): Promise<NereoEdit> {
  const key = nereoKey();
  if (!key) throw new Error("SWD Smart Edit is not available right now — please contact the admin.");
  await mkdir(workDir, { recursive: true });
  const total = await dur(clip);
  if (total < 3 - 0.05) throw new Error("SWD Smart Edit needs at least 3 seconds of video");
  const e: NereoEdit = { parts: [], prompt: `${o.prompt.trim()} Keep the exact same camera movement, framing, timing, actions and characters; change only what is described.`, images: o.images.slice(0, 5), aspect: o.aspect, since: Date.now() };
  for (const [k, pl] of planParts(total).entries()) {
    const file = path.join(workDir, `part${k}.mp4`);
    await run("ffmpeg", ["-y", "-ss", pl.start.toFixed(3), "-i", clip, "-t", pl.len.toFixed(3), "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file], { timeout: 180000 });
    const p: EditPart = { ...pl, model: 0, tries: 0, src: await publishVideo(file, origin) };
    await submitPart(key, e, p);
    e.parts.push(p);
  }
  return e;
}

// Semak setiap bahagian. Gagal → cuba sekali lagi, kemudian enjin seterusnya.
export async function tickNereoEdit(e: NereoEdit): Promise<{ state: "running" | "done" | "failed"; error?: string }> {
  const key = nereoKey();
  if (!key) return { state: "failed", error: "SWD Smart Edit is not available right now — please contact the admin." };
  for (const p of e.parts) {
    if (p.done) continue;
    let st: { state: string; url?: string; error?: string };
    try { st = await editStatus(key, p.statusUrl!); }
    catch (err: any) { st = Date.now() - (p.since || 0) > PART_TIMEOUT ? { state: "failed", error: err.message } : { state: "running" }; }
    if (st.state === "running" && Date.now() - (p.since || 0) > PART_TIMEOUT) st = { state: "failed", error: "the edit took too long" };
    if (st.state === "completed" && st.url) { p.url = st.url; p.done = true; continue; }
    if (st.state === "failed") {
      p.error = st.error || "edit failed";
      const tries = p.tries;
      if (tries < 2) { try { await submitPart(key, e, p); continue; } catch (err: any) { p.error = err.message; } }
      if (p.model + 1 < EDIT_MODELS.length) {
        p.model += 1; p.tries = 0;
        try { await submitPart(key, e, p); continue; } catch (err: any) { p.error = err.message; }
      }
      return { state: "failed", error: p.error };
    }
  }
  return e.parts.every((p) => p.done) ? { state: "done" } : { state: "running" };
}

// Muat turun bahagian, padan saiz & panjang asal, cantum, dan pasang semula audio asal klip
export async function assembleNereoEdit(e: NereoEdit, clip: string, workDir: string, out: string): Promise<void> {
  const key = nereoKey()!;
  const pr = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "csv=p=0:s=x", clip], { timeout: 30000 });
  const [w0, h0, fr] = String(pr.stdout).trim().split("x");
  const W = Number(w0) || 0, H = Number(h0) || 0;
  const [fn, fd] = String(fr || "24/1").split("/").map(Number);
  const fps = fn && fd ? Math.min(60, Math.max(12, fn / fd)) : 24;
  const total = await dur(clip);
  const fitted: string[] = [];
  for (const [k, p] of e.parts.entries()) {
    const raw = path.join(workDir, `edit${k}.raw.mp4`), fit = path.join(workDir, `edit${k}.fit.mp4`);
    await writeFile(raw, await downloadAudio(key, p.url!));
    const sz = W && H ? `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},` : "scale=trunc(iw/2)*2:trunc(ih/2)*2,";
    await run("ffmpeg", ["-y", "-i", raw, "-an", "-vf", `${sz}setsar=1,fps=${fps.toFixed(3)},tpad=stop_mode=clone:stop_duration=3`, "-t", p.len.toFixed(3),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", fit], { timeout: 300000 });
    fitted.push(fit);
  }
  const list = path.join(workDir, "parts.txt");
  await writeFile(list, fitted.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n"));
  const tmp = out.replace(/\.mp4$/, ".nereotmp.mp4");
  await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-i", clip, "-map", "0:v:0", "-map", "1:a:0?", "-t", total.toFixed(3),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", tmp], { timeout: 300000 });
  const { rename } = await import("fs/promises");
  await rename(tmp, out);
}

export async function cleanNereoEdit(workDir: string) {
  if (existsSync(workDir)) await rm(workDir, { recursive: true, force: true });
}

// Satu klip hasil edit (enjin utama): padan saiz, fps & panjang klip asal, pasang semula audio asal
export async function fitToClip(raw: string, clip: string, out: string): Promise<void> {
  const pr = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "csv=p=0:s=x", clip], { timeout: 30000 });
  const [w0, h0, fr] = String(pr.stdout).trim().split("x");
  const W = Number(w0) || 0, H = Number(h0) || 0;
  const [fn, fd] = String(fr || "24/1").split("/").map(Number);
  const fps = fn && fd ? Math.min(60, Math.max(12, fn / fd)) : 24;
  const total = await dur(clip);
  // Hasil lebih pendek daripada klip asal → jangan bekukan gambar; anggap gagal
  const got = await dur(raw);
  if (got > 0 && got < total - 1) throw new Error(`the edited video is too short (${got.toFixed(1)} s of ${total.toFixed(1)} s)`);
  const sz = W && H ? `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},` : "scale=trunc(iw/2)*2:trunc(ih/2)*2,";
  const tmp = out.replace(/\.mp4$/, ".fittmp.mp4");
  await run("ffmpeg", ["-y", "-i", raw, "-i", clip, "-map", "0:v:0", "-map", "1:a:0?", "-vf", `${sz}setsar=1,fps=${fps.toFixed(3)},tpad=stop_mode=clone:stop_duration=3`, "-t", total.toFixed(3),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", tmp], { timeout: 300000 });
  const { rename } = await import("fs/promises");
  await rename(tmp, out);
}
