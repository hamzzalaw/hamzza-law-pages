#!/bin/bash
# نشر الواجهة: يحتاج TOKFILE (ملف الخزنة اللي فيه التوكن).
# الترتيب: تحديث main من الريموت → البوابة (فحوص ثابتة) → بناء → فحص وضع الخطأ →
# الفحص البصري (٣٩ سيناريو، baseline في scripts/visual/baseline.txt) → فحص الأصول
# والاختبارات → دفع main → gh-pages. الدفع آخر حاجة: قبل كده كان main
# بيتبعت قبل أي فحص، وفحص وضع الخطأ كان بيشتغل على بناء قديم.
#
# كل خطوة بتوقف اللي بعدها لو فشلت. الحالة اللي بتتطبع هي حالة الأمر نفسه،
# مش حالة `scrub` في آخر الـpipe — ده كان بيطبع main_push_exit=0 ودفع main مرفوض.
#
# استكمال بين النداءات: الجولة الكاملة بتاخد أكتر من مهلة النداء الواحد، فكل مرحلة
# بتتسجّل في /tmp/pub-state بمفتاح = كوميت HEAD + شجرة نضيفة. إعادة النداء بتكمّل من
# أول مرحلة مش مسجّلة، ومفيش مرحلة بتتخطى إلا لو خلصت فعلًا على نفس الكوميت.
# الدفع آخر حاجة زي ما هو، ومش بيحصل غير لما كل المراحل تكون مسجّلة.
set -uo pipefail
: "${TOKFILE:?ضع TOKFILE — ملف فيه توكن جيتهاب}"

REPO=$(cd "$(dirname "$0")/.." && pwd)
REMOTE_BASE=github.com/hamzzalaw/hamzza-law-pages.git
BASE_PATH=/hamzza-law-pages
API_URL=https://hamzza-law.info-hamzzalaw.workers.dev/api

TOK=$(cat "$TOKFILE") || { echo "مش قادر أقرا TOKFILE" >&2; exit 1; }
[ -n "$TOK" ] || { echo "TOKFILE فاضي" >&2; exit 1; }
scrub() { sed "s|${TOK}|***|g"; }
AUTH="https://x-access-token:${TOK}@${REMOTE_BASE}"

cd "$REPO" || exit 1
export GIT_TERMINAL_PROMPT=0

die() { echo "STOP: $*" >&2; exit 1; }

STATE=/tmp/pub-state
stamp_now() {
  [ -z "$(git status --porcelain)" ] || return 1
  printf '%s' "$(git rev-parse HEAD)"
}
STAMP=$(stamp_now) || die "الشجرة مش نضيفة — الكوميت الأول"
done_stage() { [ -f "$STATE" ] && grep -qx "$STAMP:$1" "$STATE"; }
mark() { printf '%s:%s\n' "$STAMP" "$1" >> "$STATE"; echo "== مرحلة $1 خلصت"; }
if [ -f "$STATE" ] && ! grep -q "^$STAMP:" "$STATE"; then rm -f "$STATE"; fi

echo "== 1) تحديث main من الريموت"
if ! git fetch "$AUTH" main:refs/remotes/auth/main 2>&1 | scrub; then
  die "fetch فشل"
fi
behind=$(git rev-list --count main..refs/remotes/auth/main)
ahead=$(git rev-list --count refs/remotes/auth/main..main)
echo "main: ahead=$ahead behind=$behind"
if [ "$behind" -gt 0 ]; then
  # دمج عادي بلا force — لو فيه تعارض بنقف وما بنحلّوش لوحدنا.
  if ! git merge --no-edit refs/remotes/auth/main 2>&1 | scrub; then
    git merge --abort 2>/dev/null
    die "main على الريموت فيه كوميتات مش عندي والدمج اتعارض — محتاج قرار"
  fi
  echo "merge: تم"
fi

if done_stage gate; then echo "== 2) البوابة (خلصت قبل كده)"; else
echo "== 2) البوابة"
node scripts/check-silent-catch.mjs || die "فشل بيتحوّل لفراغ بصمت — check:silent-catch"
node scripts/check-classes.mjs >/dev/null || die "check:classes فشل"
node scripts/check-ui-copy.mjs >/dev/null || die "check:ui-copy فشل — كلام كود في نص بيشوفه المستخدم"
node scripts/check-form-errors.mjs >/dev/null || die "check:form-errors فشل — رسالة خطأ مش متعلنة" 
node scripts/check-tokens.mjs >/dev/null || die "check:tokens فشل"
node scripts/check-plurals.mjs >/dev/null || die "check:plurals فشل — رقم+اسم من غير counted()"
node --experimental-strip-types scripts/check-xlsx.ts >/dev/null || die "check:xlsx فشل — مسار Excel"
# كومبوننت مبني ومش موصول = كود ميت (FeeForms · PushNotifications · FeePayments).
node scripts/check-orphans.mjs >/dev/null || die "check:orphans فشل — كومبوننت مش موصول"
node scripts/check-audit-labels.mjs >/dev/null || die "check:audit-labels فشل — حركة في السجل من غير اسم"
npm run lint >/dev/null 2>&1 || die "lint فشل — نفس الأمر اللي الـCI بيشغّله (eslint .)"
node scripts/check-permissions-helper.mjs >/dev/null || die "check:permissions فشل — فحص صلاحية على المصفوفة مباشرة بدل can()"
node scripts/check-file-inputs.mjs >/dev/null || die "check:file-inputs فشل — حقل رفع مش قابل للكيبورد"
npx tsc --noEmit || die "tsc فشل"
npx prettier --check . >/dev/null || die "format:check فشل"
mark gate
fi

if done_stage build; then echo "== 3) بناء (خلص قبل كده)"; else
echo "== 3) بناء"
export NEXT_PUBLIC_BASE_PATH="$BASE_PATH" NEXT_PUBLIC_OPEN_ACCESS=true NEXT_PUBLIC_API_URL="$API_URL"
if ! npm run build > /tmp/pub-build.log 2>&1; then
  tail -20 /tmp/pub-build.log
  die "البناء فشل"
fi
echo "build_exit=0"
NEXT_PUBLIC_BASE_PATH="$BASE_PATH" node scripts/postbuild.mjs >/dev/null || die "postbuild فشل"
# أحجام الباندل: حتمي، من ./out، بلا شبكة — بيمسك «أصل دخل الشاشة» أو «ملف اتضاعف»
# في ثانية. الجولة الكاملة على شبكة مبطّئة (audit-network) بتاخد ~٩٠ ثانية، فمكانها
# فحص دوري مش بوابة نشر.
node scripts/check-asset-sizes.mjs out scripts/visual/baseline-sizes.txt || die "أحجام الباندل زادت عن الـbaseline — الفئة والملفات في اللوج فوق"
mark build
fi

# فحص وضع الخطأ بيقيس ./out — فمكانه بعد البناء مش قبله. قبل كده كان بيشتغل قبل
# البناء، فكان بيقيس بناء قديم (أو بيموت على شجرة نضيفة مفيهاش out خالص)، وده كان
# بيخلي البوابة تقول «سليم» عن كود مش هو اللي بيتنشر.
# الفحص بيشغّل الـmock والسيرفر بنفسه ويقفلهم (scripts/error-states/run.sh).
if done_stage errors; then echo "== 4) فحص وضع الخطأ (خلص قبل كده)"; else
echo "== 4) فحص وضع الخطأ"
if ! bash scripts/error-states/run.sh >/tmp/error-states.log 2>&1; then
  grep -vE 'dbus|ERROR:' /tmp/error-states.log | tail -25
  die "check:error-states فشل — التفاصيل في /tmp/error-states.log"
fi
mark errors
fi

# الفحص البصري (٣٩ سيناريو): بيقيس ./out اللي هيتنشر، فمكانه بعد البناء.
# العدد بيتقرا من لوج الفحص نفسه مش من الذاكرة، والـbaseline في
# scripts/visual/baseline.txt — أي نشر بعدد أقل = تراجع وبيوقف.
# **لو الفحص ماتشغّلش** (الساندبوكس قفل، البورت مشغول، السيرفر ماقامش) بنقف
# ونقول السبب. السكوت عنه ودفع الكود وكأنه عدّى هو نفس غلطة «داخل الطابور».
if done_stage probe; then echo "== 4ب) الفحص البصري (خلص قبل كده)"; else
echo "== 4ب) الفحص البصري"
BASELINE=$(tr -dc '0-9' < scripts/visual/baseline.txt 2>/dev/null)
[ -n "$BASELINE" ] || die "مفيش baseline في scripts/visual/baseline.txt — مش هننشر"
PROBE_LOG=/tmp/pub-probe.log
bash scripts/visual/run-probe.sh > "$PROBE_LOG" 2>&1
probe_st=$?
if ! grep -q "الملخص:" "$PROBE_LOG"; then
  grep -vE 'dbus|ERROR:' "$PROBE_LOG" | tail -20
  die "الفحص ماتشغّلش — مفيش ملخص في $PROBE_LOG (exit=$probe_st). مش هننشر."
fi
PROBE_TOTAL=$(node -e '
const fs=require("fs");
const s=fs.readFileSync(process.argv[1],"utf8");
const i=s.indexOf("الملخص:");
const t=s.slice(i+7);
const a=JSON.parse(t.slice(t.indexOf("["),t.lastIndexOf("]")+1));
const bad=a.filter((x)=>!x.ok).length;
console.log(a.length+" "+bad);
' "$PROBE_LOG") || die "مش قادر أقرا عدد الفحص من $PROBE_LOG"
PROBE_COUNT=${PROBE_TOTAL% *}
PROBE_BAD=${PROBE_TOTAL#* }
echo "probe_total=$PROBE_COUNT probe_failed=$PROBE_BAD baseline=$BASELINE"
[ "$PROBE_BAD" -eq 0 ] || die "الفحص البصري: $PROBE_BAD سيناريو فاشل من $PROBE_COUNT — شوف $PROBE_LOG"
[ "$PROBE_COUNT" -ge "$BASELINE" ] || die "تراجع: الفحص $PROBE_COUNT سيناريو والـbaseline $BASELINE — وقفنا"
mark probe
fi

# الموبايل: نفس الـ٣٩ سيناريو على ٣٩٠×٨٤٤ + قياس الشاشات الستة (تمرير أفقي · ٤٤×٤٤ · نص مقطوع).
# الـbaseline بتاعه في scripts/visual/baseline-mobile.txt — رقمين منفصلين لأن الموبايل
# ميتقاسش بعدد المكتب. أي واحد ناقص أو ماتشغّلش = وقف.
if done_stage mobile; then echo "== 4ج) الموبايل (خلص قبل كده)"; else
echo "== 4ج) الموبايل"
MBASELINE=$(tr -dc '0-9' < scripts/visual/baseline-mobile.txt 2>/dev/null)
[ -n "$MBASELINE" ] || die "مفيش scripts/visual/baseline-mobile.txt — مش هننشر"
MPROBE_LOG=/tmp/pub-probe-mobile.log
PROBE_MOBILE=1 bash scripts/visual/run-probe.sh > "$MPROBE_LOG" 2>&1
mprobe_st=$?
if ! grep -q "الملخص:" "$MPROBE_LOG"; then
  grep -vE 'dbus|ERROR:' "$MPROBE_LOG" | tail -20
  die "فحص الموبايل ماتشغّلش — مفيش ملخص في $MPROBE_LOG (exit=$mprobe_st). مش هننشر."
fi
MPROBE=$(node -e '
const fs=require("fs");
const s=fs.readFileSync(process.argv[1],"utf8");
const i=s.indexOf("الملخص:");
const t=s.slice(i+7);
const a=JSON.parse(t.slice(t.indexOf("["),t.lastIndexOf("]")+1));
console.log(a.length+" "+a.filter((x)=>!x.ok).length);
' "$MPROBE_LOG") || die "مش قادر أقرا عدد فحص الموبايل"
MCOUNT=${MPROBE% *}
MBAD=${MPROBE#* }
echo "mobile_total=$MCOUNT mobile_failed=$MBAD baseline_mobile=$MBASELINE"
[ "$MBAD" -eq 0 ] || die "فحص الموبايل: $MBAD سيناريو فاشل من $MCOUNT — شوف $MPROBE_LOG"
[ "$MCOUNT" -ge "$MBASELINE" ] || die "تراجع في الموبايل: $MCOUNT سيناريو والـbaseline $MBASELINE — وقفنا"

MAUDIT_LOG=/tmp/pub-mobile-audit.log
if ! bash scripts/visual/run-mobile-audit.sh > "$MAUDIT_LOG" 2>&1; then
  grep -vE 'dbus|ERROR:' "$MAUDIT_LOG" | tail -20
  die "قياس الموبايل ماتشغّلش أو وقف — شوف $MAUDIT_LOG"
fi
grep -q "اختبار الأداة: عنصر ٦٠٠px محقون → اتمسك" "$MAUDIT_LOG" || die "أداة القياس مامسكتش الكسر المحقون — الأرقام مش دليل"
MOBILE_BROKEN=$(node -e '
const fs=require("fs");
const s=fs.readFileSync(process.argv[1],"utf8");
const i=s.indexOf("الملخص:");
const t=s.slice(i+7);
const a=JSON.parse(t.slice(t.indexOf("["),t.lastIndexOf("]")+1));
const bad=a.filter((x)=>x.overflowPx>0||x.wider>0||x.small>0||x.clipped>0);
console.log(bad.length+" "+bad.map((b)=>b.screen).join(","));
' "$MAUDIT_LOG") || die "مش قادر أقرا قياس الموبايل"
MBROKEN=${MOBILE_BROKEN%% *}
echo "mobile_screens_broken=$MBROKEN"
[ "$MBROKEN" -eq 0 ] || die "الموبايل فيه $MBROKEN شاشة مكسورة — شوف $MAUDIT_LOG"
mark mobile
fi

NEXT_PUBLIC_BASE_PATH="$BASE_PATH" node scripts/check-assets.mjs out 2>&1 | tail -2
[ "${PIPESTATUS[0]}" -eq 0 ] || die "مراجع الأصول فيها ناقص"
npm test 2>&1 | grep -E "^# (pass|fail)"
[ "${PIPESTATUS[0]}" -eq 0 ] || die "الاختبارات فشلت"

# دفع main بعد البوابة: قبل كده كان بيتبعت قبل أي فحص، فكود مكسور بيوصل الريموت
# قبل ما حد يشوف إنه مكسور.
echo "== 5) دفع main"
main_out=$(git push "$AUTH" refs/heads/main:refs/heads/main 2>&1); main_st=$?
printf '%s\n' "$main_out" | scrub
echo "main_push_exit=$main_st"
[ "$main_st" -eq 0 ] || die "دفع main مرفوض — مش هنشر gh-pages من مصدر مش مرفوع"
main_sha=$(git rev-parse --short HEAD)
echo "main_sha=$main_sha"

echo "== 6) gh-pages"
rm -rf /tmp/ghp && cp -r out /tmp/ghp || die "نسخ out فشل"
cd /tmp/ghp || die "مش لاقي /tmp/ghp"
touch .nojekyll
git init -q -b gh-pages
git add -A
git -c user.email=agent@local -c user.name=agent commit -qm "publish ${main_sha} $(date -u +%FT%TZ)"
pages_out=$(git push -f "$AUTH" refs/heads/gh-pages:refs/heads/gh-pages 2>&1); pages_st=$?
printf '%s\n' "$pages_out" | scrub
echo "pages_push_exit=$pages_st"
[ "$pages_st" -eq 0 ] || die "دفع gh-pages فشل"
echo "pages_sha=$(git rev-parse --short HEAD)"
echo "منشور من main=$main_sha"
