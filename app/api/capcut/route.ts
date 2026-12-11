// Pro Edit: hantar order ke giliran studio. { template, files: [uploadId, …ikut slot], title?, confirm }
// Harga 5 kredit Swdbot — baki disemak sekarang, dicaj hanya apabila video siap dihantar balik oleh studio.
import { NextResponse } from "next/server";
import { createJob, listJobs } from "@/lib/db";
import { credits } from "@/lib/swdbot";
import { saveFilmKey } from "@/lib/filmKeys";
import { currentOwner, userKey, NO_KEY } from "@/lib/userkey";
import { PRO_PRICE, PRO_TEMPLATES, proTemplate } from "@/lib/capcutTemplates";
import { proInput } from "@/lib/proEdit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const jobs = await listJobs(5000);
  const waiting = jobs.filter((j) => j.model === "capcut-edit" && (j.status === "queued" || j.status === "processing")).length;
  return NextResponse.json({ price: PRO_PRICE, waiting, templates: PRO_TEMPLATES.map(({ favFromEnd, ...t }) => t) });
}

export async function POST(req: Request) {
  const owner = currentOwner(), key = userKey();
  if (!owner || !key) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== true) return NextResponse.json({ error: "Please confirm first" }, { status: 400 });
  const t = proTemplate(String(b.template || ""));
  if (!t) return NextResponse.json({ error: "Choose a template" }, { status: 400 });
  const files: string[] = (Array.isArray(b.files) ? b.files : []).map(String);
  if (files.length !== t.clips) return NextResponse.json({ error: `This template needs exactly ${t.clips} file(s)` }, { status: 400 });
  if (files.some((f) => !proInput(f))) return NextResponse.json({ error: "Some files were not uploaded — please upload them again" }, { status: 400 });
  const have = await credits().catch(() => 0);
  if (have < PRO_PRICE) return NextResponse.json({ error: `Not enough Swdbot credits (needs ${PRO_PRICE}, you have ${have.toFixed(2)})` }, { status: 402 });

  const job = await createJob({
    template: t.id, model: "capcut-edit", prompt: `${t.name} — studio edit`, aspect: "16:9", owner,
    inputs: { template: t.name, files: files.join(","), clips: String(t.clips), title: String(b.title || "").slice(0, 60) },
  });
  // Kunci disimpan disulitkan sehingga video siap & dicaj (lib/filmKeys), kemudian dipadam
  await saveFilmKey(job.id, key);
  return NextResponse.json({ id: job.id });
}
