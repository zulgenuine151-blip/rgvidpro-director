import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { setFilmMusic } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tambah / buang muzik latar SWD Voice pada filem yang sudah siap: { on: boolean }
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const ok = await setFilmMusic(id, b.on !== false);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Wait until the film is finished (and connect a SWD Music or SWD Voice key), then try again" }, { status: 400 });
}
