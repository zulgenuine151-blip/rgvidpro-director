import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { setFilmDialog } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Betulkan dialog babak filem yang sedang berjalan (pemilik sahaja). Body: { lines: (string|null)[] } — null = jangan ubah
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  if (!Array.isArray(b.lines)) return NextResponse.json({ error: "lines[] required" }, { status: 400 });
  const r = await setFilmDialog(id, b.lines);
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: 400 });
}
