import { NextResponse } from "next/server";
import { KEY_COOKIE, cleanKey, userKey } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE = (process.env.SWDBOT_API_BASE || "https://api.swdbot.io/api/v1").replace(/\/$/, "");

// Kunci yang ditampal dengan "Bearer ", "Authorization:", tanda petik, ruang atau baris baru
function tidyKey(raw: string): string {
  let k = String(raw || "").trim().replace(/^authorization\s*[:=]\s*/i, "").replace(/^bearer\s+/i, "");
  k = k.replace(/^["'`<\[(]+|["'`>\]),;.]+$/g, "");
  const m = k.match(/swd_[^\s"'`<>,;()\[\]]+/);
  return cleanKey(m ? m[0] : k);
}

async function balanceOnce(k: string) {
  const r = await fetch(`${BASE}/credits`, { cache: "no-store", signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${k}`, Accept: "application/json" } });
  const body = await r.text().catch(() => "");
  let d: any = {};
  try { d = JSON.parse(body); } catch { d = null; }
  if (r.status === 401 || (r.status === 403 && d)) {
    const why = d?.error || d?.message || d?.detail;
    const e: any = new Error(`API key rejected by Swdbot${why ? ` (${String(why).slice(0, 120)})` : ""}. Copy the full key again from the Swdbot dashboard (API Keys page).`);
    e.final = true; e.status = r.status;
    throw e;
  }
  if (!r.ok || !d) { const e: any = new Error(`Can't reach Swdbot right now (${r.status}${d ? "" : ", blocked"}). Try again in a minute.`); e.status = r.status; throw e; }
  return Number(d?.credits ?? d?.data?.credits ?? 0);
}

// Sekali cuba semula untuk ralat rangkaian / 429 / 5xx / sekatan Cloudflare (403 HTML)
async function balance(k: string) {
  try { return await balanceOnce(k); }
  catch (e: any) {
    if (e.final) throw e;
    await new Promise((r) => setTimeout(r, 1500));
    try { return await balanceOnce(k); }
    catch (e2: any) {
      if (!e2.final && !e2.status) e2.message = "Can't reach Swdbot right now (network). Try again in a minute.";
      throw e2;
    }
  }
}

// Status sambungan + baki kredit
export async function GET() {
  const k = userKey();
  if (!k) return NextResponse.json({ connected: false });
  try { return NextResponse.json({ connected: true, credits: await balance(k), hint: `${k.slice(0, 6)}…${k.slice(-4)}` }); }
  catch (e: any) { return NextResponse.json({ connected: true, error: e.message, hint: `${k.slice(0, 6)}…${k.slice(-4)}` }); }
}

// Sahkan kunci dengan Swdbot, kemudian simpan dalam cookie httpOnly di pelayar pengguna
export async function POST(req: Request) {
  const { key } = await req.json().catch(() => ({}));
  const raw = String(key || "");
  if (/…|\.\.\./.test(raw) || /\*{3,}/.test(raw)) return NextResponse.json({ error: "This key looks shortened or hidden (… or ***). Open the Swdbot dashboard, copy the FULL key (Copy button) and paste it again." }, { status: 400 });
  const k = tidyKey(raw);
  if (k.length < 12 || k.length > 200) return NextResponse.json({ error: "Invalid API key — paste the full Swdbot key (starts with swd_)." }, { status: 400 });
  try {
    const credits = await balance(k);
    const res = NextResponse.json({ ok: true, credits });
    res.cookies.set(KEY_COOKIE, encodeURIComponent(k), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return res;
  } catch (e: any) {
    // Untuk diagnosis dalam log Coolify (awalan kunci sahaja, tidak pernah kunci penuh)
    console.warn(`[key] connect failed status=${e.status ?? "net"} prefix=${k.slice(0, 4)} len=${k.length}: ${e.message}`);
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(KEY_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
