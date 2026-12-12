// Fail input order Pro Edit: MEDIA_DIR/pro/in/<uploadId>.<ext> (video atau gambar asal, tidak ditukar)
import path from "path";
import { existsSync, readdirSync } from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
import { MEDIA_DIR } from "./media";

const run = promisify(execFile);

/** Lebar & tinggi SEPERTI DIPAPARKAN (ambil kira putaran video telefon) → landscape / portrait. */
export async function displaySize(file: string): Promise<{ width: number; height: number; orientation: "landscape" | "portrait" }> {
  const { stdout } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_streams", "-of", "json", file]);
  const s = (JSON.parse(stdout).streams || [])[0] || {};
  let w = Number(s.width) || 0, h = Number(s.height) || 0;
  const rot = Number((s.side_data_list || []).find((d: any) => d.rotation != null)?.rotation ?? s.tags?.rotate ?? 0);
  if (Math.abs(rot) % 180 === 90) [w, h] = [h, w];
  return { width: w, height: h, orientation: w >= h ? "landscape" : "portrait" };
}

export const PRO_IN = path.join(MEDIA_DIR, "pro", "in");
export const PRO_OUT = path.join(MEDIA_DIR, "pro", "out");
export const PRO_EXT = ["mp4", "mov", "m4v", "webm", "jpg", "jpeg", "png", "webp"];

export function proInput(id: string): string | null {
  if (!/^p\d+[a-z0-9]*$/.test(id)) return null;
  if (!existsSync(PRO_IN)) return null;
  const f = readdirSync(PRO_IN).find((n) => n.startsWith(id + "."));
  return f ? path.join(PRO_IN, f) : null;
}
