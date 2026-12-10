import { readFile, mkdir, writeFile, rename } from "fs/promises";
import { existsSync } from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { AD_COVERS } from "@/lib/adCovers";

export const runtime = "nodejs";
const run = promisify(execFile);

// Gambar contoh template iklan: dimuat turun sekali dari Swdbot, dikecilkan ke 640 px, kemudian dihidang dari cakera
export async function GET(_req: Request, { params }: { params: { slug: string } }) {
  const id = AD_COVERS[params.slug];
  if (!id || !/^[a-z0-9-]+$/.test(params.slug)) return new Response("Not found", { status: 404 });
  const dir = path.join(MEDIA_DIR, "tpl-covers"), file = path.join(dir, `${params.slug}.jpg`);
  if (!existsSync(file)) {
    try {
      await mkdir(dir, { recursive: true });
      const r = await fetch(`https://swdbot.io/media/${id}.png`, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) return new Response("Not found", { status: 404 });
      const raw = path.join(dir, `${params.slug}.src`), tmp = path.join(dir, `${params.slug}.tmp.jpg`);
      await writeFile(raw, Buffer.from(await r.arrayBuffer()));
      await run("ffmpeg", ["-y", "-i", raw, "-vf", "scale=640:-2", "-q:v", "4", tmp], { timeout: 60000 });
      await rename(tmp, file);
    } catch { return new Response("Not found", { status: 404 }); }
  }
  return new Response(await readFile(file), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=604800" } });
}
