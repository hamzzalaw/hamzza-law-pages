# HAMZZA LAW — الواجهة على GitHub Pages

الواجهة الساكنة لنظام إدارة مكتب المحاماة، تُقدَّم من GitHub Pages وتتصل بـ API على Cloudflare Workers.

- `app/` صفحات Next.js مبنية كتصدير ساكن (`output: 'export'`)، بدون أي تنفيذ على الخادم.
- `lib/api.ts` كل نداءات الـ API من المتصفح بـ Bearer token.
- `public/config.js` عنوان الـ API يُقرأ وقت التشغيل، فتغيير العنوان لا يحتاج إعادة بناء.
- الفرع `main` فيه الكود، وفرع `gh-pages` فيه الموقع المبني الذي يخدمه Pages.

## بناء محلي

```bash
npm install
NEXT_PUBLIC_BASE_PATH=/hamzza-law-pages npm run build
NEXT_PUBLIC_BASE_PATH=/hamzza-law-pages npm run serve
```
