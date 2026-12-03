// Kunci API Swdbot milik pengguna: disimpan dalam cookie httpOnly di pelayar pengguna sahaja (tidak disimpan di pelayan).
import { cookies } from "next/headers";
import { createHash } from "crypto";

export const KEY_COOKIE = "swd_key";
export const cleanKey = (k: string) => k.replace(/[^\x21-\x7E]/g, "");
export const ownerOf = (k: string) => createHash("sha256").update(k).digest("hex").slice(0, 24);

export function userKey(): string | null {
  try {
    const v = cookies().get(KEY_COOKIE)?.value;
    return v ? cleanKey(decodeURIComponent(v)) || null : null;
  } catch { return null; }
}

export function currentOwner(): string | null {
  const k = userKey();
  return k ? ownerOf(k) : null;
}

// Job lama (sebelum ada pemilik) dianggap milik kunci pelayan asal
const LEGACY = process.env.SWDBOT_API_KEY ? ownerOf(cleanKey(process.env.SWDBOT_API_KEY)) : null;
export function owns(job: { owner?: string | null } | null | undefined, owner: string | null) {
  return !!job && !!owner && (job.owner || LEGACY) === owner;
}

export const NO_KEY = "Sila sambung kunci API Swdbot anda dahulu (menu 🔑 Kunci API). Video akan menggunakan kredit akaun Swdbot anda sendiri.";
