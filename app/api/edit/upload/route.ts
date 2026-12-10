import { NextResponse } from "next/server";
import { createWriteStream } from "fs";
import { mkdir, rm, rename } from "fs/promises";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { probe } from "@/lib/editing";
import { currentOwner, NO_KEY } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_BYTES = 300 * 1024 * 1024;

// Muat naik video untuk diedit. Body: bait mentah fail video (MP4/MOV/WEBM)
export async function POST(req: Request) {
  if (!currentOwner()) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  if (!req.body) return NextResponse.json({ error: "No file" }, { status: 400 });
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_BYTES) return NextResponse.json({ error: "Video melebihi 300 MB" }, { status: 413 });
  const id = `u${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const dir = path.join(MEDIA_DIR, "uploads");
  await mkdir(dir, { recursive: true });
  const raw = path.join(dir, `${id}.src`);
  const out = path.join(dir, `${id}.mp4`);
  let seen = 0;
  const limit = new Transform({
    transform(chunk, _e, cb) { seen += chunk.length; cb(seen > MAX_BYTES ? new Error("Video melebihi 300 MB") : null, chunk); },
  });
  try {
    await pipeline(Readable.fromWeb(req.body as any), limit, createWriteStream(raw));
    // Rakaman pelayar (WebM dari MediaRecorder, cth face mesh) tiada durasi dalam pengepala — jadi semak durasi
    // SELEPAS ditukar ke MP4. Fail yang lebih panjang daripada 10 minit dipotong semasa penukaran.
    const pre = await probe(raw).catch(() => null);
    if (pre && pre.duration > 600) throw new Error("Maximum video length is 10 minutes");
    // Tukar ke MP4 H.264 supaya boleh dimainkan & dipotong dengan tepat
    const { execFile } = await import("child_process");
    await new Promise<void>((res, rej) => execFile("ffmpeg", ["-y", "-fflags", "+genpts", "-i", raw, "-t", "600", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:a", "aac", "-movflags", "+faststart", out + ".part.mp4"], { timeout: 280000 }, (e) => (e ? rej(new Error("Video could not be read")) : res())));
    await rename(out + ".part.mp4", out);
    const info = await probe(out);
    if (info.duration < 2) throw new Error("Video terlalu pendek");
    return NextResponse.json({ source: id, url: `/api/edit/source/${id}`, ...info });
  } catch (e: any) {
    await rm(out, { force: true });
    return NextResponse.json({ error: e.message || "Upload failed" }, { status: 400 });
  } finally {
    await rm(raw, { force: true });
  }
}
