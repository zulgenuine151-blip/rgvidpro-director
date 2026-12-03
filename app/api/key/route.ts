import { NextResponse } from "next/server";
import { KEY_COOKIE, cleanKey, userKey } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BASE = (process.env.SWDBOT_API_BASE || "https://api.swdbot.io/api/v1").replace(/\/$/, "");

async function balance(k: string) {
  const r = await fetch(`${BASE}/credits`, { cache: "no-store", signal: AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${k}`, Accept: "application/json" } });
  if (r.status === 401 || r.status === 403) throw new Error("Kunci API ditolak oleh Swdbot. Semak dan salin semula.");
  if (!r.ok) throw new Error(`Swdbot tidak dapat dihubungi (${r.status}). Cuba lagi.`);
  const d = await r.json().catch(() => ({}));
  return Number(d?.credits ?? 0);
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
  const k = cleanKey(String(key || ""));
  if (k.length < 12 || k.length > 200) return NextResponse.json({ error: "Kunci API tidak sah" }, { status: 400 });
  try {
    const credits = await balance(k);
    const res = NextResponse.json({ ok: true, credits });
    res.cookies.set(KEY_COOKIE, encodeURIComponent(k), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return res;
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(KEY_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
