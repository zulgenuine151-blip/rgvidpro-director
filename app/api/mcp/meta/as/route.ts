import { NextResponse } from "next/server";
import { SCOPE, publicBase } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";

// /.well-known/oauth-authorization-server (rewrite dalam next.config.mjs)
export function GET(req: Request) {
  const b = publicBase(req);
  return NextResponse.json({
    issuer: b,
    authorization_endpoint: `${b}/oauth/authorize`,
    token_endpoint: `${b}/oauth/token`,
    registration_endpoint: `${b}/oauth/register`,
    revocation_endpoint: `${b}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    scopes_supported: [SCOPE],
  });
}
