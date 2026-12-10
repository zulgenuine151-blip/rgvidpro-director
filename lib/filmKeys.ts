// Kunci API Swdbot pengguna, disimpan SEMENTARA & DISULITKAN (AES-256-GCM) semasa filem sedang berjalan sahaja,
// supaya pelayan boleh hantar shot seterusnya walaupun semua halaman ditutup. Dipadam sebaik filem siap / gagal.
// Rahsia penyulitan: env FILM_KEY_SECRET (disyorkan, di Coolify) atau fail rawak dalam storan data (chmod 600).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { mkdir, readFile, writeFile, rm, readdir } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { MEDIA_DIR } from "./media";

const DIR = path.join(MEDIA_DIR, ".film-keys");
let secretP: Promise<Buffer> | null = null;
function secret(): Promise<Buffer> {
  return (secretP ||= (async () => {
    const env = process.env.FILM_KEY_SECRET || "";
    if (env.length >= 16) return createHash("sha256").update(env).digest();
    await mkdir(DIR, { recursive: true, mode: 0o700 });
    const f = path.join(DIR, "secret");
    if (!existsSync(f)) await writeFile(f, randomBytes(32), { mode: 0o600 });
    return readFile(f);
  })());
}
const file = (id: number) => path.join(DIR, `${id}.key`);

export async function saveFilmKey(id: number, key: string) {
  if (!key || existsSync(file(id))) return;
  await mkdir(DIR, { recursive: true, mode: 0o700 });
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", await secret(), iv);
  const enc = Buffer.concat([c.update(key, "utf8"), c.final()]);
  await writeFile(file(id), Buffer.concat([iv, c.getAuthTag(), enc]), { mode: 0o600 });
}
export async function loadFilmKey(id: number): Promise<string | null> {
  try {
    const b = await readFile(file(id));
    const d = createDecipheriv("aes-256-gcm", await secret(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch { return null; }
}
export const dropFilmKey = (id: number) => rm(file(id), { force: true });
export async function filmKeyIds(): Promise<number[]> {
  const names = await readdir(DIR).catch(() => [] as string[]);
  return names.map((n) => /^(\d+)\.key$/.exec(n)?.[1]).filter(Boolean).map(Number);
}
