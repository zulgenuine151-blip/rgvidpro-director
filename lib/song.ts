// Music Video: lagu yang dimuat naik pengguna disimpan sebagai mp3 tempatan (untuk dipotong ikut shot)
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, writeFile, rm } from "fs/promises";
import { randomBytes } from "crypto";
import path from "path";
import { MEDIA_DIR } from "./media";

const run = promisify(execFile);
export const SONG_MAX_MB = 20;

export async function saveSong(dataUrl: string): Promise<{ file: string; dur: number }> {
  const m = /^data:audio\/[\w.+-]+;base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("The song must be an audio file (MP3, WAV, M4A…).");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > SONG_MAX_MB * 1024 * 1024) throw new Error(`The song file is too large (max ${SONG_MAX_MB} MB).`);
  const dir = path.join(MEDIA_DIR, "songs");
  await mkdir(dir, { recursive: true });
  const id = randomBytes(12).toString("hex");
  const raw = path.join(dir, `${id}.src`), file = path.join(dir, `${id}.mp3`);
  await writeFile(raw, buf);
  try {
    // Maks 3 minit 30 s (template Music Video sehingga 3 minit)
    await run("ffmpeg", ["-y", "-i", raw, "-vn", "-t", "210", "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", file], { timeout: 180000 });
  } catch { throw new Error("Could not read the song file. Please upload an MP3, WAV or M4A."); }
  finally { await rm(raw, { force: true }); }
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
  const dur = Number(stdout.trim());
  if (!Number.isFinite(dur) || dur < 3) throw new Error("The song is too short (at least 3 seconds).");
  return { file, dur };
}
