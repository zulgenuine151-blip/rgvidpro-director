import { readFile, mkdir, writeFile, rename } from "fs/promises";
import { existsSync } from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { MEDIA_DIR } from "@/lib/media";
import { GENRES } from "@/lib/genres";

export const runtime = "nodejs";
const run = promisify(execFile);

// Gambar contoh genre Music Video: dimuat turun sekali dari Swdbot, dikecilkan ke 640 px, kemudian dihidang dari cakera
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const g = GENRES.find((x) => x.id === params.id);
  if (!g || !g.src) return new Response("Not found", { status: 404 });
  const dir = path.join(MEDIA_DIR, "genres"), file = path.join(dir, `${g.id}.jpg`);
  if (!existsSync(file)) {
    try {
      await mkdir(dir, { recursive: true });
      const r = await fetch(g.src, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) return new Response("Not found", { status: 404 });
      const raw = path.join(dir, `${g.id}.src`), tmp = path.join(dir, `${g.id}.tmp.jpg`);
      await writeFile(raw, Buffer.from(await r.arrayBuffer()));
      await run("ffmpeg", ["-y", "-i", raw, "-vf", "scale=640:-2", "-q:v", "4", tmp], { timeout: 60000 });
      await rename(tmp, file);
    } catch { return new Response("Not found", { status: 404 }); }
  }
  return new Response(await readFile(file), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=604800" } });
}
