import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { getJob, updateJob } from "@/lib/db";
import { MEDIA_DIR } from "@/lib/media";
import { currentOwner, owns, userKey } from "@/lib/userkey";
import { captionState, setCaptions, captionVideo } from "@/lib/captions";
import { loadFilm, saveFilm } from "@/lib/film";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// GET: keadaan kapsyen; ?srt=1 muat turun fail sari kata (.srt)
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (new URL(req.url).searchParams.get("srt")) {
    try {
      const srt = await readFile(path.join(MEDIA_DIR, `${id}.srt`));
      return new Response(srt, { headers: { "Content-Type": "application/x-subrip; charset=utf-8", "Content-Disposition": `attachment; filename="rgvidpro-${id}.srt"` } });
    } catch { return NextResponse.json({ error: "No captions yet" }, { status: 404 }); }
  }
  return NextResponse.json(captionState(id));
}

// POST {on:true|false}: hidup/matikan kapsyen (percuma, tanpa jana semula). Jika belum ada, kapsyen dijana.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || !owns(job, currentOwner()) || job.status !== "completed") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const on = !!(await req.json().catch(() => ({}))).on;
  const st = captionState(id);
  let ok: boolean;
  if (on && !st.has) ok = (await captionVideo(id, { userKey: userKey(), note: `video #${id}` })).ok;
  else ok = st.on === on ? true : await setCaptions(id, on);
  // Ingat pilihan supaya cantuman semula / edit tidak mengubahnya
  if (job.template === "long-film") { const f = await loadFilm(id); if (f) { f.captions = on; await saveFilm(f); } }
  if (job.template === "long-film") await updateJob(id, {}); // kemas kini masa (pemain video muat semula)
  else await updateJob(id, { inputs: { ...job.inputs, captions: on ? "on" : "off" } });
  return ok ? NextResponse.json(captionState(id)) : NextResponse.json({ error: on ? "No speech was heard, so there are no captions" : "Could not change captions" }, { status: 400 });
}
