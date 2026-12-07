import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { fixRepeats } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Cari babak yang dialognya berulang dan jana semula babak itu sahaja (hanya pemilik)
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const r = await fixRepeats(id);
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: 400 });
}
