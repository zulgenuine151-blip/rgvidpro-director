import { NextResponse } from "next/server";
import { cleanKey } from "@/lib/userkey";
import { NEREO_COOKIE, checkNereoKey, nereoKey } from "@/lib/nereo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const hint = (k: string) => `${k.slice(0, 5)}…${k.slice(-4)}`;

export async function GET() {
  const k = nereoKey();
  return NextResponse.json(k ? { connected: true, hint: hint(k) } : { connected: false });
}

// Sahkan dengan endpoint anggaran (tiada caj), kemudian simpan dalam cookie httpOnly pelayar pengguna
export async function POST(req: Request) {
  const { key } = await req.json().catch(() => ({}));
  const k = cleanKey(String(key || ""));
  if (k.length < 12 || k.length > 300) return NextResponse.json({ error: "Invalid SWD Voice API key" }, { status: 400 });
  try {
    await checkNereoKey(k);
    const res = NextResponse.json({ ok: true, hint: hint(k) });
    res.cookies.set(NEREO_COOKIE, encodeURIComponent(k), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return res;
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(NEREO_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
