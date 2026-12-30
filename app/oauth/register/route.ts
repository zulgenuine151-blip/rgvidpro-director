import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { SCOPE, allow, clientIp, redirectAllowed, tokens, type ClientInfo } from "@/lib/mcp/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Pendaftaran client dinamik (RFC 7591). client_id ditandatangani: tiada storan.
export async function POST(req: Request) {
  if (!allow("register", clientIp(req), 20)) return NextResponse.json({ error: "too_many_requests" }, { status: 429 });
  const body: any = await req.json().catch(() => ({}));
  const uris: string[] = Array.isArray(body?.redirect_uris) ? body.redirect_uris.map(String) : [];
  if (!uris.length || uris.length > 10) return NextResponse.json({ error: "invalid_redirect_uri", error_description: "redirect_uris must have 1-10 entries." }, { status: 400 });
  const bad = uris.find((u) => u.length > 500 || !redirectAllowed(u));
  if (bad) return NextResponse.json({ error: "invalid_redirect_uri", error_description: `redirect_uri not allowed: ${bad.slice(0, 120)}` }, { status: 400 });
  const asked = String(body?.token_endpoint_auth_method || "none");
  const m: ClientInfo["m"] = asked === "client_secret_post" || asked === "client_secret_basic" ? asked : "none";
  const name = body?.client_name ? String(body.client_name).slice(0, 80) : undefined;
  const t = tokens();
  const id = t.sign("c", { n: name, r: uris, m, i: randomBytes(6).toString("base64url") }, 3650 * 86_400_000);
  return NextResponse.json({
    client_id: id,
    ...(m !== "none" ? { client_secret: t.clientSecret(id), client_secret_expires_at: 0 } : {}),
    client_name: name, redirect_uris: uris, token_endpoint_auth_method: m,
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], scope: SCOPE,
  }, { status: 201 });
}
