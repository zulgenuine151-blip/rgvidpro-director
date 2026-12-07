// Bunyi automatik SWD Voice untuk video tunggal (template & kotak prompt):
// selepas video siap, jana SFX + ambien + muzik (dan dialog jika diberi), kemudian gabung ke dalam video.
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, readFile, writeFile, rename, rm } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { MEDIA_DIR } from "./media";
import { probe } from "./editing";
import { voicePitch } from "./film";
import { updateJob } from "./db";
import { nereoKey, submitAudio, audioStatus, downloadAudio, NO_NEREO, AUDIO_PER_SEC_USD } from "./nereo";
import { userKey, usdToCredits } from "./userkey";
import { chargeCredits } from "./swdbot";
import { captionVideo } from "./captions";

// SWD Voice guna kunci pentadbir → caj kredit Swdbot pengguna (kos + markup), idempoten
async function chargeVoice(id: number, seconds: number, tag: string) {
  const k = userKey();
  if (!k) return;
  try { await chargeCredits(k, usdToCredits(seconds * AUDIO_PER_SEC_USD), `SWD Voice · video #${id}`, `rgvid-sound-${id}-${tag}`); } catch {}
}
import { generate, type GenerateInput, audioRefOk } from "./swdbot";
import { publishAudio, publicOrigin, lipsyncPrompt } from "./publicAudio";

const run = promisify(execFile);
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "storage");
const MAX_TRIES = 3;

export interface SoundCtx { template: string; prompt: string; inputs: Record<string, string>; dialog?: string; lang?: string }
// first: audio dijana DAHULU, kemudian video dijana dengan audio itu sebagai rujukan (@Audio1) supaya lip-sync tepat
export type GenSpec = Omit<GenerateInput, "idempotencyKey">;
export interface SoundState {
  status: "pending" | "submitted" | "video" | "done" | "failed"; ctx: SoundCtx; statusUrl?: string; tries: number; error?: string; voices?: string[];
  first?: boolean; gen?: GenSpec; param?: string; origin?: string; noLip?: boolean; audioUrl?: string;
}
const file = (id: number) => path.join(DATA_DIR, "sound", `${id}.json`);

export async function saveSound(id: number, s: SoundState) {
  await mkdir(path.dirname(file(id)), { recursive: true });
  await writeFile(file(id) + ".tmp", JSON.stringify(s));
  await rename(file(id) + ".tmp", file(id));
}
export async function loadSound(id: number): Promise<SoundState | null> {
  try { return JSON.parse(await readFile(file(id), "utf8")); } catch { return null; }
}
export const soundActive = (s: SoundState | null) => !!s && (s.status === "pending" || s.status === "submitted" || s.status === "video");
export const soundFirstWaiting = (s: SoundState | null) => !!s?.first && (s.status === "pending" || s.status === "submitted");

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
  "film-teaser": "dark minimal teaser score: low drones, heartbeat pulses, eerie silence, one sharp hit before the cut to black",
  "event-promo": "high-energy hype music with risers, drops and crowd cheers; whooshes on transitions",
  "fashion-lookbook": "stylish runway beat (deep house / chic pop); footsteps and fabric swishes",
  "beauty-ad": "soft elegant music; gentle sparkles, liquid drops and pump sounds on the product shots",
  "festive-greeting": "warm traditional festive music fitting the celebration; family chatter and ambience",
  "car-ad": "powerful cinematic music; engine roar, tyre and wind whooshes on the passes",
  "travel-promo": "uplifting adventurous music; waves, birds, wind and city ambience matching the places",
  "fitness": "pumping workout music with heavy beat; breathing, impacts and weights clanking",
  "kids-story": "playful gentle children's music; cute cartoon sound effects",
  "app-launch": "modern upbeat tech music; UI taps, pops and whooshes on screen moments",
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
    speech.length ? `Speech (natural native pronunciation for the language; say only these lines, each inside its time window, music ducked under the voice):\n${speech.join("\n")}` : "No speech or singing — sound effects, ambience and music only.",
  ].join("\n").slice(0, 3000);
}

const g = globalThis as any;
const busy: Set<number> = g.__rgSoundBusy || (g.__rgSoundBusy = new Set());
const last: Map<number, number> = g.__rgSoundLast || (g.__rgSoundLast = new Map());

async function finish(id: number, note: string | null) {
  const c = await captionVideo(id, { userKey: userKey(), note: `video #${id}` });
  if (c.ok) note = [note, "Captions added."].filter(Boolean).join(" ");
  await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: note });
}

// Dipanggil oleh poll status job (kunci SWD Voice pengguna ada dalam cookie permintaan)
export async function soundTick(id: number) {
  if (busy.has(id) || Date.now() - (last.get(id) || 0) < 10000) return;
  busy.add(id); last.set(id, Date.now());
  try {
    const s = await loadSound(id);
    if (!s || !soundActive(s)) return;
    if (s.first) { await firstTick(id, s); return; }
    const video = path.join(MEDIA_DIR, `${id}.mp4`);
    if (!existsSync(video)) return;
    const key = nereoKey();
    if (!key) { s.status = "failed"; s.error = NO_NEREO; await saveSound(id, s); await finish(id, `Video ready without SWD Voice sound: ${NO_NEREO}`); return; }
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
          await chargeVoice(id, seconds, `m${s.tries}`);
        } else if (st.state === "failed") {
          s.error = st.error; s.status = s.tries >= MAX_TRIES ? "failed" : "pending";
        }
      } catch (e: any) { s.error = e.message; if (/rejected/i.test(e.message)) s.status = "failed"; }
    }
    await saveSound(id, s);
    if (s.status === "done") await finish(id, null);
    else if (s.status === "failed") await finish(id, `Video ready, but SWD Voice sound failed: ${s.error || "error"}`.slice(0, 500));
    else await updateJob(id, { status: "processing", progress: 95, error: "Video ready · generating SWD Voice sound…" });
  } finally {
    busy.delete(id);
  }
}

// Hantar video ke Swdbot. Dengan lip-sync, audio SWD Voice dihantar sebagai rujukan @Audio1.
async function startVideo(id: number, s: SoundState, audioUrl?: string) {
  const g = s.gen!;
  const speech = !!s.ctx.dialog?.trim();
  const tryGen = async (lip: boolean) => generate({
    ...g, idempotencyKey: `rgvid-${id}${lip ? "-lip" : ""}`,
    prompt: lip ? lipsyncPrompt(g.prompt, speech) : g.prompt,
    extra: lip ? { ...(g.extra || {}), generate_audio: true, [s.param!]: s.param === "audio_url" ? audioUrl : [audioUrl] } : g.extra,
  });
  let r;
  if (audioUrl && s.param && audioRefOk(g.model, g.duration || 5, (g.image_urls || []).length)) {
    try { r = await tryGen(true); }
    catch (e: any) {
      if (/429|concurrent|402|Insufficient|401/i.test(e.message)) throw e;
      s.noLip = true; r = await tryGen(false); // model tolak rujukan audio: video biasa, audio tetap digabung
    }
  } else { if (audioUrl) s.noLip = true; r = await tryGen(false); }
  await updateJob(id, { provider_job_id: r.jobId, status: "processing", progress: 10, error: audioUrl && !s.noLip ? "SWD Voice ready · generating video lip-synced to it…" : "Generating video…" });
}

async function firstTick(id: number, s: SoundState) {
  const mp3 = path.join(MEDIA_DIR, `${id}.audio.mp3`);
  const video = path.join(MEDIA_DIR, `${id}.mp4`);
  const seconds = Math.max(1, Math.round(s.gen?.duration || 5));
  const key = nereoKey();
  try {
    if (s.status === "pending" || s.status === "submitted") {
      if (!key) { await startVideo(id, s); s.status = "failed"; s.error = NO_NEREO; await saveSound(id, s); return; }
      if (s.status === "pending") {
        try {
          s.tries++;
          const r = await submitAudio(key, { prompt: soundPrompt({ ...s.ctx, seconds }), duration: seconds, reference_audio_urls: s.voices });
          s.statusUrl = r.statusUrl; s.status = "submitted"; s.error = undefined;
          await updateJob(id, { status: "processing", progress: 4, error: "Generating SWD Voice first (voice, SFX, music) so the video can lip-sync to it…" });
        } catch (e: any) {
          s.error = e.message;
          if (/Insufficient|rejected/i.test(e.message) || s.tries >= MAX_TRIES) { await startVideo(id, s); s.status = "failed"; }
        }
      } else if (s.audioUrl) {
        await startVideo(id, s, s.audioUrl); s.status = "video"; // cuba semula hantar video (cth selepas 429)
      } else {
        const st = await audioStatus(key, s.statusUrl!);
        if (st.state === "completed") {
          await mkdir(MEDIA_DIR, { recursive: true });
          await writeFile(mp3, await downloadAudio(key, st.url!));
          s.audioUrl = await publishAudio(mp3, s.origin || publicOrigin(), seconds);
          await saveSound(id, s);
          await startVideo(id, s, s.audioUrl); s.status = "video";
        } else if (st.state === "failed") {
          s.error = st.error;
          if (s.tries >= MAX_TRIES) { await startVideo(id, s); s.status = "failed"; } else s.status = "pending";
        }
      }
      await saveSound(id, s);
      if (s.status === "failed") await updateJob(id, { error: `SWD Voice failed (${s.error || "error"}) — generating the video without it` .slice(0, 500) });
      return;
    }
    // status "video": tunggu video siap, kemudian gantikan trek audio dengan audio SWD Voice yang sama (masa 0:00 sepadan)
    if (!existsSync(video) || !existsSync(mp3)) return;
    const tmp = path.join(MEDIA_DIR, `${id}.mix.mp4`);
    const pv = await probe(video);
    const dur = Math.max(1, pv.duration || seconds);
    // Video dijana DARI audio SWD Voice (lip-sync) dan ada trek audio sendiri: model menjana suara itu serentak dengan bibir — kekalkan
    let keepOwn = false;
    if (!s.noLip && s.audioUrl && pv.audio) {
      const [pc, ps] = await Promise.all([voicePitch(video), voicePitch(mp3)]);
      keepOwn = pc != null && ps != null && pc / ps > 0.75 && pc / ps < 1.33;
    }
    if (keepOwn) {
      await rm(mp3, { force: true });
      s.status = "done"; await saveSound(id, s);
      await chargeVoice(id, seconds, "first");
      await finish(id, null);
      return;
    }
    await run("ffmpeg", ["-y", "-i", video, "-i", mp3, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", "aresample=44100,apad", "-c:a", "aac", "-b:a", "160k", "-t", String(dur), "-movflags", "+faststart", tmp], { timeout: 180000 });
    await rename(tmp, video);
    await rm(mp3, { force: true });
    s.status = "done"; await saveSound(id, s);
    await chargeVoice(id, seconds, "first");
    await finish(id, s.noLip ? "This model could not take the audio as a lip-sync reference, so the SWD Voice sound was added afterwards." : null);
  } catch (e: any) {
    s.error = e.message; await saveSound(id, s);
    await updateJob(id, { error: `Temporary error: ${e.message}`.slice(0, 500) });
  }
}
