import { readFile, mkdir, writeFile, rename } from "fs/promises";
import { existsSync } from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { AD_COVERS } from "@/lib/adCovers";
import { MOTION_SAMPLES } from "@/lib/motionSamples";
import { ensureSample } from "@/lib/samples";

export const runtime = "nodejs";
const run = promisify(execFile);

// Gambar contoh template: dimuat turun sekali dari Swdbot (atau diambil dari bingkai video contoh jika template
// hanya ada klip, cth Recreate This), dikecilkan ke 640 px, kemudian dihidang dari cakera
export async function GET(_req: Request, { params }: { params: { slug: string } }) {
  const id = AD_COVERS[params.slug];
  if (!/^[a-z0-9-]+$/.test(params.slug) || (!id && !MOTION_SAMPLES[params.slug])) return new Response("Not found", { status: 404 });
  const dir = path.join(MEDIA_DIR, "tpl-covers"), file = path.join(dir, `${params.slug}.jpg`);
  if (!existsSync(file)) {
    try {
      await mkdir(dir, { recursive: true });
      const tmp = path.join(dir, `${params.slug}.${Date.now()}.tmp.jpg`);
      if (id) {
        const r = await fetch(`https://swdbot.io/media/${id}.png`, { signal: AbortSignal.timeout(30000) });
        if (!r.ok) return new Response("Not found", { status: 404 });
        const raw = path.join(dir, `${params.slug}.src`);
        await writeFile(raw, Buffer.from(await r.arrayBuffer()));
        await run("ffmpeg", ["-y", "-i", raw, "-vf", "scale=640:-2", "-q:v", "4", tmp], { timeout: 60000 });
      } else {
        const vid = await ensureSample(params.slug);
        if (!vid) return new Response("Not found", { status: 404 });
        // Teaser: bingkai dengan tagline di atas footage
        await run("ffmpeg", ["-y", "-ss", params.slug.startsWith("teaser-") ? "3.0" : "1.5", "-i", vid, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", tmp], { timeout: 60000 });
      }
      await rename(tmp, file);
    } catch { return new Response("Not found", { status: 404 }); }
  }
  return new Response(await readFile(file), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=604800" } });
}
