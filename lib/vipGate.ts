// Long Film (/filem) is for swdbot.io VIP members only.
//
// The user's own Swdbot API key (cookie) tells us their api.swdbot.io account; its
// email is then checked against swdbot.io, which answers only {vip, expiresAt}
// (POST /api/internal/astra-vip, server-to-server, X-Astra-Secret).
//
// Env:
//   SWDBOT_VIP_SECRET  same value as ASTRA_VIP_SECRET on swdbot.io (>= 32 chars).
//                      Without it the check is OFF (everyone allowed), so a deploy
//                      before the secret is set never locks paying users out.
//   SWDBOT_VIP_URL     default https://swdbot.io
import { NextResponse } from "next/server";
import { userKey, isAdmin, NO_KEY } from "./userkey";

const SITE = (process.env.SWDBOT_VIP_URL || "https://swdbot.io").replace(/\/+$/, "");
const API_ORIGIN = "https://api.swdbot.io";
const secret = () => String(process.env.SWDBOT_VIP_SECRET || "").trim();
export const vipCheckEnabled = () => secret().length >= 32;

export const VIP_PRICING_URL = `${SITE}/pricing`;
export const NOT_VIP_MESSAGE =
  "Long Film is for SWDBOT VIP members only. Activate the VIP package on swdbot.io with the same email as your API account, then try again.";

type Status = { vip: boolean | null; expiresAt?: string | null; reason?: "no_key" | "no_account" | "unconfigured" | "error" };

// Short cache per key so page loads and API calls don't hit both sites every time.
const cache: Map<string, { at: number; s: Status }> =
  (globalThis as any).__rgVipCache || ((globalThis as any).__rgVipCache = new Map());
const TTL_OK = 5 * 60 * 1000;
const TTL_NO = 60 * 1000;

async function fetchJson(url: string, init: RequestInit): Promise<{ status: number; json: any }> {
  const r = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(10000) });
  let json: any = null;
  try { json = await r.json(); } catch { }
  return { status: r.status, json };
}

/** VIP status of the account behind the current user's Swdbot API key. */
export async function vipStatus(): Promise<Status> {
  if (!vipCheckEnabled()) return { vip: true, reason: "unconfigured" };
  const key = userKey();
  if (!key) return { vip: null, reason: "no_key" };
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.s.vip ? TTL_OK : TTL_NO)) return hit.s;

  let s: Status;
  try {
    const me = await fetchJson(`${API_ORIGIN}/api/me`, { headers: { Authorization: `Bearer ${key}` } });
    const email = typeof me.json?.email === "string" ? me.json.email.trim().toLowerCase() : "";
    if (me.status === 401 || !email) {
      s = { vip: false, reason: "no_account" };
    } else {
      const v = await fetchJson(`${SITE}/api/internal/astra-vip`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Astra-Secret": secret() },
        body: JSON.stringify({ email }),
      });
      if (v.status !== 200 || typeof v.json?.vip !== "boolean") {
        console.warn("[vipGate] swdbot.io check failed", v.status);
        return { vip: null, reason: "error" }; // not cached; try again next time
      }
      s = { vip: v.json.vip, expiresAt: v.json.expiresAt || null };
    }
  } catch (e: any) {
    console.warn("[vipGate] check error", e?.message);
    return { vip: null, reason: "error" };
  }
  cache.set(key, { at: Date.now(), s });
  return s;
}

/** For API routes: a 403/401/503 response when the user may not use Long Film, else null. */
export async function vipGate(): Promise<NextResponse | null> {
  if (isAdmin()) return null;
  const s = await vipStatus();
  if (s.vip === true) return null;
  if (s.reason === "no_key") return NextResponse.json({ error: NO_KEY, needKey: true }, { status: 401 });
  if (s.reason === "error") {
    return NextResponse.json({ error: "Could not check your VIP membership right now. Please try again in a minute." }, { status: 503 });
  }
  return NextResponse.json({ error: NOT_VIP_MESSAGE, needVip: true, pricingUrl: VIP_PRICING_URL }, { status: 403 });
}
