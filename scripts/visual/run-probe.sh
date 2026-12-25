#!/bin/bash
# تشغيل فحص السلوك (probe-form-failure.mjs) بأمر واحد.
#
# البروب محتاج mock على **8444 بالظبط** (كروم بيوجّه الـAPI الحقيقي على 127.0.0.1:8444
# بـ--host-resolver-rules) وسايت على 8099. قبل كده كنت بشغّلهم بالإيد كل مرة.
# البورتات ثابتة لأن التوجيه في البروب ثابت، والسكربت بيرفض يمشي لو مشغولة.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
OUT="$REPO/out"
PREFIX=/hamzza-law-pages
SITE_PORT=${SITE_PORT:-8099}
MOCK_PORT=${MOCK_PORT:-8444}

[ -d "$OUT" ] || { echo "STOP: مفيش ./out — اعمل بناء الأول" >&2; exit 1; }
for p in "$SITE_PORT" "$MOCK_PORT"; do
  if python3 -c "import socket,sys;s=socket.socket();sys.exit(0 if s.connect_ex(('127.0.0.1',$p))==0 else 1)"; then
    echo "STOP: البورت $p مشغول — قفل اللي شغّله الأول" >&2; exit 1
  fi
done

HERE_ERR="$REPO/scripts/error-states"
if [ ! -f "$HERE_ERR/cert.pem" ] || [ ! -f "$HERE_ERR/key.pem" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -keyout "$HERE_ERR/key.pem" -out "$HERE_ERR/cert.pem" -days 30 \
    -subj "/CN=hamzza-law.info-hamzzalaw.workers.dev" \
    -addext "subjectAltName=DNS:hamzza-law.info-hamzzalaw.workers.dev" >/dev/null 2>&1
fi
mkdir -p "$HERE_ERR/logs"

# **بروفايل كروم بيتنضف كل تشغيل.** البناء بيدّي أسماء chunks جديدة، والبروفايل
# المحفوظ بيفضل عنده HTML قديم بيشاور على ملفات مش موجودة → «الصفحة محتاجة تحميل
# من جديد» في كل السيناريوهات، والفحص يقول فشل وهو مش قايس حاجة.
rm -rf /tmp/probe-form-profile

MOCK_MODE=data python3 "$HERE_ERR/mock-api.py" "$MOCK_PORT" >/tmp/probe-mock.log 2>&1 &
MOCK_PID=$!
python3 "$HERE_ERR/serve-prefix.py" "$OUT" "$PREFIX" "$SITE_PORT" >/tmp/probe-site.log 2>&1 &
SITE_PID=$!
cleanup() { kill "$MOCK_PID" "$SITE_PID" 2>/dev/null; wait "$MOCK_PID" "$SITE_PID" 2>/dev/null; }
trap cleanup EXIT

ready=0
for _ in $(seq 1 60); do
  if curl -sf -o /dev/null "http://127.0.0.1:$SITE_PORT$PREFIX/login/" 2>/dev/null &&
    curl -skf -o /dev/null "https://127.0.0.1:$MOCK_PORT/api/auth/me" 2>/dev/null; then ready=1; break; fi
  sleep 0.25
done
[ "$ready" -eq 1 ] || { echo "STOP: السايت أو الـmock مردّش — شوف /tmp/probe-site.log و/tmp/probe-mock.log" >&2; exit 1; }

# سقف للتشغيل كله: لو عدّى، بنخرج بفشل مكتوب بدل ما نفضل معلّقين.
MAX=${PROBE_MAX_SECONDS:-1500}
SITE_URL="http://127.0.0.1:$SITE_PORT" timeout "$MAX" node "$HERE/probe-form-failure.mjs"
st=$?
if [ "$st" -eq 124 ]; then
  echo "✗ الفحص عدّى السقف الزمني ($MAX ثانية) واتقطع — مفيش نتيجة كاملة." >&2
fi
echo "probe exit=$st"
exit "$st"
