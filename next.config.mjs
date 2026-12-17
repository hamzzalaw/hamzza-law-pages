// Static export served from a GitHub Pages project path.
// NEXT_PUBLIC_BASE_PATH is set at build time, e.g. "/hamzza-law-pages".
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  basePath,
  assetPrefix: basePath || undefined,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
