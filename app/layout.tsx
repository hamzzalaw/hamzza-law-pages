import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/auth';
import { asset } from '@/lib/base';
import { ChunkGuard } from '@/components/ChunkGuard';

export const metadata: Metadata = {
  title: 'HAMZZA LAW — نظام إدارة مكتب المحاماة',
  description: 'كل قضية في مكانها، وكل موعد تحت السيطرة.',
  applicationName: 'HAMZZA LAW',
  // المانيفست بيتقرا من نفس المسار النسبي، فبيشتغل تحت مسار المشروع على Pages.
  manifest: asset('/manifest.webmanifest'),
  icons: {
    icon: [
      { url: asset('/favicon.ico'), sizes: 'any' },
      { url: asset('/favicon-32.png'), sizes: '32x32', type: 'image/png' },
      { url: asset('/icon-192.png'), sizes: '192x192', type: 'image/png' },
      { url: asset('/icon-512.png'), sizes: '512x512', type: 'image/png' },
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
// First visit follows the system setting; a chosen theme is kept.
const themeBoot = `try{var t=localStorage.getItem('hl_theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.dataset.theme=t;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="light">
      <head>
        {/* Amiri هو خط الطباعة: تحميله مسبقًا بيضمن إن الورقة المطبوعة ماتطلعش
            بخط بديل لو المستخدم داس «اطبع» قبل ما الخط يتحمّل. */}
        <link rel="preload" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/fonts/1bb63954e0.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/fonts/5c784647e4.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
      </head>
      <body>
        <AuthProvider>
          <ChunkGuard />
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
