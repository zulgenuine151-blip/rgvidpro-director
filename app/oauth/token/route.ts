import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "crypto";
import { SCOPE, TTL, allow, clientIp, clientOf, tokens } from "@/lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const g = globalThis as any;
const used: Map<string, number> = g.__rgMcpCodes || (g.__rgMcpCodes = new Map());
const H = { "Cache-Control": "no-store", Pragma: "no-cache" };

async function params(req: Request): Promise<Record<string, string>> {
  const type = req.headers.get("content-type") || "";
  if (type.includes("application/json")) { const j: any = await req.json().catch(() => ({})); return Object.fromEntries(Object.entries(j || {}).map(([k, v]) => [k, String(v)])); }
  const f = await req.formData().catch(() => null);
  const out: Record<string, string> = {};
  f?.forEach((v, k) => { out[k] = String(v); });
  return out;
}

export async function POST(req: Request) {
  if (!allow("token", clientIp(req), 60)) return NextResponse.json({ error: "too_many_requests" }, { status: 429, headers: H });
  const b = await params(req);
  const t = tokens();
  let id = b.client_id || "", secret = b.client_secret || "";
  const basic = req.headers.get("authorization") || "";
  if (basic.startsWith("Basic ")) {
    const d = Buffer.from(basic.slice(6), "base64").toString("utf8"), i = d.indexOf(":");
    if (i > 0) { id ||= decodeURIComponent(d.slice(0, i)); secret ||= decodeURIComponent(d.slice(i + 1)); }
  }
  const c = clientOf(id);
  const ok = !!c && (c.m === "none" || (() => { const a = Buffer.from(t.clientSecret(id)), s = Buffer.from(secret); return a.length === s.length && timingSafeEqual(a, s); })());
  if (!ok) return NextResponse.json({ error: "invalid_client" }, { status: 401, headers: H });
  const invalid = () => NextResponse.json({ error: "invalid_grant", error_description: "The code or refresh token is invalid or expired." }, { status: 400, headers: H });
  const issue = (k: string) => NextResponse.json({
    access_token: t.sign("at", { k, c: id }, TTL.access),
    refresh_token: t.sign("rt", { k, c: id }, TTL.refresh),
    token_type: "Bearer", expires_in: Math.floor(TTL.access / 1000), scope: SCOPE,
  }, { headers: H });

  if (b.grant_type === "authorization_code") {
    const p = t.verify<{ k: string; c: string; r: string; cc: string; j: string }>("code", b.code);
    if (!p || p.c !== id || p.r !== (b.redirect_uri || "")) return invalid();
    if (createHash("sha256").update(b.code_verifier || "").digest("base64url") !== p.cc) return invalid();
    const now = Date.now();
    for (const [j, exp] of used) if (exp <= now) used.delete(j);
    if (used.has(p.j)) return invalid();
    used.set(p.j, now + TTL.code);
    return issue(p.k);
  }
  if (b.grant_type === "refresh_token") {
    const p = t.verify<{ k: string; c: string }>("rt", b.refresh_token);
    if (!p || p.c !== id || !t.open(p.k)) return invalid();
    return issue(p.k);
  }
  return NextResponse.json({ error: "unsupported_grant_type" }, { status: 400, headers: H });
}
