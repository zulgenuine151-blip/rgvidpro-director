import { createReadStream, existsSync, statSync } from "fs";
import { Readable } from "stream";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// URL rawak (tidak boleh diteka) supaya SWD Voice boleh membaca contoh suara
export async function GET(_: Request, { params }: { params: { token: string } }) {
  if (!/^[a-f0-9]{32}$/.test(params.token)) return new Response("Not found", { status: 404 });
  const mp3 = path.join(MEDIA_DIR, "voices", `${params.token}.mp3`), mp4 = path.join(MEDIA_DIR, "voices", `${params.token}.mp4`);
  const f = existsSync(mp3) ? mp3 : mp4;
  if (!existsSync(f)) return new Response("Not found", { status: 404 });
  return new Response(Readable.toWeb(createReadStream(f)) as any, {
    headers: { "Content-Type": f === mp3 ? "audio/mpeg" : "video/mp4", "Content-Length": String(statSync(f).size), "Cache-Control": "private, max-age=3600" },
  });
}
