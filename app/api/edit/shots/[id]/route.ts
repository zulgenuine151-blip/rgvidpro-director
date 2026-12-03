import { NextResponse } from "next/server";
import { sourcePath } from "@/lib/editing";
import { detectShots } from "@/lib/cut";
import { getJob } from "@/lib/db";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Senarai shot dalam video (untuk buang / senyapkan shot), termasuk ayat dialog jika video ialah filem
export async function GET(_: Request, { params }: { params: { id: string } }) {
  const job = /^\d+$/.test(params.id) ? await getJob(Number(params.id)) : null;
  if (/^\d+$/.test(params.id) && !owns(job, currentOwner())) return NextResponse.json({ error: "Video not found" }, { status: 404 });
  const src = sourcePath(params.id);
  if (!src) return NextResponse.json({ error: "Video not found" }, { status: 404 });
  try {
    return NextResponse.json(await detectShots(src, job?.template === "long-film" ? job.id : undefined));
  } catch (e: any) {
    return NextResponse.json({ error: `Could not read the video: ${e.message}`.slice(0, 300) }, { status: 500 });
  }
}
