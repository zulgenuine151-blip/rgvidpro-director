// Sahkan kunci Swdbot (swd_…) dengan api.swdbot.io, sama seperti menu 🔑 API Key.
import { cleanKey } from "@/lib/userkey";

const BASE = (process.env.SWDBOT_API_BASE || "https://api.swdbot.io/api/v1").replace(/\/$/, "");

export function tidyKey(raw: string): string {
  let k = String(raw || "").trim().replace(/^authorization\s*[:=]\s*/i, "").replace(/^bearer\s+/i, "");
  k = k.replace(/^["'`<\[(]+|["'`>\]),;.]+$/g, "");
  const m = k.match(/swd_[^\s"'`<>,;()\[\]]+/);
  return cleanKey(m ? m[0] : k);
}

export const KEY_RE = /^swd_[\x21-\x7E]{8,190}$/;
export const keyHint = (k: string) => `${k.slice(0, 6)}…${k.slice(-4)}`;

/** Throws a user-facing Error when api.swdbot.io does not accept the key. */
export async function verifyKey(k: string, fetchImpl: typeof fetch = fetch): Promise<number> {
  if (/…|\.\.\.|\*{3,}/.test(k)) throw new Error("This key looks shortened or hidden (… or ***). Copy the FULL key from api.swdbot.io and paste it again.");
  if (!KEY_RE.test(k)) throw new Error("Paste the full Swdbot API key from api.swdbot.io (it starts with swd_).");
  let r: Response;
  try { r = await fetchImpl(`${BASE}/credits`, { cache: "no-store", signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${k}`, Accept: "application/json" } }); }
  catch { throw new Error("Can't reach Swdbot right now. Try again in a minute."); }
  const d: any = await r.json().catch(() => null);
  if (r.status === 401 || r.status === 403) throw new Error("api.swdbot.io did not accept this key. Copy the full key again from the API Keys page.");
  if (!r.ok || !d) throw new Error(`Can't reach Swdbot right now (${r.status}). Try again in a minute.`);
  return Number(d?.credits ?? d?.data?.credits ?? 0);
}
