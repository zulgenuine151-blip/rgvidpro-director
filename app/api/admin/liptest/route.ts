// Pentadbir sahaja: uji model lip-sync pada SATU shot Music Video (atas kredit pentadbir), tanpa mengubah filem pengguna.
// POST {id, i, model} → hantar klip asal (sebelum lip-sync) + vokal slot; GET ?id&i&model → semak / ambil hasil; GET ?file=… → mainkan.
import { NextResponse } from "next/server";
import { existsSync, createReadStream, statSync } from "fs";
import { mkdir, readFile, writeFile, rm } from "fs/promises";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { Readable } from "stream";
import { isAdmin } from "@/lib/userkey";
import { loadFilm, songRef, slotOf } from "@/lib/film";
import { MEDIA_DIR } from "@/lib/media";
import { uploadFile, lipsyncJob, jobStatus, downloadResult } from "@/lib/swdbot";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const run = promisify(execFile);
const DIR = path.join(MEDIA_DIR, "liptest");
const safe = (x: string) => x.replace(/[^a-z0-9._-]/gi, "");
const jobs: Map<string, string> = (globalThis as any).__lipTest || ((globalThis as any).__lipTest = new Map());

export async function POST(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const { id, i, model } = await req.json().catch(() => ({}));
  const f = await loadFilm(Number(id));
  const s = f?.scenes.find((x) => x.i === Number(i));
  if (!f || !s) return NextResponse.json({ error: "Shot not found" }, { status: 404 });
  const dir = path.join(MEDIA_DIR, "films", String(f.id));
  const pre = [path.join(dir, `${s.i}.prelip.mp4`), path.join(dir, `${s.i}.mp4`)].find((x) => existsSync(x));
  const ref = songRef(f, s);
  if (!pre || !ref) return NextResponse.json({ error: "Clip or vocal part missing" }, { status: 400 });
  await mkdir(DIR, { recursive: true });
  const tag = `${f.id}-${s.i}`, slot = slotOf(f, s);
  const vIn = path.join(DIR, `${tag}-before.mp4`), aIn = path.join(DIR, `${tag}-vocals.mp3`);
  if (!existsSync(vIn)) {
    await run("ffmpeg", ["-nostdin", "-y", "-i", pre, "-vf", `scale=-2:'min(720,ih)',tpad=stop_mode=clone:stop_duration=${(slot + 1).toFixed(2)}`, "-an", "-t", slot.toFixed(3),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", vIn], { timeout: 240000 });
    await run("ffmpeg", ["-nostdin", "-y", "-i", ref, "-af", "apad", "-t", slot.toFixed(3), "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "128k", aIn], { timeout: 60000 });
  }
  const [video, audio] = await Promise.all([
    readFile(vIn).then((b) => uploadFile(b, "video/mp4", "video", `liptest-${tag}.mp4`)),
    readFile(aIn).then((b) => uploadFile(b, "audio/mpeg", "audio", `liptest-${tag}.mp3`)),
  ]);
  const m = safe(String(model || ""));
  const { jobId } = await lipsyncJob({ idempotencyKey: `rgvid-liptest-${tag}-${m}-${Date.now()}`, model: m, video, audio });
  jobs.set(`${tag}-${m}`, jobId);
  return NextResponse.json({ jobId, slot });
}

export async function GET(req: Request) {
  if (!isAdmin()) return NextResponse.json({ error: "Admin only" }, { status: 403 });
  const u = new URL(req.url);
  const file = u.searchParams.get("file");
  if (file) {
    const p = path.join(DIR, safe(file));
    if (!existsSync(p)) return NextResponse.json({ error: "No file" }, { status: 404 });
    return new Response(Readable.toWeb(createReadStream(p)) as any, { headers: { "Content-Type": p.endsWith(".mp3") ? "audio/mpeg" : "video/mp4", "Content-Length": String(statSync(p).size) } });
  }
  const tag = `${Number(u.searchParams.get("id"))}-${Number(u.searchParams.get("i"))}`, m = safe(u.searchParams.get("model") || "");
  const out = path.join(DIR, `${tag}-${m}.mp4`);
  if (existsSync(out)) return NextResponse.json({ state: "completed", file: `${tag}-${m}.mp4` });
  const jobId = jobs.get(`${tag}-${m}`);
  if (!jobId) return NextResponse.json({ error: "No test job" }, { status: 404 });
  const st = await jobStatus(jobId);
  if (st.state === "completed") {
    const res = await downloadResult(jobId, st.mediaPath);
    await writeFile(out, Buffer.from(await res.arrayBuffer()));
    return NextResponse.json({ state: "completed", file: `${tag}-${m}.mp4`, charged: st.charged });
  }
  return NextResponse.json({ state: st.state, error: st.error, progress: st.progress });
}
