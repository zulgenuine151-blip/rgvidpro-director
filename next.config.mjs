/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  eslint: { ignoreDuringBuilds: true },
  // instrumentation.ts: pemasa latar filem (Next 14)
  experimental: { instrumentationHook: true },
};
export default nextConfig;
