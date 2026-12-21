#!/bin/bash
# فحص «الخطأ ما يظهرش كفاضي» — أمر واحد.
#
# قبل كده كان محتاج mock على 8444 وسيرفر على 8099 بيتشغّلوا بالإيد، والوصفة في
# الـREADME بتقول `npx serve out -l 8099` وده بيرد 404 على بادئة /hamzza-law-pages/،
# فالفحص كان بيطلع «20 شاشة: مفيش قياس» ومحدش بيشوفه. فحص مش قابل للتشغيل بأمر
# واحد = فحص مقفول.
#
# السكربت بيشغّل الاتنين على بورتات فاضية، بيستنّى يردّوا، بيشغّل الفحص، وبيقفلهم
# دايمًا (trap) — بنفس منطق scripts/publish.sh.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
OUT="$REPO/out"
PREFIX=/hamzza-law-pages

[ -d "$OUT" ] || {
  echo "STOP: مفيش ./out — شغّل npm run build الأول" >&2
  exit 1
}

free_port() {
  python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()'
}

# الشهادة الموقّعة ذاتيًا للـmock. مش بتتكومت (scripts/error-states/*.pem في .gitignore).
if [ ! -f "$HERE/cert.pem" ] || [ ! -f "$HERE/key.pem" ]; then
  echo "== شهادة الـmock مش موجودة — بتتولد"
  openssl req -x509 -newkey rsa:2048 -nodes -keyout "$HERE/key.pem" -out "$HERE/cert.pem" -days 30 \
    -subj "/CN=hamzza-law.info-hamzzalaw.workers.dev" \
    -addext "subjectAltName=DNS:hamzza-law.info-hamzzalaw.workers.dev" >/dev/null 2>&1 ||
    {
      echo "STOP: توليد الشهادة فشل" >&2
      exit 1
    }
fi

mkdir -p "$HERE/logs"
# الـprobe بيتنسخ هنا كمان، مش بس جوه check.mjs: الاستعداد تحت بيسأل عن
# __states.html، وكل بناء جديد بيمسح out فالصفحة بتختفي والسيرفر «مبيردّش».
cp "$HERE/probe.html" "$OUT/__states.html" # الـmock بيكتب logs/requests.log — من غير المجلد بيرمي ويسقط

SITE_PORT=$(free_port)
MOCK_PORT=$(free_port)

MOCK_MODE=error python3 "$HERE/mock-api.py" "$MOCK_PORT" >/tmp/error-states-mock.log 2>&1 &
MOCK_PID=$!
python3 "$HERE/serve-prefix.py" "$OUT" "$PREFIX" "$SITE_PORT" >/tmp/error-states-site.log 2>&1 &
SITE_PID=$!
cleanup() { kill "$MOCK_PID" "$SITE_PID" 2>/dev/null; wait "$MOCK_PID" "$SITE_PID" 2>/dev/null; }
trap cleanup EXIT

# استنّى السيرفر والـmock يردّوا قبل ما نقيس — «مفيش قياس» كانت بتطلع من سيرفر لسه مقفول.
ready=0
for _ in $(seq 1 50); do
  if curl -sf -o /dev/null "http://127.0.0.1:$SITE_PORT$PREFIX/__states.html" 2>/dev/null &&
    curl -skf -o /dev/null "https://127.0.0.1:$MOCK_PORT/api/auth/open" 2>/dev/null; then
    ready=1
    break
  fi
  sleep 0.2
done
if [ "$ready" -ne 1 ]; then
  echo "STOP: السيرفر أو الـmock مردّش — شوف /tmp/error-states-site.log و/tmp/error-states-mock.log" >&2
  exit 1
fi

SITE_URL="http://127.0.0.1:$SITE_PORT" MOCK_PORT="$MOCK_PORT" node "$HERE/check.mjs" "$@"
st=$?
echo "check:error-states exit=$st"
exit "$st"
