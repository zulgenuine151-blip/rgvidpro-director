import { NextResponse } from "next/server";
import { getJob } from "@/lib/db";
import { retryFailed } from "@/lib/film";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Cuba semula babak filem yang gagal (hanya pemilik)
export async function POST(_: Request, { params }: { params: { id: string } }) {
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.template !== "long-film" || !owns(job, currentOwner())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const n = await retryFailed(id);
  return NextResponse.json({ retried: n });
}
