import type { NextConfig } from 'next';
const config: NextConfig = { poweredByHeader: false, env: { NEXT_PUBLIC_SIZUKU_PREVIEW: process.env.VERCEL_ENV === 'preview' ? 'true' : 'false' }, async headers() { return [{ source: '/:path*', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'same-origin' }, { key: 'X-Frame-Options', value: 'DENY' }] }]; } };
export default config;
