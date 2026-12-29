import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: 'security',
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
};

export default nextConfig;
