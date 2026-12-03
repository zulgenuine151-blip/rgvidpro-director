import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { setMute } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Matikan dialog satu babak yang bibirnya tak sepadan, kemudian filem dicantum semula
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const ok = await setMute(id, Number(b.scene), b.mute !== false);
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Wait until the film is finished, then try again" }, { status: 400 });
}
