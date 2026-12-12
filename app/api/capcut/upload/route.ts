// Pro Edit: muat naik satu fail untuk satu slot template (video atau gambar). Body: bait mentah fail.
// Header X-File-Name: nama fail asal (untuk jenis fail). Fail disimpan seperti asal — studio yang mengeditnya.
import { NextResponse } from "next/server";
import { createWriteStream } from "fs";
import { mkdir, rm, rename } from "fs/promises";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import path from "path";
import { probe } from "@/lib/editing";
import { PRO_IN, PRO_EXT, displaySize } from "@/lib/proEdit";
import { currentOwner, NO_KEY } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_BYTES = 300 * 1024 * 1024;
const IMAGE = new Set(["jpg", "jpeg", "png", "webp"]);

export async function POST(req: Request) {
  if (!currentOwner()) return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  if (!req.body) return NextResponse.json({ error: "No file" }, { status: 400 });
  const name = decodeURIComponent(req.headers.get("x-file-name") || "");
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (!PRO_EXT.includes(ext)) return NextResponse.json({ error: "Use an MP4/MOV video or a JPG/PNG/WEBP photo" }, { status: 400 });
  if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) return NextResponse.json({ error: "File is larger than 300 MB" }, { status: 413 });
  const id = `p${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  await mkdir(PRO_IN, { recursive: true });
  const part = path.join(PRO_IN, `${id}.part`);
  const out = path.join(PRO_IN, `${id}.${ext === "jpeg" ? "jpg" : ext}`);
  let seen = 0;
  const limit = new Transform({ transform(c, _e, cb) { seen += c.length; cb(seen > MAX_BYTES ? new Error("File is larger than 300 MB") : null, c); } });
  try {
    await pipeline(Readable.fromWeb(req.body as any), limit, createWriteStream(part));
    const info = await probe(part).catch(() => null);
    if (!info || !(info.width > 0)) throw new Error("This file could not be read — try another video or photo");
    const kind = IMAGE.has(ext) ? "image" : "video";
    if (kind === "video" && !(info.duration > 0.3)) throw new Error("This video is too short or could not be read");
    if (kind === "video" && info.duration > 600) throw new Error("Maximum video length is 10 minutes");
    const disp = await displaySize(part).catch(() => ({ width: info.width, height: info.height, orientation: info.width >= info.height ? "landscape" : "portrait" }));
    await rename(part, out);
    return NextResponse.json({ id, kind, name: name.slice(0, 80), duration: kind === "video" ? Math.round(info.duration * 10) / 10 : 0,
      width: disp.width, height: disp.height, orientation: disp.orientation });
  } catch (e: any) {
    await rm(part, { force: true });
    return NextResponse.json({ error: e.message || "Upload failed" }, { status: 400 });
  }
}
