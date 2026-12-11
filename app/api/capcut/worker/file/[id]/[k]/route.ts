// Program PC studio: muat turun fail slot ke-k bagi order. Header X-Worker-Key.
import { createReadStream, statSync } from "fs";
import { Readable } from "stream";
import { getJob } from "@/lib/db";
import { workerOk } from "@/lib/capcutTemplates";
import { proInput } from "@/lib/proEdit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string; k: string } }) {
  if (!workerOk(req)) return new Response("Forbidden", { status: 403 });
  const job = await getJob(Number(params.id));
  if (!job || job.model !== "capcut-edit") return new Response("Not found", { status: 404 });
  const id = String(job.inputs.files || "").split(",")[Number(params.k)];
  const file = id ? proInput(id) : null;
  if (!file) return new Response("Not found", { status: 404 });
  const size = statSync(file).size;
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: { "Content-Type": "application/octet-stream", "Content-Length": String(size) },
  });
}
