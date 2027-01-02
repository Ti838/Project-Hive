import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/context/ThemeContext';
import { PwaRegister } from '@/components/layout/PwaRegister';
import { BRAND_CONFIG } from '@/lib/brandConfig';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0d14' },
  ],
};

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://projecthive-bd.vercel.app').replace(/\/+$/, '');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${BRAND_CONFIG.name} — ${BRAND_CONFIG.tagline}`,
    template: `%s | ${BRAND_CONFIG.name}`,
  },
  description: `${BRAND_CONFIG.description} A flagship product of ${BRAND_CONFIG.organization.name}.`,
  keywords: ['ProjectHive', 'ProjectHive BD', 'university collaboration', 'student projects', 'capstone teams', 'Bangladesh universities', 'BITA'],
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
  openGraph: {
    type: 'website',
    url: SITE_URL,
    siteName: BRAND_CONFIG.name,
    title: `${BRAND_CONFIG.name} — ${BRAND_CONFIG.tagline}`,
    description: BRAND_CONFIG.description,
    images: [{ url: '/logo.png', width: 512, height: 512, alt: BRAND_CONFIG.name }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${BRAND_CONFIG.name} — ${BRAND_CONFIG.tagline}`,
    description: BRAND_CONFIG.description,
    images: ['/logo.png'],
  },
  manifest: '/manifest.json',
  applicationName: BRAND_CONFIG.name,
  authors: [{ name: BRAND_CONFIG.organization.name, url: BRAND_CONFIG.organization.url }],
  creator: BRAND_CONFIG.organization.name,
  publisher: BRAND_CONFIG.organization.name,
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: `${BRAND_CONFIG.name} by ${BRAND_CONFIG.organization.name}`,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: BRAND_CONFIG.assets.favicon,
    shortcut: BRAND_CONFIG.assets.favicon,
    apple: BRAND_CONFIG.assets.appleTouchIcon,
  },
};

const themeInitScript = `
  (function() {
    try {
      var saved = localStorage.getItem('ph-theme');
      var isDark = false;
      if (saved === 'dark') {
        isDark = true;
      } else if (saved === 'light') {
        isDark = false;
      } else {
        isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      }
      if (isDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    } catch (e) {}
  })();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="Content-Type" content="text/html; charset=utf-8" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${inter.variable} font-sans antialiased bg-background text-foreground selection:bg-primary/20`}>
        <ThemeProvider>
          <PwaRegister />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}

