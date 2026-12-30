import { randomBytes } from "crypto";
import { TTL, allow, clientIp, clientOf, tokens } from "@/lib/mcp/oauth";
import { consentPage, errorPage, htmlResponse } from "@/lib/mcp/pages";
import { keyHint, tidyKey, verifyKey } from "@/lib/mcp/key";
import { userKey } from "@/lib/userkey";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ReqInfo { c: string; r: string; cc: string; s?: string }

const cookieKey = () => { const k = userKey(); return k && /^swd_/.test(k) ? k : null; };

function redirect(uri: string, params: Record<string, string | undefined>) {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
  return new Response(null, { status: 302, headers: { Location: u.toString(), "Cache-Control": "no-store" } });
}

export async function GET(req: Request) {
  if (!allow("authorize", clientIp(req), 40)) return htmlResponse(429, errorPage("Too many requests", "Wait a minute and try again."));
  const q = new URL(req.url).searchParams;
  const clientId = q.get("client_id") || "", redirectUri = q.get("redirect_uri") || "", cc = q.get("code_challenge") || "";
  const c = clientOf(clientId);
  const bad = (m: string) => htmlResponse(400, errorPage("Cannot connect", m));
  if (!c) return bad("Unknown app. Remove the connector and add it again.");
  if (!c.r.includes(redirectUri)) return bad("This return address is not registered for the app.");
  if (q.get("response_type") !== "code") return bad("Only response_type=code is supported.");
  if ((q.get("code_challenge_method") || "S256") !== "S256" || cc.length < 43 || cc.length > 128) return bad("PKCE (S256) is required.");
  const state = q.get("state") ?? undefined;
  const request = tokens().sign("req", { c: clientId, r: redirectUri, cc, s: state?.slice(0, 1000) }, TTL.request);
  const k = cookieKey();
  return htmlResponse(200, consentPage({ request, client: c.n || "An MCP app", redirectHost: new URL(redirectUri).host, hasKey: k ? keyHint(k) : null }));
}

export async function POST(req: Request) {
  if (!allow("consent", clientIp(req), 20)) return htmlResponse(429, errorPage("Too many attempts", "Wait a minute and try again."));
  const form = await req.formData().catch(() => null);
  const t = tokens();
  const r = t.verify<ReqInfo>("req", String(form?.get("request") || ""));
  const c = r ? clientOf(r.c) : null;
  if (!r || !c || !c.r.includes(r.r)) return htmlResponse(400, errorPage("Session expired", "Start the connection again from your AI app."));
  if (String(form?.get("decision") || "") === "deny") return redirect(r.r, { error: "access_denied", state: r.s });
  const again = (error: string) => { const k = cookieKey(); return htmlResponse(400, consentPage({ request: t.sign("req", { c: r.c, r: r.r, cc: r.cc, s: r.s }, TTL.request), client: c.n || "An MCP app", redirectHost: new URL(r.r).host, hasKey: k ? keyHint(k) : null, error })); };
  let key: string | null;
  if (String(form?.get("use_cookie") || "") === "1") {
    key = cookieKey();
    if (!key) return again("No key is connected in this browser. Paste your key instead.");
  } else {
    key = tidyKey(String(form?.get("key") || ""));
    if (!key) return again("Paste your Swdbot API key from api.swdbot.io.");
  }
  try { await verifyKey(key); } catch (e: any) { return again(String(e?.message || "Could not check the key.")); }
  const code = t.sign("code", { k: t.seal(key), c: r.c, r: r.r, cc: r.cc, j: randomBytes(12).toString("base64url") }, TTL.code);
  return redirect(r.r, { code, state: r.s });
}
