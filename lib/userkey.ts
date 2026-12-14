// Kunci API Swdbot milik pengguna: disimpan dalam cookie httpOnly di pelayar pengguna sahaja (tidak disimpan di pelayan).
import { cookies } from "next/headers";
import { createHash } from "crypto";
import { AsyncLocalStorage } from "async_hooks";

// Kerja latar (pemasa filem) tiada cookie: kunci diberi melalui konteks ini
const keyCtx: AsyncLocalStorage<string> = (globalThis as any).__rgKeyCtx || ((globalThis as any).__rgKeyCtx = new AsyncLocalStorage<string>());
export const withKey = <T>(key: string, fn: () => Promise<T>) => keyCtx.run(key, fn);

export const KEY_COOKIE = "swd_key";
export const cleanKey = (k: string) => k.replace(/[^\x21-\x7E]/g, "");
export const ownerOf = (k: string) => createHash("sha256").update(k).digest("hex").slice(0, 24);

export function userKey(): string | null {
  const bg = keyCtx.getStore();
  if (bg) return bg;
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

export const NO_KEY = "Please connect your Swdbot API key first (🔑 API Key menu). Videos use your own Swdbot account credits.";

// ── Kunci pembekal (bukan Swdbot): HANYA pentadbir yang tetapkan, melalui pemboleh ubah persekitaran (Coolify).
// Pengguna biasa tidak boleh memasukkan kunci ini. Semasa peralihan, kunci lama dalam cookie pelayar
// pentadbir masih diterima supaya sistem tidak terhenti sebelum env ditetapkan.
export const ADMIN_OWNERS = new Set((process.env.ADMIN_OWNERS || "e0f29bea07f4b5e29ac8e45b").split(/[,\s]+/).filter(Boolean).concat(LEGACY ? [LEGACY] : []));
export const isAdmin = () => { const o = currentOwner(); return !!o && ADMIN_OWNERS.has(o); };
export function houseKey(envNames: string[], cookieName: string): string | null {
  for (const n of envNames) { const v = cleanKey(process.env[n] || ""); if (v.length >= 12) return v; }
  try {
    if (!isAdmin()) return null;
    const v = cookies().get(cookieName)?.value;
    return v ? cleanKey(decodeURIComponent(v)) || null : null;
  } catch { return null; }
}
// Kredit Swdbot untuk kos pembekal (USD): kos + markup (lalai 20%), RM0.25 sekredit, USD→MYR 4.4
const MARKUP = 1 + (process.env.HOUSE_MARKUP_PERCENT && Number.isFinite(Number(process.env.HOUSE_MARKUP_PERCENT)) ? Number(process.env.HOUSE_MARKUP_PERCENT) : 20) / 100;
const USD_MYR = Number(process.env.USD_MYR) > 0 ? Number(process.env.USD_MYR) : 4.4;
const CREDIT_MYR = Number(process.env.SWD_CREDIT_MYR) > 0 ? Number(process.env.SWD_CREDIT_MYR) : 0.25;
export const usdToCredits = (usd: number) => Math.max(0.01, Math.ceil(((usd * MARKUP * USD_MYR) / CREDIT_MYR) * 100) / 100);
// Kos pembekal dalam Rupiah → kredit Swdbot (lalai Rp4,400 = RM1)
const IDR_PER_MYR = Number(process.env.IDR_PER_MYR) > 0 ? Number(process.env.IDR_PER_MYR) : 4400;
export const idrToCredits = (rp: number) => Math.max(0.01, Math.ceil(((rp / IDR_PER_MYR) * MARKUP / CREDIT_MYR) * 100) / 100);
