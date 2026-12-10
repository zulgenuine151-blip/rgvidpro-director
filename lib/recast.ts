// SWD Motion Transfer · Recast — diilhamkan aliran kerja sumber terbuka "Genjustsu" (TEIN, lesen MIT):
//  1) video asal (atau versi face-mesh yang disediakan dalam pelayar) dipotong ikut had enjin
//  2) vokal diasingkan (SWD Music / ElevenLabs Voice Isolator), dinaikkan +3 semiton tanpa ubah tempo,
//     dan dibenamkan dalam video yang dihantar ke Seedance (panduan lip-sync; tiada fail audio berasingan)
//  3) bila hasil siap: audio hasil dibuang & SELURUH audio asal dipulihkan
import { execFile } from "child_process";
import { promisify } from "util";
import { existsSync } from "fs";
import { mkdir, readFile, writeFile, rename, rm } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "./media";
import { cutSegment, probe } from "./editing";
import { elKey, isolateVoice } from "./elevenlabs";

const run = promisify(execFile);
const ff = (args: string[], timeout = 240000) => run("ffmpeg", ["-y", "-loglevel", "error", ...args], { timeout, maxBuffer: 1 << 24 });
const dir = () => path.join(MEDIA_DIR, "motion");
export const origAudioPath = (jobId: number) => path.join(dir(), `${jobId}.orig.m4a`);

async function hasAudio(file: string) {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]);
  return stdout.trim().length > 0;
}

// +3 semiton (×1.189207) dengan tempo dikekalkan: naikkan kadar sampel, kemudian perlahankan semula
const PITCH_UP_3 = "aresample=48000,asetrate=57082,aresample=48000,atempo=0.840896";

export async function prepareRecastInput(jobId: number, src: string, prepared: string | null, sec: number): Promise<{ file: string; note: string }> {
  const work = path.join(MEDIA_DIR, "tmp", `recast-${jobId}`);
  await mkdir(work, { recursive: true });
  await mkdir(dir(), { recursive: true });
  const vid = path.join(work, "video.mp4");
  let base = prepared || src;
  if (prepared) {
    // Video mesh dirakam bingkai demi bingkai dalam pelayar (masa rakaman ≠ masa sebenar): selaraskan
    // durasinya semula dengan video sumber supaya gerak bibir tepat dengan audio
    const [p, s] = await Promise.all([probe(prepared), probe(src)]);
    if (p.duration > 0 && s.duration > 0 && Math.abs(p.duration - s.duration) > 0.1) {
      const f = (s.duration / p.duration).toFixed(6);
      const retimed = path.join(work, "mesh-retimed.mp4");
      await ff(["-i", prepared, "-an", "-vf", `setpts=PTS*${f},fps=24`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", retimed]);
      base = retimed;
    }
  }
  await cutSegment(base, 0, sec, vid);
  const out = path.join(work, "seedance-input.mp4");
  if (!(await hasAudio(src))) {
    await ff(["-i", vid, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
    return { file: out, note: "no audio in source" };
  }
  // Audio asal (untuk dipulihkan pada video akhir)
  await ff(["-i", src, "-t", String(sec), "-vn", "-ac", "2", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", origAudioPath(jobId)]);
  // Vokal sahaja jika SWD Music disambung; jika tidak, audio penuh digunakan sebagai panduan
  let vocals = path.join(work, "orig.mp3"), note = "vocals isolated";
  await ff(["-i", origAudioPath(jobId), "-c:a", "libmp3lame", "-b:a", "192k", vocals]);
  const key = elKey();
  if (key) {
    try { const v = path.join(work, "vocals.mp3"); await writeFile(v, await isolateVoice(key, await readFile(vocals), "recast.mp3")); vocals = v; }
    catch { note = "vocal isolation failed — full audio used as lip-sync guide"; }
  } else note = "SWD Music not connected — full audio used as lip-sync guide";
  const pitched = path.join(work, "pitched.m4a");
  await ff(["-i", vocals, "-af", PITCH_UP_3, "-c:a", "aac", "-b:a", "160k", pitched]);
  await ff(["-i", vid, "-i", pitched, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "-movflags", "+faststart", out]);
  return { file: out, note };
}

export async function cleanupRecast(jobId: number) {
  await rm(path.join(MEDIA_DIR, "tmp", `recast-${jobId}`), { recursive: true, force: true });
}

// Hasil siap: buang audio janaan, pulihkan audio asal (bingkai terakhir ditahan jika hasil lebih pendek)
export async function restoreRecastAudio(jobId: number): Promise<boolean> {
  const orig = origAudioPath(jobId), res = path.join(MEDIA_DIR, `${jobId}.mp4`), flag = path.join(dir(), `${jobId}.restored`);
  if (!existsSync(orig) || !existsSync(res) || existsSync(flag)) return false;
  const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", orig]);
  const dur = Number(stdout.trim()) || (await probe(res)).duration;
  const tmp = res + ".audio.mp4";
  await ff(["-i", res, "-i", orig, "-filter_complex", "[0:v]tpad=stop_mode=clone:stop_duration=30[v]", "-map", "[v]", "-map", "1:a:0",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-t", dur.toFixed(3), "-movflags", "+faststart", tmp], 300000);
  await rename(tmp, res);
  await writeFile(flag, new Date().toISOString());
  return true;
}
