import { readFile } from "fs/promises";
import path from "path";
import { getJob } from "@/lib/db";
import { MEDIA_DIR } from "@/lib/media";
import { loadFilm } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Pemilik sahaja: klip mentah satu babak (video model / audio SWD Voice / audio yang diselaraskan) untuk semakan lip-sync
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return new Response("Not found", { status: 404 });
  const u = new URL(req.url);
  const i = Number(u.searchParams.get("i")), kind = u.searchParams.get("kind") || "video";
  if (u.searchParams.get("info")) {
    const f = await loadFilm(id);
    return Response.json({ model: f?.model, lipsync: f?.lipsync, duration: f?.duration, images: f?.imageUrls?.length, scenes: f?.scenes.map((s) => ({ i: s.i, line: s.line, noLip: s.noLip, status: s.status, aud: s.aud?.status })) });
  }
  const name = kind === "cue" ? `cue-${i}.mp3` : kind === "audio" ? `${i}.mp3` : kind === "sync" ? path.join("norm", `${i}.sync.wav`) : kind === "norm" ? path.join("norm", `${i}.mp4`) : `${i}.mp4`;
  if (!Number.isInteger(i) || i < 0) return new Response("Bad scene", { status: 400 });
  try {
    const buf = await readFile(path.join(MEDIA_DIR, "films", String(id), name));
    return new Response(buf, { headers: { "Content-Type": kind === "audio" || kind === "cue" ? "audio/mpeg" : kind === "sync" ? "audio/wav" : "video/mp4" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
