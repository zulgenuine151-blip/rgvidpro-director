// Fail input order Pro Edit: MEDIA_DIR/pro/in/<uploadId>.<ext> (video atau gambar asal, tidak ditukar)
import path from "path";
import { existsSync, readdirSync } from "fs";
import { MEDIA_DIR } from "./media";

export const PRO_IN = path.join(MEDIA_DIR, "pro", "in");
export const PRO_OUT = path.join(MEDIA_DIR, "pro", "out");
export const PRO_EXT = ["mp4", "mov", "m4v", "webm", "jpg", "jpeg", "png", "webp"];

export function proInput(id: string): string | null {
  if (!/^p\d+[a-z0-9]*$/.test(id)) return null;
  if (!existsSync(PRO_IN)) return null;
  const f = readdirSync(PRO_IN).find((n) => n.startsWith(id + "."));
  return f ? path.join(PRO_IN, f) : null;
}
