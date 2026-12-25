/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      // Class Mode prototype: a standalone page in public/, served at a clean
      // URL. Temporary until it moves into the teacher dashboard.
      { source: "/class-mode", destination: "/class-mode.html" },
      // Little Ritmo: Class Mode for FS1 and FS2 (ages 3–5), the same way.
      { source: "/little-ritmo", destination: "/little-ritmo.html" },
    ];
  },
  async headers() {
    return [
      {
        // The piano samples (lib/pianoSamples.ts) never change in place: a
        // new set goes in a new folder (v2…), so browsers keep them a year.
        source: "/sounds/piano/v1/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // The instrument samples (lib/instrumentSamples.ts), the same way.
        source: "/sounds/instruments/v1/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
