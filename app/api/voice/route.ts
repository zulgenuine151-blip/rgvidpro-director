import { NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, writeFile, rm } from "fs/promises";
import { randomBytes } from "crypto";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { currentOwner, NO_KEY } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const run = promisify(execFile);

// Muat naik contoh suara watak (MP3/WAV/M4A, 2–30 saat) → URL awam rawak untuk rujukan Seed Audio (@audio1…@audio6)
export async function POST(req: Request) {
  if (!currentOwner()) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const { data } = await req.json().catch(() => ({}));
  const m = /^data:(audio\/[\w.+-]+|video\/mp4);base64,(.+)$/.exec(String(data || ""));
  if (!m) return NextResponse.json({ error: "Format suara tidak disokong (guna MP3, WAV atau M4A)" }, { status: 400 });
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > 8 * 1024 * 1024) return NextResponse.json({ error: "Fail suara melebihi 8 MB" }, { status: 400 });
  const dir = path.join(MEDIA_DIR, "voices");
  await mkdir(dir, { recursive: true });
  const token = randomBytes(16).toString("hex");
  const src = path.join(dir, `${token}.src`), out = path.join(dir, `${token}.mp3`);
  try {
    await writeFile(src, bytes);
    await run("ffmpeg", ["-y", "-i", src, "-vn", "-t", "30", "-ac", "1", "-ar", "44100", "-b:a", "128k", out], { timeout: 60000 });
    const { stdout } = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]);
    const dur = Number(stdout.trim());
    if (!(dur >= 2)) { await rm(out, { force: true }); return NextResponse.json({ error: "Contoh suara mesti sekurang-kurangnya 2 saat" }, { status: 400 }); }
    const h = (k: string) => req.headers.get(k);
    const origin = process.env.PUBLIC_URL || `${h("x-forwarded-proto") || "https"}://${h("x-forwarded-host") || h("host")}`;
    return NextResponse.json({ url: `${origin.replace(/\/$/, "")}/api/voice/${token}`, seconds: Math.round(dur * 10) / 10 });
  } catch {
    return NextResponse.json({ error: "Fail suara tidak dapat dibaca" }, { status: 400 });
  } finally {
    await rm(src, { force: true });
  }
}
