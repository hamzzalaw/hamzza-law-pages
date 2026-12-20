# لقطات الشاشة — `npm run shots`

أداة لقطات بس. **مش بتنشر ومش بتبني** — بتصوّر `./out` اللي موجود.

## بيشتغل إزاي

1. سيرفر ستاتيك على `./out` (بورت 8099).
2. mock API بـTLS على بورت 8443، بنفس مسارات `/api/*`، والـfixtures من
   `scripts/error-states/fixtures` (مجموعة واحدة، مش اتنين يختلفوا).
3. **حقن الجلسة**: التطبيق بيقرا التوكن من `localStorage.hl_token` والوضع من
   `hl_theme` **قبل** أول رسم. فالسيرفر بيحقن سكريبت صغير في كل رد HTML بدل
   ما يعمل redirect — الـredirect بيخسر السباق مع اللقطة.
4. كروم هيッドلس بيصوّر كل شاشة × وضع × نمط بيانات.

## الاستخدام

```bash
npm run build        # مرة واحدة
npm run shots
npm run shots -- --screens admin/access --themes dark
npm run shots -- --modes data,empty,error
```

اللقطات في `scripts/visual/shots/`.

## الحالة

**لسه مش بيصوّر.** السكريبت بيشتغل وبيطبع ✓ لكن كروم بيعلّق لما الصفحة بتعمل
نداءات TLS للـmock، فالمخرجات بتبقى فاضية أو قديمة. السبب المتوقع: الشهادة
المولّدة + `--virtual-time-budget` مع اتصالات مفتوحة. اللي جاي: نجرب
`--headless=new` ونسجّل stderr بدل `stdio: ignore`.
