// MCP untuk SWD Director Mode (Dis 2026): POST /api/mcp, Streamable HTTP tanpa sesi, jawapan JSON.
// Log masuk: token OAuth (connector Claude) atau "Authorization: Bearer swd_…" (skrip).
import { NextResponse } from "next/server";
import { TOOLS, findTool, ToolError } from "@/lib/mcp/tools";
import { allow, clientIp, publicBase, resourceMetadataUrl, tokens } from "@/lib/mcp/oauth";
import { KEY_RE, tidyKey } from "@/lib/mcp/key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 660;

const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const INFO = { name: "swd-director-mode", version: "1.0.0" };
const INSTRUCTIONS = "SWD Director Mode makes AI videos from templates with the user's own Swdbot credits. Flow: director_templates -> director_template (fields) -> director_estimate (price, free) -> user agrees -> director_generate -> director_wait_for_job (videoUrl). Never call director_generate without the user's yes on the price.";

function keyFrom(req: Request): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec((req.headers.get("authorization") || "").trim());
  if (!m) return null;
  if (m[1].startsWith("rgd_at_")) return tokens().accessKey(m[1]);
  const k = tidyKey(m[1]);
  return KEY_RE.test(k) ? k : null;
}

const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handle(msg: any, key: string, base: string) {
  const id = msg?.id;
  const isNote = id === undefined || id === null;
  switch (msg?.method) {
    case "initialize": {
      const asked = String(msg?.params?.protocolVersion || "");
      return { jsonrpc: "2.0", id, result: { protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0], capabilities: { tools: { listChanged: false } }, serverInfo: INFO, instructions: INSTRUCTIONS } };
    }
    case "ping": return { jsonrpc: "2.0", id, result: {} };
    case "tools/list": return { jsonrpc: "2.0", id, result: { tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) } };
    case "tools/call": {
      const t = findTool(String(msg?.params?.name || ""));
      if (!t) return rpcError(id, -32602, `Unknown tool: ${msg?.params?.name}`);
      try {
        const out = await t.run(msg?.params?.arguments || {}, { key, base });
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out, null, 2) }] } };
      } catch (e: any) {
        const text = e instanceof ToolError ? e.message : `Something went wrong: ${String(e?.message || e).slice(0, 300)}`;
        if (!(e instanceof ToolError)) console.error("[mcp] tool failed:", t.name, e?.message || e);
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: `Error: ${text}` }], isError: true } };
      }
    }
    default:
      if (isNote) return null; // notifications/initialized and friends
      return rpcError(id, -32601, `Method not found: ${msg?.method}`);
  }
}

export async function POST(req: Request) {
  const base = publicBase(req);
  const key = keyFrom(req);
  if (!key) {
    return NextResponse.json({ error: "unauthorized", error_description: "Connect your Swdbot key (OAuth) or send \"Authorization: Bearer swd_…\"." },
      { status: 401, headers: { "WWW-Authenticate": `Bearer resource_metadata="${resourceMetadataUrl(base)}"` } });
  }
  if (!allow("mcp", clientIp(req), 120)) return NextResponse.json(rpcError(null, -32000, "Too many requests. Wait a minute."), { status: 429 });
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json(rpcError(null, -32700, "Parse error"), { status: 400 }); }
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]).slice(0, 20);
  const out = (await Promise.all(msgs.map((m: any) => handle(m, key, base)))).filter(Boolean);
  if (!out.length) return new Response(null, { status: 202 });
  return NextResponse.json(batch ? out : out[0], { headers: { "Cache-Control": "no-store" } });
}

export function GET() {
  return NextResponse.json({ error: "Use POST /api/mcp (Streamable HTTP, stateless)." }, { status: 405, headers: { Allow: "POST" } });
}
export const DELETE = GET;
