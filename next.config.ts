import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // A second dev server (e.g. for tests against another database) needs its own build folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    // Uploaded product photos (/media) and bundled seed images (/seed).
    localPatterns: [{ pathname: '/media/**' }, { pathname: '/seed/**' }],
  },
};

export default nextConfig;
