// Bunyi automatik Seed Audio 1.5 (Nereo) untuk video tunggal (template & kotak prompt):
// selepas video siap, jana SFX + ambien + muzik (dan dialog jika diberi), kemudian gabung ke dalam video.
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, readFile, writeFile, rename, rm } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { MEDIA_DIR } from "./media";
import { probe } from "./editing";
import { updateJob } from "./db";
import { nereoKey, submitAudio, audioStatus, downloadAudio, NO_NEREO } from "./nereo";

const run = promisify(execFile);
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "storage");
const MAX_TRIES = 3;

export interface SoundCtx { template: string; prompt: string; inputs: Record<string, string>; dialog?: string; lang?: string }
export interface SoundState { status: "pending" | "submitted" | "done" | "failed"; ctx: SoundCtx; statusUrl?: string; tries: number; error?: string; voices?: string[] }
const file = (id: number) => path.join(DATA_DIR, "sound", `${id}.json`);

export async function saveSound(id: number, s: SoundState) {
  await mkdir(path.dirname(file(id)), { recursive: true });
  await writeFile(file(id) + ".tmp", JSON.stringify(s));
  await rename(file(id) + ".tmp", file(id));
}
export async function loadSound(id: number): Promise<SoundState | null> {
  try { return JSON.parse(await readFile(file(id), "utf8")); } catch { return null; }
}
export const soundActive = (s: SoundState | null) => !!s && (s.status === "pending" || s.status === "submitted");

// Rasa bunyi ikut jenis template
const LOOK: Record<string, string> = {
  "product-ad": "modern upbeat commercial music; crisp satisfying product sound effects (soft whooshes, sparkles, liquid or texture sounds) synced to the motion",
  "ugc-ad": "natural indoor ambience of the location, casual and authentic; light trendy background music kept low",
  "real-estate": "elegant calm ambient music; soft room tone, distant birds or city hum outside",
  "food": "close-up cooking foley (sizzling, pouring, crunching, plating) synced to the action; warm cafe ambience; light acoustic music",
  "social-content": "playful sound effects that punctuate the action; trendy upbeat music",
  "short-film": "cinematic score matching the genre; realistic foley and ambience for the scene",
  "micro-drama": "dramatic TV-drama score with tension stings at emotional beats; realistic room ambience and foley",
  "music-video": "a full instrumental music track in the chosen genre, strong beat that drives the visuals",
  "brand-film": "warm inspiring music building gently; subtle real-world ambience",
  "explainer": "clean light corporate music; soft UI pops and whooshes on transitions",
  "trailer": "epic trailer score with deep impacts, risers and a big hit at the end",
  "photo-animate": "subtle ambience fitting the scene; soft gentle music",
};

export function soundPrompt(o: { template: string; prompt: string; inputs: Record<string, string>; seconds: number; dialog?: string; lang?: string }) {
  const lang = o.lang || "the same language the lines are written in";
  const genre = o.inputs.genre || o.inputs.vibe || o.inputs.mood || o.inputs.emotion || "";
  const parts = (o.dialog || "").split(/\s*;\s*|\n+/).map((x) => x.trim()).filter(Boolean);
  const start = 0.8, end = Math.max(start + 1, o.seconds - 0.8), step = parts.length ? (end - start) / parts.length : 0;
  const speech = parts.map((p, k) => {
    const m = /^([^:："]{1,30})\s*[:：]\s*(.+)$/.exec(p);
    const who = m ? m[1].trim() : "";
    const narr = /narator|narrator|suara latar|voice ?over/i.test(who);
    return `[${(start + k * step).toFixed(1)}s:${(start + (k + 1) * step - 0.2).toFixed(1)}s] ${narr ? "An off-screen narrator" : who || "The person on screen"} says in ${lang}: ${(m ? m[2] : p).trim()}`;
  });
  return [
    `Audio for a ${o.seconds}-second video, as one natural mix that follows the on-screen action.`,
    `What the video shows: ${o.prompt.slice(0, 1400)}`,
    `Sound style: ${LOOK[o.template] || "fitting natural ambience, foley synced to the action, and background music matching the mood"}${genre ? `; mood/genre: ${genre}` : ""}.`,
    speech.length ? `Speech (natural Malaysian pronunciation; say only these lines, music ducked under the voice):\n${speech.join("\n")}` : "No speech or singing — sound effects, ambience and music only.",
  ].join("\n").slice(0, 3000);
}

const g = globalThis as any;
const busy: Set<number> = g.__rgSoundBusy || (g.__rgSoundBusy = new Set());
const last: Map<number, number> = g.__rgSoundLast || (g.__rgSoundLast = new Map());

async function finish(id: number, note: string | null) {
  await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: note });
}

// Dipanggil oleh poll status job (kunci Nereo pengguna ada dalam cookie permintaan)
export async function soundTick(id: number) {
  if (busy.has(id) || Date.now() - (last.get(id) || 0) < 10000) return;
  busy.add(id); last.set(id, Date.now());
  try {
    const s = await loadSound(id);
    if (!s || !soundActive(s)) return;
    const video = path.join(MEDIA_DIR, `${id}.mp4`);
    if (!existsSync(video)) return;
    const key = nereoKey();
    if (!key) { s.status = "failed"; s.error = NO_NEREO; await saveSound(id, s); await finish(id, `Video ready without Seed Audio sound: ${NO_NEREO}`); return; }
    const seconds = Math.max(1, Math.round((await probe(video)).duration || 5));

    if (s.status === "pending") {
      try {
        s.tries++;
        const r = await submitAudio(key, { prompt: soundPrompt({ ...s.ctx, seconds }), duration: seconds, reference_audio_urls: s.voices });
        s.statusUrl = r.statusUrl; s.status = "submitted"; s.error = undefined;
      } catch (e: any) {
        s.error = e.message;
        if (/Insufficient|rejected/i.test(e.message) || s.tries >= MAX_TRIES) s.status = "failed";
      }
    } else if (s.status === "submitted") {
      try {
        const st = await audioStatus(key, s.statusUrl!);
        if (st.state === "completed") {
          const mp3 = path.join(MEDIA_DIR, `${id}.audio.mp3`), tmp = path.join(MEDIA_DIR, `${id}.mix.mp4`);
          await writeFile(mp3, await downloadAudio(key, st.url!));
          // Gantikan trek audio; video tidak dikod semula
          await run("ffmpeg", ["-y", "-i", video, "-i", mp3, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", "aresample=44100,apad", "-c:a", "aac", "-b:a", "160k", "-t", String(seconds), "-movflags", "+faststart", tmp], { timeout: 180000 });
          await rename(tmp, video);
          await rm(mp3, { force: true });
          s.status = "done";
        } else if (st.state === "failed") {
          s.error = st.error; s.status = s.tries >= MAX_TRIES ? "failed" : "pending";
        }
      } catch (e: any) { s.error = e.message; if (/rejected/i.test(e.message)) s.status = "failed"; }
    }
    await saveSound(id, s);
    if (s.status === "done") await finish(id, null);
    else if (s.status === "failed") await finish(id, `Video ready, but Seed Audio sound failed: ${s.error || "error"}`.slice(0, 500));
    else await updateJob(id, { status: "processing", progress: 95, error: "Video ready · generating Seed Audio 1.5 sound…" });
  } finally {
    busy.delete(id);
  }
}
