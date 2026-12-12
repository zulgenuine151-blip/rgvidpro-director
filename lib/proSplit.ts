// Pro Edit "satu video": potong video pengguna kepada N klip (ikut bilangan slot template), mengikut urutan masa.
// Setiap klip ~5 s diambil sama rata dari awal hingga akhir (elak 5% hujung), bahagian terlalu gelap dielakkan.
import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import { mkdir, rename, rm } from "fs/promises";
import { PRO_IN } from "./proEdit";
import { probe } from "./editing";
import { tooDark } from "./teaserCut";

const run = promisify(execFile);
export const PRO_MIN_SOURCE = 6; // saat minimum video sumber

export async function splitForTemplate(src: string, n: number, jobId: number): Promise<string[]> {
  const dur = (await probe(src)).duration;
  if (!(dur >= PRO_MIN_SOURCE)) throw new Error("video too short");
  const len = Math.min(dur, Math.max(4, Math.min(5, (dur * 0.9) / n + 1))); // ≥ 4 s supaya cukup untuk slot terpanjang; boleh bertindih bagi video pendek
  const margin = Math.min(dur * 0.05, Math.max(0, (dur - len) / 2));
  const span = Math.max(0, dur - len - 2 * margin);
  await mkdir(PRO_IN, { recursive: true });
  const ids: string[] = [];
  for (let k = 0; k < n; k++) {
    let at = margin + (n > 1 ? (span * k) / (n - 1) : span / 2);
    // Elak bingkai terlalu gelap (cth awal/akhir rakaman): cuba anjak sedikit ke hadapan
    for (let tries = 0; tries < 2 && (await tooDark(src, at + len / 2)); tries++) at = Math.min(dur - len, at + len * 0.6);
    const id = `p${Date.now()}${k}j${jobId}`;
    const part = path.join(PRO_IN, `${id}.part.mp4`), out = path.join(PRO_IN, `${id}.mp4`);
    await run("ffmpeg", ["-y", "-v", "error", "-ss", at.toFixed(2), "-i", src, "-t", len.toFixed(2),
      "-vf", "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))',setsar=1",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", part], { timeout: 180000 });
    await rename(part, out);
    ids.push(id);
  }
  return ids;
}

export async function dropInputs(ids: string[]) {
  for (const id of ids) await rm(path.join(PRO_IN, `${id}.mp4`), { force: true });
}
