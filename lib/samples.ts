// Video contoh / klip gerakan template: dimuat turun sekali dari Swdbot (swdbot.io/media) ke MEDIA_DIR/samples
import { existsSync } from "fs";
import { copyFile, mkdir, rename, rm, writeFile } from "fs/promises";
import path from "path";
import { MEDIA_DIR } from "./media";
import { MOTION_SAMPLES } from "./motionSamples";
import { teaserStyle } from "./teaserStyles";
import { renderTeaserCards } from "./teaserCards";

export const samplePath = (slug: string) => path.join(MEDIA_DIR, "samples", `${slug}.mp4`);

// Teaser Styles: footage contoh + kad tajuk sebenar (enjin yang sama seperti video pengguna), dirender SEKALI di pelayan
const TEASER_DEMO: Record<string, string> = {
  "teaser-action": "JALAN BESI", "teaser-glitch": "SISTEM", "teaser-mystery": "BAYANGAN", "teaser-epic": "HIKAYAT API",
  "teaser-drama": "JANJI TERAKHIR", "teaser-vengeance": "HUTANG DARAH", "teaser-titles": "SATU CERITA", "teaser-tech": "NEXUS",
  "teaser-event": "MALAM GEMILANG", "teaser-neon": "NEON NIGHTS", "teaser-travel": "PULAU", "teaser-inspire": "BANGKIT",
};
// Film Teaser (template asal) memakai footage & rupa gaya Mystery
const ALIAS: Record<string, string> = { "film-teaser": "teaser-mystery" };
TEASER_DEMO["film-teaser"] = "BAYANGAN";
let renderQ: Promise<unknown> = Promise.resolve();
const inflight = new Map<string, Promise<string | null>>();

async function download(key: string, file: string) {
  const r = await fetch(`https://swdbot.io/media/${key}.mp4`, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) return false;
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, Buffer.from(await r.arrayBuffer()));
  await rename(tmp, file);
  return true;
}

export async function ensureSample(slug: string): Promise<string | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const file = samplePath(slug);
  if (existsSync(file)) return file;
  const key = MOTION_SAMPLES[slug] || MOTION_SAMPLES[ALIAS[slug] || ""];
  if (!key) return null;
  if (inflight.has(slug)) return inflight.get(slug)!;
  const job = (async () => {
    try {
      const st = TEASER_DEMO[slug] ? teaserStyle(ALIAS[slug] || slug) : undefined;
      if (!st) return (await download(key, file)) ? file : null;
      const raw = path.join(path.dirname(file), `${slug}.raw.mp4`);
      if (!existsSync(raw) && !(await download(key, raw))) return null;
      // Satu render pada satu masa (CPU pelayan)
      const run = renderQ.then(async () => {
        const tmp = path.join(path.dirname(file), `${slug}.render.mp4`);
        await copyFile(raw, tmp);
        await renderTeaserCards(tmp, path.join(path.dirname(file), `${slug}-work`), { style: st, title: TEASER_DEMO[slug], lines: st.lines.slice(0, 2), release: st.release, cuts: [] });
        await rename(tmp, file);
        await rm(path.join(path.dirname(file), `${slug}-work`), { recursive: true, force: true });
      });
      renderQ = run.catch(() => {});
      await run;
      return file;
    } catch (e: any) { console.log(`[sample] ${slug}: ${e?.message || e}`); return null; }
    finally { inflight.delete(slug); }
  })();
  inflight.set(slug, job);
  return job;
}
