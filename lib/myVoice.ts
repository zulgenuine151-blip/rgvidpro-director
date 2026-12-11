// Suara Saya: pengguna klon suara sendiri SEKALI (5 kredit) dan guna semula dalam Music Video —
// vokal penyanyi dalam lagu yang dimuat naik ditukar kepada suara pengguna, kemudian dicampur semula dengan muzik.
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { mkdir, readFile, rm, writeFile } from "fs/promises";
import path from "path";
import { changeVoice, separateStems } from "./elevenlabs";

const run = promisify(execFile);
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "storage");
const dir = () => path.join(DATA_DIR, "myvoice");
const file = (owner: string) => path.join(dir(), `${owner.replace(/[^a-z0-9]/gi, "")}.json`);

/** Harga (kredit Swdbot): klon sekali, dan tukar vokal setiap minit lagu (asing stem + voice changer). */
export const VOICE_CLONE_CREDITS = Number(process.env.VOICE_CLONE_CREDITS) > 0 ? Number(process.env.VOICE_CLONE_CREDITS) : 5;
export const VOICE_SWAP_CREDITS_PER_MIN = Number(process.env.VOICE_SWAP_CREDITS_PER_MIN) > 0 ? Number(process.env.VOICE_SWAP_CREDITS_PER_MIN) : 3;
export const swapCredits = (sec: number) => Math.max(0.5, Math.ceil((sec / 60) * VOICE_SWAP_CREDITS_PER_MIN * 10) / 10);

export interface MyVoice { voiceId: string; name: string; created: string; sampleSec: number }

export async function getMyVoice(owner: string): Promise<MyVoice | null> {
  try { return JSON.parse(await readFile(file(owner), "utf8")); } catch { return null; }
}
export async function saveMyVoice(owner: string, v: MyVoice) {
  await mkdir(dir(), { recursive: true });
  await writeFile(file(owner), JSON.stringify(v));
}
export async function removeMyVoice(owner: string) {
  await rm(file(owner), { force: true });
}

async function meanDb(f: string): Promise<number | null> {
  try {
    const { stderr } = await run("ffmpeg", ["-hide_banner", "-i", f, "-af", "volumedetect", "-f", "null", "-"], { timeout: 120000 });
    const m = /mean_volume:\s*(-?[\d.]+) dB/.exec(stderr);
    return m ? Number(m[1]) : null;
  } catch { return null; }
}

/**
 * Tukar penyanyi dalam `song` (mp3, bermula 0:00) kepada suara `voiceId`.
 * Pulangkan campuran baharu (muzik + vokal baharu) dan vokal baharu sahaja (untuk lip-sync & lirik).
 */
export async function swapSongVoice(key: string, voiceId: string, song: string, outDir: string): Promise<{ mix: string; vocals: string }> {
  await mkdir(outDir, { recursive: true });
  const stems = await separateStems(key, await readFile(song));
  const origVoc = path.join(outDir, "stem-vocals.mp3"), music = path.join(outDir, "stem-music.mp3");
  await writeFile(origVoc, stems.vocals); await writeFile(music, stems.music);
  const newVoc = path.join(outDir, "my-vocals.mp3");
  await writeFile(newVoc, await changeVoice(key, voiceId, stems.vocals));
  // Samakan kekuatan vokal baharu dengan vokal asal supaya campuran seimbang
  const [a, b] = await Promise.all([meanDb(origVoc), meanDb(newVoc)]);
  const gain = a != null && b != null ? Math.max(-12, Math.min(12, a - b)) : 0;
  const mix = path.join(outDir, "my-song.mp3");
  const dur = (await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", song])).stdout.trim();
  await run("ffmpeg", ["-y", "-i", music, "-i", newVoc, "-filter_complex",
    `[1:a]aresample=44100,volume=${gain.toFixed(2)}dB,apad[v];[0:a]aresample=44100[m];[m][v]amix=inputs=2:normalize=0:duration=first,atrim=0:${dur},alimiter=limit=0.97[o]`,
    "-map", "[o]", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "192k", mix], { timeout: 300000 });
  if (!existsSync(mix)) throw new Error("Could not mix your voice with the music");
  return { mix, vocals: newVoc };
}
