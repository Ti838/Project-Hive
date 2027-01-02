import type { MetadataRoute } from 'next';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://projecthive-bd.vercel.app').replace(/\/+$/, '');

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/about', '/features', '/contact', '/help', '/projects', '/showcase', '/universities', '/privacy', '/terms'],
        disallow: ['/admin/', '/api/', '/dashboard', '/messages', '/settings', '/notifications', '/ai-history', '/invitations', '/auth/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
