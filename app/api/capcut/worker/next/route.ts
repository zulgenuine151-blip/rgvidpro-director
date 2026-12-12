// Program PC studio: ambil order Pro Edit seterusnya (yang paling lama menunggu). Header X-Worker-Key.
import { NextResponse } from "next/server";
import { listJobs, updateJob } from "@/lib/db";
import { workerOk, proTemplate } from "@/lib/capcutTemplates";
import { proInput } from "@/lib/proEdit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STALE_MS = 45 * 60000; // order "sedang diedit" tanpa hasil selepas 45 minit → cuba semula

export async function GET(req: Request) {
  if (!workerOk(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const jobs = (await listJobs(5000)).filter((j) => j.model === "capcut-edit").reverse(); // paling lama dahulu
  const now = Date.now();
  const ready = (j: any) => !j.inputs.prep; // satu video: tunggu sehingga klip siap dipotong
  const next = jobs.find((j) => j.status === "queued" && ready(j))
    || jobs.find((j) => j.status === "processing" && now - new Date(j.updated_at).getTime() > STALE_MS && Number(j.inputs.tries || 0) < 2);
  if (!next) return NextResponse.json({ job: null });
  const t = proTemplate(next.template);
  const ids = String(next.inputs.files || "").split(",").filter(Boolean);
  if (!t || ids.length !== t.clips || ids.some((f) => !proInput(f))) {
    await updateJob(next.id, { status: "failed", error: "The uploaded files are missing — please send the order again. Nothing was charged." });
    return NextResponse.json({ job: null, skipped: next.id });
  }
  await updateJob(next.id, { status: "processing", progress: 20, error: "Our studio is editing your video…",
    inputs: { ...next.inputs, tries: String(Number(next.inputs.tries || 0) + 1) } });
  return NextResponse.json({
    job: {
      id: next.id, template: { id: t.id, name: t.name, clips: t.clips, favFromEnd: t.favFromEnd, orientation: t.orientation },
      files: ids.map((f, k) => ({ url: `/api/capcut/worker/file/${next.id}/${k}`, name: `slot${String(k + 1).padStart(2, "0")}.${proInput(f)!.split(".").pop()}` })),
    },
  });
}
