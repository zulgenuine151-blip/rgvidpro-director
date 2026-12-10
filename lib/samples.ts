// Video contoh / klip gerakan template: dimuat turun sekali dari Swdbot (swdbot.io/media) ke MEDIA_DIR/samples
import { existsSync } from "fs";
import { mkdir, writeFile, rename } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "./media";
import { MOTION_SAMPLES } from "./motionSamples";

export const samplePath = (slug: string) => path.join(MEDIA_DIR, "samples", `${slug}.mp4`);

export async function ensureSample(slug: string): Promise<string | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const file = samplePath(slug);
  if (existsSync(file)) return file;
  const key = MOTION_SAMPLES[slug];
  if (!key) return null;
  try {
    const r = await fetch(`https://swdbot.io/media/${key}.mp4`, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) return null;
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, Buffer.from(await r.arrayBuffer()));
    await rename(tmp, file);
    return file;
  } catch { return null; }
}
