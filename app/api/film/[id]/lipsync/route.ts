import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { lipsyncEstimate, startLipsync } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Lip-sync semula filem yang sudah siap (SWD Voice video lip sync).
// GET: anggaran kos · POST {confirm:true}: mula (kos ditolak daripada baki SWD Voice pengguna)
async function guard(id: number) {
  const job = await getJob(id);
  return !!job && job.template === "long-film" && owns(job, currentOwner());
}
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!(await guard(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try { return NextResponse.json(await lipsyncEstimate(id)); }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }); }
}
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  if (!(await guard(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm the cost first" }, { status: 400 });
  const n = await startLipsync(id);
  if (!n) return NextResponse.json({ error: "Nothing to lip-sync (film must be finished, with SWD Voice sound)" }, { status: 400 });
  return NextResponse.json({ started: n });
}
