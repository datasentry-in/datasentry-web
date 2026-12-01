import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The tour's narration clips are addressed by their text's hash (`?v=`), so a browser may keep them:
  // a step's voice then starts at once on a replay, with no round trip to check the file.
  async headers() {
    return [
      {
        source: '/dpdp-tour/narration/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
  // The DPDP console mock moved from /demo to /app/dpdp-demo. Keep old links working.
  async redirects() {
    return [
      { source: '/demo', destination: '/app/dpdp-demo', permanent: true },
      { source: '/demo/:path*', destination: '/app/dpdp-demo/:path*', permanent: true },
    ];
  },
};

export default nextConfig;
