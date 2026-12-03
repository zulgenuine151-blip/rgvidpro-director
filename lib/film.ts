// Enjin filem panjang: jana babak satu demi satu (maks 3 serentak), simpan, kemudian cantum jadi satu filem.
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, readFile, writeFile, rename, rm } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { MEDIA_DIR } from "./media";
import { generate, jobStatus, downloadResult, videoModels, type VideoModel } from "./swdbot";
import { updateJob } from "./db";
import { probe } from "./editing";
import { SCENE_SEC, LONG_SCENE_SEC } from "./filmPlan";
import type { Direction } from "./direction";
import { nereoKey, submitAudio, audioStatus, downloadAudio, NO_NEREO } from "./nereo";

const run = promisify(execFile);
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "storage");
const CONCURRENT = 3;
const MAX_TRIES = 3;

export interface SceneAudio { status: "pending" | "submitted" | "done" | "failed"; prompt: string; statusUrl?: string; tries: number; error?: string }
export interface Scene { i: number; text: string; line?: string; dir?: Direction; aud?: SceneAudio; prompt: string; status: "pending" | "submitted" | "done" | "failed"; job?: string; tries: number; error?: string }
export interface Film {
  id: number; model: string; aspect: string; resolution?: string; duration: number;
  imageUrls: string[]; scenes: Scene[]; stage: "scenes" | "stitching" | "done" | "failed"; created: string;
  title?: string; story?: string; character?: string; style?: string; lang?: string; audio?: boolean;
  sound?: "video" | "nereo"; voices?: { name: string; url: string }[]; voiceNotes?: string; // bunyi oleh Seed Audio 1.5 (Nereo)
}

const file = (id: number) => path.join(DATA_DIR, "films", `${id}.json`);
const clipDir = (id: number) => path.join(MEDIA_DIR, "films", String(id));

export async function saveFilm(f: Film) {
  await mkdir(path.dirname(file(f.id)), { recursive: true });
  await writeFile(file(f.id) + ".tmp", JSON.stringify(f));
  await rename(file(f.id) + ".tmp", file(f.id));
}
export async function loadFilm(id: number): Promise<Film | null> {
  try { return JSON.parse(await readFile(file(id), "utf8")); } catch { return null; }
}

// Model yang sesuai untuk filem: boleh jana 15 saat daripada teks, tanpa input wajib lain
export function filmCapable(m: VideoModel) {
  return m.params.includes("prompt") && !m.params.includes("model") && !/motion|avatar|swap|omnihuman|lipsync/.test(m.id)
    && m.durations.some((d) => d >= SCENE_SEC) && !m.required.some((r) => /image|video|audio/.test(r));
}
export async function filmModels() {
  return (await videoModels()).filter(filmCapable).sort((a, b) => (a.credits ?? 9e9) - (b.credits ?? 9e9));
  // (paparan dikumpul ikut keluarga di route plan; susunan di sini termurah dahulu)
}

// Model yang boleh hasilkan suara: ada pilihan generate_audio, atau keluarga yang menjana audio sendiri (Seedance 2.x, Veo)
export function audioCapable(m: VideoModel) {
  return m.params.includes("generate_audio") || /^seedance-2/.test(m.id) || /^veo/.test(m.id);
}

// Panjang babak: ikut pilihan pengguna (15/30) jika model sokong, jika tidak yang terpanjang ≤ pilihan
export function sceneDuration(m: VideoModel, want = SCENE_SEC) {
  const ok = m.durations.filter((d) => d <= want).sort((a, b) => b - a);
  return ok[0] ?? SCENE_SEC;
}
export const maxSceneSec = (m: VideoModel) => sceneDuration(m, LONG_SCENE_SEC);

// Anggaran kredit satu babak: guna jadual harga model jika ada, jika tidak skala harga asas ikut durasi
export function sceneCost(m: VideoModel, sec: number, resolution?: string): number | null {
  const p = m.pricing || {};
  const v = (resolution && p[`${resolution}:${sec}`]) ?? p[String(sec)];
  if (typeof v === "number") return v;
  if (m.credits == null) return null;
  const base = m.durations.length ? Math.min(...m.durations) : 5;
  return m.credits * (sec / base);
}

const g = globalThis as any;
const busy: Set<number> = g.__rgFilmBusy || (g.__rgFilmBusy = new Set());
const last: Map<number, number> = g.__rgFilmLast || (g.__rgFilmLast = new Map());

function report(f: Film) {
  const n = f.scenes.length;
  const done = f.scenes.filter((s) => s.status === "done").length;
  const act = f.scenes.filter((s) => s.status === "submitted").length;
  const bad = f.scenes.filter((s) => s.status === "failed").length;
  return { n, done, act, bad, progress: Math.round((done / n) * 90) };
}

// Dipanggil setiap kali halaman projek bertanya status (kunci API pengguna ada dalam cookie permintaan)
export async function filmTick(id: number) {
  if (busy.has(id) || Date.now() - (last.get(id) || 0) < 12000) return;
  busy.add(id); last.set(id, Date.now());
  try {
    const f = await loadFilm(id);
    if (!f || f.stage === "done" || f.stage === "failed") return;
    if (f.stage === "scenes") {
      // 1) semak babak yang sedang dijana
      for (const s of f.scenes.filter((x) => x.status === "submitted")) {
        try {
          const st = await jobStatus(s.job!);
          if (st.state === "completed") {
            const res = await downloadResult(s.job!, st.mediaPath);
            await mkdir(clipDir(id), { recursive: true });
            await writeFile(path.join(clipDir(id), `${s.i}.mp4`), Buffer.from(await res.arrayBuffer()));
            s.status = "done"; s.error = undefined;
          } else if (st.state === "failed") {
            s.error = st.error; s.status = s.tries >= MAX_TRIES ? "failed" : "pending";
          }
        } catch (e: any) { s.error = e.message; }
      }
      // 2) hantar babak seterusnya (ikut turutan), maks 3 serentak
      let active = f.scenes.filter((x) => x.status === "submitted").length;
      for (const s of f.scenes.filter((x) => x.status === "pending")) {
        if (active >= CONCURRENT) break;
        try {
          s.tries++;
          const { jobId } = await generate({
            idempotencyKey: `rgvid-film-${id}-${s.i}-${s.tries}`, model: f.model, prompt: s.prompt,
            duration: f.duration, aspect_ratio: f.aspect, resolution: f.resolution, image_urls: f.imageUrls,
            extra: f.audio ? { generate_audio: true } : undefined,
          });
          s.job = jobId; s.status = "submitted"; s.error = undefined; active++;
        } catch (e: any) {
          s.error = e.message;
          if (/429|serentak/.test(e.message)) { s.tries--; break; } // cuba lagi kemudian
          if (/402|tidak mencukupi|ditolak|401/.test(e.message)) { s.status = "failed"; break; }
          if (s.tries >= MAX_TRIES) s.status = "failed";
        }
      }
      // 3) bunyi Seed Audio 1.5 (Nereo) bagi babak yang videonya siap
      let audNote = "";
      if (f.sound === "nereo") audNote = await audioTick(f);
      const r = report(f);
      const audioWaiting = f.sound === "nereo" && f.scenes.some((s) => s.status === "done" && s.aud && (s.aud.status === "pending" || s.aud.status === "submitted"));
      if (r.done + r.bad === r.n && !audioWaiting) f.stage = r.done ? "stitching" : "failed";
      await saveFilm(f);
      const failNote = r.bad ? ` · ${r.bad} babak gagal` : "";
      if (f.stage === "failed") {
        await updateJob(id, { status: "failed", error: `Semua babak gagal: ${f.scenes.find((s) => s.error)?.error || "ralat"}`.slice(0, 500) });
        return;
      }
      if (f.stage === "scenes") {
        await updateJob(id, { status: "processing", progress: r.progress, error: `Babak ${r.done}/${r.n} siap · ${r.act} sedang dijana${audNote}${failNote}` });
        return;
      }
    }
    // 3) cantum semua babak
    await updateJob(id, { status: "processing", progress: 92, error: "Mencantum semua babak menjadi satu filem…" });
    const clips = f.scenes.filter((s) => s.status === "done")
      .map((s) => ({ video: path.join(clipDir(id), `${s.i}.mp4`), audio: path.join(clipDir(id), `${s.i}.mp3`) }))
      .filter((c) => existsSync(c.video))
      .map((c) => ({ video: c.video, audio: f.sound === "nereo" && existsSync(c.audio) ? c.audio : undefined }));
    await stitch(clips, path.join(MEDIA_DIR, `${id}.mp4`), path.join(clipDir(id), "norm"));
    f.stage = "done"; await saveFilm(f);
    const bad = f.scenes.filter((s) => s.status === "failed").map((s) => s.i + 1);
    const noAud = f.sound === "nereo" ? f.scenes.filter((s) => s.status === "done" && s.aud?.status === "failed").map((s) => s.i + 1) : [];
    const notes = [bad.length ? `Babak ${bad.join(", ")} gagal dijana dan dilangkau.` : "", noAud.length ? `Bunyi Seed Audio gagal untuk babak ${noAud.join(", ")} (${f.scenes.find((s) => s.aud?.error)?.aud?.error || "ralat"}).` : ""].filter(Boolean).join(" ");
    await updateJob(id, { status: "completed", progress: 100, result_url: `/api/media/${id}`, error: notes || null });
  } catch (e: any) {
    await updateJob(id, { error: `Ralat sementara: ${e.message}`.slice(0, 500) });
  } finally {
    busy.delete(id);
  }
}

const AUD_CONCURRENT = 3;
// Hantar / semak bunyi Seed Audio bagi setiap babak yang videonya sudah siap
async function audioTick(f: Film): Promise<string> {
  const key = nereoKey();
  const ready = f.scenes.filter((s) => s.status === "done" && s.aud);
  if (!key) {
    for (const s of ready) if (s.aud!.status === "pending" || s.aud!.status === "submitted") { s.aud!.status = "failed"; s.aud!.error = NO_NEREO; }
    return "";
  }
  for (const s of ready.filter((x) => x.aud!.status === "submitted")) {
    const a = s.aud!;
    try {
      const st = await audioStatus(key, a.statusUrl!);
      if (st.state === "completed") {
        await mkdir(clipDir(f.id), { recursive: true });
        await writeFile(path.join(clipDir(f.id), `${s.i}.mp3`), await downloadAudio(key, st.url!));
        a.status = "done"; a.error = undefined;
      } else if (st.state === "failed") {
        a.error = st.error; a.status = a.tries >= MAX_TRIES ? "failed" : "pending";
      }
    } catch (e: any) { a.error = e.message; if (/ditolak/.test(e.message)) a.status = "failed"; }
  }
  let active = ready.filter((x) => x.aud!.status === "submitted").length;
  for (const s of ready.filter((x) => x.aud!.status === "pending")) {
    if (active >= AUD_CONCURRENT) break;
    const a = s.aud!;
    try {
      a.tries++;
      const { statusUrl } = await submitAudio(key, { prompt: a.prompt, duration: f.duration, reference_audio_urls: (f.voices || []).map((v) => v.url) });
      a.statusUrl = statusUrl; a.status = "submitted"; a.error = undefined; active++;
    } catch (e: any) {
      a.error = e.message;
      if (/tidak mencukupi|ditolak/.test(e.message) || a.tries >= MAX_TRIES) a.status = "failed";
    }
  }
  const withAud = f.scenes.filter((s) => s.aud);
  const ok = withAud.filter((s) => s.aud!.status === "done").length;
  return ` · bunyi ${ok}/${withAud.length}`;
}

// Seragamkan semua klip (saiz, fps, audio) kemudian cantum tanpa encode semula
async function stitch(clips: { video: string; audio?: string }[], out: string, work: string) {
  if (!clips.length) throw new Error("Tiada babak untuk dicantum");
  await mkdir(work, { recursive: true });
  const first = await probe(clips[0].video);
  const W = first.width - (first.width % 2), H = first.height - (first.height % 2);
  const parts: string[] = [];
  for (let k = 0; k < clips.length; k++) {
    const c = clips[k];
    const p = await probe(c.video);
    const o = path.join(work, `${k}.mp4`);
    const v = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=24,format=yuv420p`;
    // Bunyi Seed Audio menggantikan audio klip; dipanjangkan dengan senyap jika lebih pendek, dipotong ikut panjang video
    const args = c.audio
      ? ["-y", "-i", c.video, "-i", c.audio, "-vf", v, "-map", "0:v", "-map", "1:a", "-af", "aresample=44100,apad", "-ac", "2", "-t", String(p.duration || 30)]
      : p.audio
      ? ["-y", "-i", c.video, "-vf", v, "-af", "aresample=44100", "-ac", "2"]
      : ["-y", "-i", c.video, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-vf", v, "-map", "0:v", "-map", "1:a", "-shortest"];
    await run("ffmpeg", [...args, "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-c:a", "aac", "-b:a", "128k", o], { timeout: 240000 });
    parts.push(o);
  }
  const list = path.join(work, "list.txt");
  await writeFile(list, parts.map((p) => `file '${p}'`).join("\n"));
  await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", out + ".part.mp4"], { timeout: 240000 });
  await rename(out + ".part.mp4", out);
  await rm(work, { recursive: true, force: true });
}
