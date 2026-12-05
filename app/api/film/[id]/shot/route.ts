import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { setShotEdit } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Suntingan percuma satu shot (filem AI Director): { scene, cut?: boolean, flip?: boolean }
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  const ok = await setShotEdit(id, Number(b.scene), { cut: typeof b.cut === "boolean" ? b.cut : undefined, flip: typeof b.flip === "boolean" ? b.flip : undefined });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Wait until the film is finished, then try again" }, { status: 400 });
}
