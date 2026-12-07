import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { fixRepeats, loadFilm, heardText } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Cari babak yang dialognya berulang dan jana semula babak itu sahaja (hanya pemilik)
// ?scene=N: paparkan apa yang didengar dalam babak itu (diagnostik pemilik)
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const f = await loadFilm(id), i = Number(new URL(req.url).searchParams.get("scene"));
  const s = f?.scenes.find((x) => x.i === i);
  if (!f || !s) return NextResponse.json({ error: "No such scene" }, { status: 404 });
  try { return NextResponse.json({ heard: await heardText(f, s) }); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const r = await fixRepeats(id);
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: 400 });
}
