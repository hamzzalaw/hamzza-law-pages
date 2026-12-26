import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/auth';
import { asset } from '@/lib/base';
import { ChunkGuard } from '@/components/ChunkGuard';

export const metadata: Metadata = {
  title: 'HAMZZA LAW — نظام إدارة مكتب المحاماة',
  description: 'كل قضية في مكانها، وكل موعد تحت السيطرة.',
  applicationName: 'HAMZZA LAW',
  // قفل الوضع الغامق: أندرويد بيعمل force-dark على الصفحات اللي مش معلنة color-scheme
  // فبيقلب الكحلي والدهبي. الإعلان ده بيمنع القلب.
  other: { 'color-scheme': 'dark' },
  // المانيفست بيتقرا من نفس المسار النسبي، فبيشتغل تحت مسار المشروع على Pages.
  manifest: asset('/manifest.webmanifest'),
  icons: {
    // ١٩٢ و٥١٢ مابيتكرّروش هنا: المانيفست بيعرّفهم، والقايمة دي كانت بتخلّي
    // المتصفح ينزّل icon-192 مرتين (٢٠.٥ KB ×٢ = ٤١ KB على شبكة ضعيفة).
    icon: [
      { url: asset('/favicon.ico'), sizes: 'any' },
      { url: asset('/favicon-32.png'), sizes: '32x32', type: 'image/png' },
    ],
    apple: [{ url: asset('/apple-touch-icon.png'), sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#0B1F3A',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// سياسة المحتوى. الـorigins دي مسجّلة من الشبكة الفعلية على ٤ راوتس — مفيش
// origin تالت (الخطوط والصور كلها من نفس أصل الواجهة)، فمفيش `*` ولا CDN.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' https://hamzza-law.info-hamzzalaw.workers.dev",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src 'none'",
].join('; ');

// The saved theme is painted before React hydrates so there is no light flash.
// First visit follows the system setting; a chosen theme is kept.
const themeBoot = `try{var t=localStorage.getItem('hl_theme');if(t!=='dark'&&t!=='light'){t='dark';}document.documentElement.dataset.theme=t;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" data-theme="dark">
      <head>
        {/* ── سياسة المحتوى (CSP) ──────────────────────────────────────────
            الاستضافة GitHub Pages، وده معناه إن الهيدرز مستحيلة: مفيش طريقة تحط
            `Content-Security-Policy` ولا `X-Frame-Options` ولا `X-Content-Type-Options`
            كـHTTP header. الوسيلة الوحيدة اللي بتتنفّذ فعليًا هنا هي <meta>، وهي
            **مش** بتغطي `frame-ancestors` ولا `X-Frame-Options` ولا `nosniff` —
            دي هيدرز بس. الملف `public/_headers` جاهز للمستقبل ومش مفعّل هنا.

            `'unsafe-inline'` في script-src مش تهاون: Next في الوضع الثابت بيحقن
            سكربتات bootstrap مضمّنة (`self.__next_f.push`) محتواها بيتغيّر مع كل
            صفحة، و`nonce` مستحيل من غير سيرفر. وفي style-src كمان لأن الواجهة
            بتستخدم `style=` كتير. اللي الـCSP بيمنعه فعلًا: أي origin تالت
            للسكربتات والخطوط والصور، و`eval`، و`object`/`embed`. */}
        <meta httpEquiv="Content-Security-Policy" content={CSP} />
        {/* Amiri هو خط الطباعة، والـpreload بيضمن إن الورقة المطبوعة ماتطلعش بخط
            بديل لو المستخدم داس «اطبع» قبل ما الخط يتحمّل. بس وزنه ٤٠٠ (جسم
            المستند المطبوع) مش مستخدم على الشاشة أصلًا — `.display` و`.h-title`
            الاتنين ٧٠٠. فتحميله على الشاشة كان ١٠٦ KB (١٩٪ من الصفحة) بلا فايدة.
            `media="print"` بيخلّيه يتنزّل وقت الطباعة بس. */}
        <link rel="preload" href={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/fonts/1bb63954e0.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" media="print" />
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
