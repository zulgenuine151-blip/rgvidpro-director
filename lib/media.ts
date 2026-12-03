// Simpan video siap ke storan VPS (hasil Swdbot perlukan kunci API untuk dimuat turun,
// jadi browser user tidak boleh terus guna URL Swdbot).
import { mkdir, writeFile, rename } from "fs/promises";
import path from "path";
import { downloadResult } from "./swdbot";

export const MEDIA_DIR = process.env.MEDIA_DIR || path.join(process.cwd(), "storage", "videos");

export async function saveVideo(jobId: number, providerJobId: string, mediaPath?: string): Promise<string> {
  const res = await downloadResult(providerJobId, mediaPath);
  await mkdir(MEDIA_DIR, { recursive: true });
  const final = path.join(MEDIA_DIR, `${jobId}.mp4`);
  const tmp = final + ".part";
  await writeFile(tmp, Buffer.from(await res.arrayBuffer()));
  await rename(tmp, final);
  return `/api/media/${jobId}`;
}
