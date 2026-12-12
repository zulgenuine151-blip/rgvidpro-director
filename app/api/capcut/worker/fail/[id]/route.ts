// Program PC studio: order tidak dapat diedit. Body { error }. Tiada caj.
import { NextResponse } from "next/server";
import { getJob, updateJob } from "@/lib/db";
import { dropFilmKey } from "@/lib/filmKeys";
import { workerOk } from "@/lib/capcutTemplates";
import { proInput } from "@/lib/proEdit";
import { rm } from "fs/promises";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  if (!workerOk(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const id = Number(params.id);
  const job = await getJob(id);
  if (!job || job.model !== "capcut-edit") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (job.status === "failed" || job.status === "completed") return NextResponse.json({ ok: true, final: job.status });
  const b = await req.json().catch(() => ({}));
  const retry = b.retry === true && Number(job.inputs.tries || 0) < 2;
  if (retry) { await updateJob(id, { status: "queued", progress: null, error: null }); return NextResponse.json({ ok: true, requeued: true }); }
  console.log(`[pro-edit] #${id} failed: ${String(b.error || "").slice(0, 300)}`);
  await updateJob(id, { status: "failed", error: "Our studio could not finish this edit — please try again or choose another template. Nothing was charged." });
  await dropFilmKey(id);
  for (const f of [...String(job.inputs.files || "").split(","), String(job.inputs.source || "")]) { const p = proInput(f); if (p) await rm(p, { force: true }); }
  return NextResponse.json({ ok: true });
}
