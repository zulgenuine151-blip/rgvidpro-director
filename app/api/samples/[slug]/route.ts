import { createReadStream, statSync } from "fs";
import path from "path";
import { Readable } from "stream";
import { MEDIA_DIR } from "@/lib/media";
import { mkdir, writeFile, rename } from "fs/promises";
import { MOTION_SAMPLES } from "@/lib/motionSamples";

export const runtime = "nodejs";

// Hidang video contoh template (sokong Range)
export async function GET(req: Request, { params }: { params: { slug: string } }) {
  if (!/^[a-z0-9-]+$/.test(params.slug)) return new Response("Not found", { status: 404 });
  const file = path.join(MEDIA_DIR, "samples", `${params.slug}.mp4`);
  let size: number;
  try { size = statSync(file).size; } catch {
    // Video contoh Motion Transfer: dimuat turun sekali dari Swdbot, kemudian dihidang dari cakera
    const key = MOTION_SAMPLES[params.slug];
    if (!key) return new Response("Not found", { status: 404 });
    try {
      const r = await fetch(`https://swdbot.io/media/${key}.mp4`, { signal: AbortSignal.timeout(60000) });
      if (!r.ok) return new Response("Not found", { status: 404 });
      await mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await writeFile(tmp, Buffer.from(await r.arrayBuffer()));
      await rename(tmp, file);
      size = statSync(file).size;
    } catch { return new Response("Not found", { status: 404 }); }
  }
  const base = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=3600" };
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
