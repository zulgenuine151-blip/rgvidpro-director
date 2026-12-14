import { createReadStream, statSync } from "fs";
import path from "path";
import { Readable } from "stream";
import { MEDIA_DIR } from "@/lib/media";
import { getJob } from "@/lib/db";
import { currentOwner, owns, isAdmin } from "@/lib/userkey";

export const runtime = "nodejs";

// Hidang video dengan sokongan Range (supaya boleh seek di pemain video)
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const id = String(Number(params.id));
  if (!isAdmin() && !owns(await getJob(Number(id)), currentOwner())) return new Response("Not found", { status: 404 });
  const file = path.join(MEDIA_DIR, `${id}.mp4`);
  let size: number;
  try { size = statSync(file).size; } catch { return new Response("Not found", { status: 404 }); }

  const range = req.headers.get("range");
  const base = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=86400",
    "Content-Disposition": `inline; filename="rgvidpro-${id}.mp4"` };
  if (range) {
    const [s, e] = range.replace("bytes=", "").split("-");
    const start = Number(s) || 0;
    const end = e ? Math.min(Number(e), size - 1) : size - 1;
    const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
    return new Response(stream, { status: 206, headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
  return new Response(stream, { headers: { ...base, "Content-Length": String(size) } });
}
