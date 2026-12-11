// Pemilik sahaja: semua shot siap (klip mentah, ikut urutan) dalam satu ZIP — untuk disunting dalam CapCut / editor lain
import { createReadStream, existsSync } from "fs";
import { mkdir, stat } from "fs/promises";
import { Readable } from "stream";
import path from "path";
import { getJob } from "@/lib/db";
import { MEDIA_DIR } from "@/lib/media";
import { loadFilm } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";
import { writeZip } from "@/lib/zip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const safe = (s: string) => s.normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "film";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return new Response("Not found", { status: 404 });
  const f = await loadFilm(id);
  if (!f) return new Response("Not found", { status: 404 });
  const dir = path.join(MEDIA_DIR, "films", String(id));
  const shots = f.scenes.filter((s) => s.status === "done" && !s.cut && existsSync(path.join(dir, `${s.i}.mp4`)));
  if (!shots.length) return new Response("No finished shots yet", { status: 404 });
  const base = safe(job.inputs?.title || f.title || `film-${id}`);
  const entries: { name: string; file?: string; text?: string }[] = shots.map((s, k) => ({ name: `${base}/shot-${String(k + 1).padStart(2, "0")}.mp4`, file: path.join(dir, `${s.i}.mp4`) }));
  if (f.song && existsSync(f.song)) entries.push({ name: `${base}/song.mp3`, file: f.song });
  const lines = shots.map((s, k) => `shot-${String(k + 1).padStart(2, "0")}.mp4 — ${s.sec || f.duration}s${s.trimTo ? ` (cut at ${s.trimTo.toFixed(2)}s in the video)` : ""}\n   ${s.text.replace(/\s+/g, " ").slice(0, 220)}`);
  entries.push({ name: `${base}/READ-ME-CapCut.txt`, text: [
    `${job.inputs?.title || f.title} — ${shots.length} shots from SWD Vid Pro Director (#${id})`, "",
    "How to use with a CapCut template:",
    "1. Unzip this folder.",
    "2. In CapCut, open the template you want (e.g. search \"teaser\" or \"trailer\" in Templates) and tap \"Use template\".",
    "3. Pick the shots in order (shot-01, shot-02 …) for the template's slots. If the template has more slots than shots, reuse your strongest shots.",
    "4. Edit the template's text to your title, taglines and release date, then export.",
    "Tip: the shots still have the video model's own sound — mute them in CapCut if the template has its own music.",
    "Note: music inside CapCut templates is licensed by CapCut; check its terms before posting outside CapCut/TikTok.", "",
    "Shots:", ...lines, "",
  ].join("\n") });
  const tmpDir = path.join(MEDIA_DIR, "tmp");
  await mkdir(tmpDir, { recursive: true });
  const out = path.join(tmpDir, `clips-${id}-${Date.now()}.zip`);
  await writeZip(out, entries);
  const size = (await stat(out)).size;
  const rs = createReadStream(out);
  rs.on("close", () => { import("fs/promises").then((m) => m.rm(out, { force: true })).catch(() => {}); });
  return new Response(Readable.toWeb(rs) as unknown as ReadableStream, { headers: {
    "Content-Type": "application/zip", "Content-Length": String(size),
    "Content-Disposition": `attachment; filename="${base}-shots.zip"`, "Cache-Control": "no-store",
  } });
}
