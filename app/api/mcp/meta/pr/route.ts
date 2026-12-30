import { NextResponse } from "next/server";
import { SCOPE, publicBase } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

// /.well-known/oauth-protected-resource(/api/mcp) (rewrite dalam next.config.mjs)
export function GET(req: Request) {
  const b = publicBase(req);
  return NextResponse.json({ resource: `${b}/api/mcp`, authorization_servers: [b], scopes_supported: [SCOPE], bearer_methods_supported: ["header"] });
}
