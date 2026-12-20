# فحص «الخطأ ما يظهرش كفاضي»

## بيفحص إيه

كل شاشة محمية بتترسم ببيانات من mock API بيرد **500** على كل نداءات البيانات.
المطلوب: **رسالة خطأ تظهر**، و**صفر نص «فاضي»** (`EmptyState`) في نفس الوقت —
لأن «مفيش بيانات» لما السيرفر واقع بتخلّي المستخدم يفتكر المكتب مفيهوش حاجة.

## ليه `/auth/*` مستثناة

الـ`(app)/layout` بيحوّل لـ`/login` لما الجلسة تفشل. فلو الـmock رد 500 على
`/auth/open` كمان، كل الشاشات هتوصل لشاشة الدخول والفحص هيقيس حاجة تانية خالص.
فالـmock بيستثني `/auth/*` عشان الشاشات توصل لمرحلة تحميل البيانات.

## التشغيل

```bash
# 1) mock API (HTTPS بشهادة موقّعة ذاتيًا) على 8444
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 30 \
  -subj "/CN=hamzza-law.info-hamzzalaw.workers.dev" \
  -addext "subjectAltName=DNS:hamzza-law.info-hamzzalaw.workers.dev"
MOCK_MODE=error python3 scripts/error-states/mock-api.py 8444 &

# 2) الموقع المبني
npx serve out -l 8099 &     # أو python3 -m http.server 8099 داخل out

# 3) الفحص
npm run check:error-states
```

الـmock لازم يكون شغّال على 8444، والموقع على 8099، والشاشات مضبوطة على
`NEXT_PUBLIC_API_URL=https://hamzza-law.info-hamzzalaw.workers.dev/api` (الـhost
بيتوجّه لـ127.0.0.1:8444 بـ`--host-resolver-rules`).
