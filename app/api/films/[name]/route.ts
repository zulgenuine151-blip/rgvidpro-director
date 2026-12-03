import { createReadStream, statSync } from "fs";
import path from "path";
import { Readable } from "stream";
import { MEDIA_DIR } from "@/lib/media";

export const runtime = "nodejs";

// Hidang filem yang dicantum (sokong Range untuk seek)
export async function GET(req: Request, { params }: { params: { name: string } }) {
  if (!/^film-\d+$/.test(params.name)) return new Response("Tidak dijumpai", { status: 404 });
  const file = path.join(MEDIA_DIR, `${params.name}.mp4`);
  let size: number;
  try { size = statSync(file).size; } catch { return new Response("Tidak dijumpai", { status: 404 }); }
  const base = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Disposition": `inline; filename="rgvidpro-${params.name}.mp4"` };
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
