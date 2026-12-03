import { NextResponse } from "next/server";
import { createReadStream, statSync } from "fs";
import { Readable } from "stream";
import { sourcePath, probe, familyOf } from "@/lib/editing";
import { getJob } from "@/lib/db";
import { currentOwner, owns } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET ?info=1 → maklumat video (tempoh, saiz, model asal jika dari Projek Saya); tanpa info → strim video
export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (/^\d+$/.test(params.id) && !owns(await getJob(Number(params.id)), currentOwner()))
    return NextResponse.json({ error: "Video tidak dijumpai" }, { status: 404 });
  const file = sourcePath(params.id);
  let size = 0;
  try { if (file) size = statSync(file).size; } catch {}
  if (!file || !size) return NextResponse.json({ error: "Video tidak dijumpai" }, { status: 404 });

  if (new URL(req.url).searchParams.get("info")) {
    const p = await probe(file);
    let model: string | null = null;
    if (/^\d+$/.test(params.id)) {
      const job = await getJob(Number(params.id));
      model = job?.template === "edit-slot" ? job.inputs?.orig_model || null : job?.model || null;
    }
    return NextResponse.json({ source: params.id, url: `/api/edit/source/${params.id}`, ...p, model, family: model ? familyOf(model) : null });
  }

  const base = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "no-cache" };
  const range = req.headers.get("range");
  if (range) {
    const [s, e] = range.replace("bytes=", "").split("-");
    const start = Number(s) || 0;
    const end = e ? Math.min(Number(e), size - 1) : size - 1;
    return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream,
      { status: 206, headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { ...base, "Content-Length": String(size) } });
}
