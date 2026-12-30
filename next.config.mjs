/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  eslint: { ignoreDuringBuilds: true },
  // instrumentation.ts: pemasa latar filem (Next 14)
  experimental: { instrumentationHook: true },
  // MCP OAuth (Dis 2026): metadata di /.well-known dihidangkan oleh app/api/mcp/meta
  async rewrites() {
    return [
      { source: "/.well-known/oauth-authorization-server", destination: "/api/mcp/meta/as" },
      { source: "/.well-known/openid-configuration", destination: "/api/mcp/meta/as" },
      { source: "/.well-known/oauth-protected-resource", destination: "/api/mcp/meta/pr" },
      { source: "/.well-known/oauth-protected-resource/:path*", destination: "/api/mcp/meta/pr" },
    ];
  },
};
export default nextConfig;
