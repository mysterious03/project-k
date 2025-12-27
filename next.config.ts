import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */

  // Allow images from ESP32-CAM (local network)
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: '192.168.*.*',
      },
      {
        protocol: 'http',
        hostname: '*.local',
      },
    ],
  },

  // Headers to help with CORS for ESP32 streams
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
