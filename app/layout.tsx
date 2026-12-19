import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/auth';
import { asset } from '@/lib/base';
import { SITE } from '@/lib/site';
import { COLORS } from '@/lib/theme';

export const metadata: Metadata = {
  title: SITE.title,
  description: SITE.tagline,
  applicationName: SITE.name,
  icons: {
    icon: [
      { url: asset('/icon-192.png'), sizes: '192x192', type: 'image/png' },
      { url: asset('/icon-512.png'), sizes: '512x512', type: 'image/png' },
      { url: asset('/icon.svg'), type: 'image/svg+xml' },
    ],
    apple: [{ url: asset('/apple-touch-icon.png'), sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: COLORS.navy,
  width: 'device-width',
  initialScale: 1,
};

// The saved theme is painted before React hydrates so there is no light flash.
const themeBoot = `try{var t=localStorage.getItem('hl_theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={SITE.locale} dir={SITE.direction} data-theme="light">
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
