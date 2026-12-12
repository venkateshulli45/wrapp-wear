import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    // Uploaded product photos (/media) and bundled seed images (/seed).
    localPatterns: [{ pathname: '/media/**' }, { pathname: '/seed/**' }],
  },
};

export default nextConfig;
