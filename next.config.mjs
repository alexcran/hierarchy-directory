import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    outputFileTracingIncludes: {
      '/privacy': ['./privacy-policy.md'],
      '/terms': ['./terms-of-use.md'],
    },
  },
  webpack(config, { isServer }) {
    if (isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        '@react-pdf/renderer': path.resolve(__dirname, 'src/lib/pdf-stub.js'),
      }
    }
    return config
  },
  images: {
    formats: ['image/webp'],
    minimumCacheTTL: 2678400, // 31 days — portraits and coats of arms rarely change
    // Collapsed from Next's defaults (8 deviceSizes + 8 imageSizes = 16) down to the
    // sizes actually requested by <Image> in this app:
    //   - BishopCard uses `fill` with vw-based `sizes` across a 3-column responsive
    //     grid breakpointed at 640/1024/1280 -> deviceSizes covers those tiers.
    //   - BishopPortrait renders fixed avatar sizes (28-56px) plus one large 240px
    //     portrait on the bishop detail page -> imageSizes covers small vs. large.
    deviceSizes: [640, 1080, 1920],
    imageSizes: [32, 64, 256],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'tazgqjnnboaxpubozujt.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
}

export default nextConfig
