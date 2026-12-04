// Simpan audio SWD Voice sebagai URL awam rawak (laluan /api/voice/<token>) supaya model video boleh membacanya
// sebagai rujukan audio untuk lip-sync.
import { mkdir, copyFile } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import { randomBytes } from "crypto";
import path from "path";
import { headers } from "next/headers";
import { MEDIA_DIR } from "./media";

export function publicOrigin(): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  try {
    const h = headers();
    const host = h.get("x-forwarded-host") || h.get("host");
    if (host) return `${h.get("x-forwarded-proto") || "https"}://${host}`;
  } catch {}
  return "https://director.rgvidpro.com";
}

const run = promisify(execFile);
// Model video hadkan rujukan audio (cth Seedance: ≤ 30 saat, mesti ada tempoh yang sah), jadi audio dipotong
// sedikit di bawah panjang babak dan dikod semula sebagai MP3 yang bersih.
export async function publishAudio(file: string, origin: string, maxSec?: number): Promise<string> {
  const dir = path.join(MEDIA_DIR, "voices");
  await mkdir(dir, { recursive: true });
  const token = randomBytes(16).toString("hex");
  const lim = Math.max(1, Math.min(30, maxSec || 30) - 0.25);
  await run("ffmpeg", ["-y", "-i", file, "-vn", "-t", lim.toFixed(2), "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k", path.join(dir, `${token}.mp3`)], { timeout: 120000 });
  return `${origin.replace(/\/$/, "")}/api/voice/${token}`;
}

// Arahan prompt: model mesti ikut audio rujukan dengan lip-sync tepat
export function lipsyncPrompt(prompt: string, hasSpeech: boolean) {
  const head = hasSpeech
    ? "LIP-SYNC: @Audio1 is the exact, final soundtrack of this shot (dialogue, sound effects and music, starting at 0:00). Every on-screen character who speaks must move their lips precisely in sync with their own lines in @Audio1 — mouth shapes, pauses and emotion matching the voice timing frame by frame. Characters who are not speaking keep their mouths closed. A narrator line is off-screen: nobody lip-syncs it. Time the actions and cuts to the sounds in @Audio1."
    : "AUDIO SYNC: @Audio1 is the exact, final soundtrack of this shot (sound effects, ambience and music, starting at 0:00). Time every action, impact and cut to the sounds in @Audio1. Nobody on screen speaks or moves their lips.";
  return `${head}\n${prompt}`;
}

// Klip video sebagai URL awam rawak (untuk SWD Voice video lip sync)
export async function publishVideo(file: string, origin: string): Promise<string> {
  const dir = path.join(MEDIA_DIR, "voices");
  await mkdir(dir, { recursive: true });
  const token = randomBytes(16).toString("hex");
  await copyFile(file, path.join(dir, `${token}.mp4`));
  return `${origin.replace(/\/$/, "")}/api/voice/${token}`;
}
