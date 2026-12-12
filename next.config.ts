import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // A second dev server (e.g. for tests against another database) needs its own build folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  experimental: {
    // Product photos are uploaded through a server action. Photos may be up to 5 MB
    // (lib/media/storage.ts); the form around them needs a little more.
    serverActions: { bodySizeLimit: '6mb' },
  },
  images: {
    // Uploaded product photos (/media) and bundled seed images (/seed).
    localPatterns: [{ pathname: '/media/**' }, { pathname: '/seed/**' }],
  },
};

export default nextConfig;
