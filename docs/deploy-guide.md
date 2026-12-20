# دليل النشر — Deploy Guide

## قبل أي نشر

```bash
npm run lint
npm run test
npm run build
```

لو التلاتة عدّوا، النسخة جاهزة. لو واحد فيهم فشل، متعرضهاش على الناس.

---

## ١) GitHub Pages (الطريقة المستخدمة)

### إعداد أول مرة (مرة واحدة بس)

1. **الريبو → Settings → Pages**
2. في **Source** اختار **GitHub Actions** (مش "Deploy from a branch").
3. اتأكد إن الـworkflow بيشتغل: **Actions** → `Deploy to GitHub Pages`.
4. أول نشر بياخد ٢–٣ دقايق.

### النشر العادي

```bash
git switch main
git pull
# … اشتغل …
git push origin main
```

اللي بيحصل بعده:

1. `ci.yml` بيشتغل: تثبيت، فحص أسرار، lint، اختبار، بناء.
2. لو نجح → `deploy-pages.yml` بيبني بـ`NEXT_PUBLIC_BASE_PATH=/<اسم-الريبو>` ويرفع.
3. الموقع بيتحدّث على `https://<الحساب>.github.io/<اسم-الريبو>/`.

### لو محتاج مسار مخصص (دومين خاص)

1. اعمل ملف `public/CNAME` فيه الدومين لوحده، سطر واحد: `law.example.com`.
2. في DNS: `CNAME` من الدومين لـ`<الحساب>.github.io`.
3. في **Settings → Pages** اكتب الدومين في **Custom domain** وفعّل **Enforce HTTPS**.
4. **مهم:** لو الموقع بقى على الجذر، شيل `NEXT_PUBLIC_BASE_PATH` من الـworkflow (خليه فاضي).

---

## ٢) أي استضافة ثابتة (Netlify / Cloudflare Pages / Vercel)

| الإعداد           | القيمة                                                              |
| ----------------- | ------------------------------------------------------------------- |
| Build command     | `npm run build`                                                     |
| Publish directory | `out`                                                               |
| Node version      | 20 أو 22                                                            |
| Env var           | `NEXT_PUBLIC_BASE_PATH` = فاضي (أو مسارك)                           |
| Env var           | `NEXT_PUBLIC_API_URL` = عنوان الـAPI (اختياري، `config.json` بيكفي) |

مفيش أي إعداد تاني: مفيش rewrites ولا functions.

---

## ٣) سيرفر عادي (Nginx / Apache)

```bash
npm run build
# انسخ محتوى out/ إلى مجلد الموقع
rsync -av out/ user@server:/var/www/hamzza-law/
```

إعداد Nginx مختصر:

```nginx
server {
  listen 443 ssl;
  server_name law.example.com;
  root /var/www/hamzza-law;
  index index.html;

  # Next بيعمل مجلد لكل مسار فيه index.html
  location / {
    try_files $uri $uri/ $uri/index.html =404;
  }

  # الملفات المبنية ثابتة الأسماء تقدر تتخزن طويل
  location /_next/static/ {
    expires 1y;
    add_header Cache-Control "public, immutable";
  }

  # config.json بيتقرأ وقت التشغيل — ممنوع يتخزن
  location = /config.json {
    add_header Cache-Control "no-store";
  }
}
```

> **مهم:** `config.json` لازم `no-store`، وإلا المتصفح بيفضل على عنوان API قديم.

---

## ٤) تغيير عنوان الـAPI بعد النشر

مش محتاج إعادة بناء:

1. عدّل `public/config.json`:

   ```json
   { "apiUrl": "https://api.new-domain.com/api" }
   ```

2. ارفع الملف (push على `main` أو ارفعه على الاستضافة مباشرة).
3. اعمل تحديث للموقع — العنوان الجديد بيشتغل فوراً.

---

## ٥) النشر اليدوي على فرع `gh-pages` (لو الـActions مش متاحة)

```bash
NEXT_PUBLIC_BASE_PATH=/hamzza-law-pages npm run build
npx gh-pages -d out -b gh-pages
```

بعدها في **Settings → Pages** اختار **Deploy from a branch** والفرع `gh-pages` والمجلد `/ (root)`.

---

## ٦) بعد كل نشر: قائمة تحقق

- [ ] الصفحة الرئيسية بتفتح على المسار الصح
- [ ] اللوجو والخطوط ظاهرة (لو لأ: `NEXT_PUBLIC_BASE_PATH` غلط)
- [ ] تسجيل الدخول شغال
- [ ] `config.json` بيرجّع العنوان الصح
- [ ] الثيم الداكن شغال
- [ ] مفيش أخطاء في Console المتصفح (F12)

---

## ٧) الرجوع لنسخة سابقة

```bash
# أسرع طريقة: ارجع الكوميت اللي كان شغال
git revert <commit>
git push origin main

# أو ارجع لملفات إصدار كامل
git checkout v1.0.0 -- .
npm install && npm run build
git commit -am "revert: back to v1.0.0"
git push origin main
```

على GitHub Pages، تقدر كمان ترجع من **Actions → Deploy to GitHub Pages → Re-run** على تشغيل قديم ناجح.

## توكن النشر (GitHub)

النشر على `gh-pages` بيتم بمفتاح في الخزنة باسم:

`GitHub token — hamzza-law-pages (fine-grained, Contents: Read and write)`

- **نوعه**: fine-grained، مربوط بـ`hamzzalaw/hamzza-law-pages` بس — **مش بيشتغل على أي ريبو تاني**.
- **صلاحيته**: Contents: Read and write (بس).
- **بينتهي**: **19 يناير 2027** — بعد التاريخ ده أي دفع هيفشل بـ`403`، ولازم توكن جديد في نفس الاسم.
- **الاستخدام**: `vault write-file` → الملف بيتقرأ جوه أمر الدفع بس، وميتطبعش، ويتشال بعد الدفع.
- **النشر مش أوتوماتيك**: `Settings → Pages` على "Deploy from a branch → gh-pages"، والـworkflow `deploy-pages.yml` تشغيل يدوي فقط. دفع `main` لوحده **مش بينشر**.
