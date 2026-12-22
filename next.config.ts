import type { NextConfig } from "next";

const isProdBuild = process.env.NODE_ENV === "production";
const savePort = process.env.PANORAMA_SAVE_PORT || "3847";

const nextConfig: NextConfig = {
  ...(isProdBuild ? { output: "export" as const } : {
    async rewrites() {
      return [
        { source: "/save.php", destination: `http://127.0.0.1:${savePort}/` },
        { source: "/save.php/", destination: `http://127.0.0.1:${savePort}/` },
      ];
    },
  }),
  trailingSlash: true,
  images: { unoptimized: true },
  experimental: {
    agentFeedback: true,
  },
};

export default nextConfig;
