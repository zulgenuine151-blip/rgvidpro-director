import { uaiKey } from "@/lib/universe";
import { nereoEditReady } from "@/lib/nereoEdit";
import { modelLabel } from "@/lib/brand";
import { NextResponse } from "next/server";
import { createReadStream, statSync } from "fs";
import { Readable } from "stream";
import { sourcePath, probe, familyOf } from "@/lib/editing";
import { getJob } from "@/lib/db";
import { currentOwner, owns } from "@/lib/userkey";
import { filmParts } from "@/lib/film";
import { cinKey } from "@/lib/cinapi";

// Bahagian video: babak filem panjang, atau potongan sama rata (≤15 s) untuk video lain
function evenParts(total: number) {
  const n = Math.max(1, Math.ceil(total / 15)), step = total / n;
  return Array.from({ length: n }, (_, k) => ({ label: `Part ${k + 1}`, text: "", start: Math.round(k * step * 10) / 10, end: Math.round(Math.min(total, (k + 1) * step) * 10) / 10 }));
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET ?info=1 → maklumat video (tempoh, saiz, model asal jika dari Projek Saya); tanpa info → strim video
export async function GET(req: Request, { params }: { params: { id: string } }) {
  if (/^\d+$/.test(params.id) && !owns(await getJob(Number(params.id)), currentOwner()))
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  const file = sourcePath(params.id);
  let size = 0;
  try { if (file) size = statSync(file).size; } catch {}
  if (!file || !size) return NextResponse.json({ error: "Video not found" }, { status: 404 });

  if (new URL(req.url).searchParams.get("info")) {
    const p = await probe(file);
    let model: string | null = null, parts: { label: string; text: string; start: number; end: number }[] | null = null;
    if (/^\d+$/.test(params.id)) {
      const job = await getJob(Number(params.id));
      model = job?.template === "edit-slot" ? job.inputs?.orig_model || null : job?.model || null;
      if (job?.template === "long-film") parts = await filmParts(job.id, p.duration).catch(() => null);
    }
    return NextResponse.json({ source: params.id, url: `/api/edit/source/${params.id}`, ...p, model: modelLabel(model) || null, family: model ? familyOf(model) : null, parts: parts?.length ? parts : evenParts(p.duration), smart: !!cinKey() || !!uaiKey() || nereoEditReady(), uai: !!uaiKey() });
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
