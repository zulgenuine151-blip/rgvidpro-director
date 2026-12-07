import { createReadStream, existsSync, statSync } from "fs";
import { Readable } from "stream";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// URL rawak (tidak boleh diteka) supaya SWD Voice boleh membaca contoh suara
export async function GET(_: Request, { params }: { params: { token: string } }) {
  // Token boleh berakhir dengan .mp4 / .mp3 (sesetengah pembekal mahu sambungan fail dalam URL)
  const m = /^([a-f0-9]{32})(?:\.(?:mp4|mp3))?$/.exec(params.token);
  if (!m) return new Response("Not found", { status: 404 });
  const token = m[1];
  const mp3 = path.join(MEDIA_DIR, "voices", `${token}.mp3`), mp4 = path.join(MEDIA_DIR, "voices", `${token}.mp4`);
  const f = existsSync(mp3) ? mp3 : mp4;
  if (!existsSync(f)) return new Response("Not found", { status: 404 });
  return new Response(Readable.toWeb(createReadStream(f)) as any, {
    headers: { "Content-Type": f === mp3 ? "audio/mpeg" : "video/mp4", "Content-Length": String(statSync(f).size), "Cache-Control": "private, max-age=3600" },
  });
}
