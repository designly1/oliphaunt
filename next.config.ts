import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["d.designly.biz"],
  reactCompiler: true,
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
    },
  },
};

export default nextConfig;
