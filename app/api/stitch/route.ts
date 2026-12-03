import { NextResponse } from "next/server";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir, writeFile, rm } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const run = promisify(execFile);
const ALLOWED = /^https:\/\/(?:[a-z0-9-]+\.)*swdbot\.io\/.+\.mp4$/i;

// Cantum beberapa klip (babak) jadi satu filem. Body: { urls: string[] }
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const urls: string[] = Array.isArray(body.urls) ? body.urls.map(String) : [];
  if (urls.length < 2 || urls.length > 12 || !urls.every((u) => ALLOWED.test(u)))
    return NextResponse.json({ error: "Provide 2-12 .mp4 clip URLs from swdbot.io" }, { status: 400 });

  const name = `film-${Date.now()}`;
  const work = path.join(MEDIA_DIR, "tmp", name);
  await mkdir(work, { recursive: true });
  try {
    const parts: string[] = [];
    for (let i = 0; i < urls.length; i++) {
      const res = await fetch(urls[i], { signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error(`Clip ${i + 1} failed to download (${res.status})`);
      const p = path.join(work, `${i}.mp4`);
      await writeFile(p, Buffer.from(await res.arrayBuffer()));
      parts.push(p);
    }
    const list = path.join(work, "list.txt");
    await writeFile(list, parts.map((p) => `file '${p}'`).join("\n"));
    const out = path.join(MEDIA_DIR, `${name}.mp4`);
    try {
      await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", out]);
    } catch {
      // Jika codec berbeza, encode semula
      await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-movflags", "+faststart", out]);
    }
    return NextResponse.json({ url: `/api/films/${name}` });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
