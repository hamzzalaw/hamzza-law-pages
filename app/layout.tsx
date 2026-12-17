import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/auth';
import { asset } from '@/lib/base';

export const metadata: Metadata = {
  title: 'HAMZZA LAW — نظام إدارة مكتب المحاماة',
  description: 'كل قضية في مكانها، وكل موعد تحت السيطرة.',
  applicationName: 'HAMZZA LAW',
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
  themeColor: '#0B1F3A',
  width: 'device-width',
  initialScale: 1,
};

// The saved theme is painted before React hydrates so there is no light flash.
const themeBoot = `try{var t=localStorage.getItem('hl_theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="light">
      <head>
        <script src={asset('/config.js')} />
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
