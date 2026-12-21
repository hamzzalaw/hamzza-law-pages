#!/bin/bash
# لقطات بوابة الموكل — بتشغّل الـmock والموقع على بورتات فاضية وتقفلهم دايمًا.
#
# كل اللقطات على بيانات صناعية (scripts/portal/mock-portal.py). مفيش أي اتصال
# بالـAPI الحقيقي ومفيش دعوة بتتبعت لأي حد.
#
# الاستخدام:
#   bash scripts/portal/shots.sh            # كل الأنماط
#   MODE=empty bash scripts/portal/shots.sh # نمط واحد
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
OUT="$REPO/out"
PREFIX=/hamzza-law-pages
DEST=${DEST:-/downloads}

[ -d "$OUT" ] || {
  echo "STOP: مفيش ./out — شغّل npm run build الأول" >&2
  exit 1
}

free_port() {
  python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()'
}

cp "$HERE/probe.html" "$OUT/__portal.html"

SITE_PORT=$(free_port)
MOCK_PORT=$(free_port)
python3 "$HERE/serve-prefix.py" "$OUT" "$PREFIX" "$SITE_PORT" >/tmp/portal-site.log 2>&1 &
SITE_PID=$!
cleanup() { kill "$SITE_PID" "${MOCK_PID:-}" 2>/dev/null; }
trap cleanup EXIT

shot() { # $1=mode $2=name $3=route $4=w $5=h [$6=extra query]
  local mode=$1 name=$2 route=$3 w=$4 h=$5 extra=${6:-}
  PORTAL_MODE="$mode" python3 "$HERE/mock-portal.py" "$MOCK_PORT" >/tmp/portal-mock-$mode.log 2>&1 &
  local mp=$!
  for _ in $(seq 1 40); do
    curl -skf -o /dev/null "https://127.0.0.1:$MOCK_PORT/api/portal/me" 2>/dev/null && break
    sleep 0.2
  done
  google-chrome --headless=old --no-sandbox --disable-gpu --disable-dev-shm-usage --no-first-run \
    --ignore-certificate-errors --user-data-dir="/tmp/pshot-$name" \
    --host-resolver-rules="MAP hamzza-law.info-hamzzalaw.workers.dev 127.0.0.1:$MOCK_PORT" \
    --virtual-time-budget=15000 --window-size=$((w + 20)),$((h + 20)) \
    --screenshot="$DEST/$name.png" \
    "http://127.0.0.1:$SITE_PORT$PREFIX/__portal.html?r=$route&w=$w&h=$h&$extra" >/dev/null 2>&1
  echo "$name ($mode, ${w}px) -> $DEST/$name.png"
  kill $mp 2>/dev/null
}

for _ in $(seq 1 40); do
  curl -sf -o /dev/null "http://127.0.0.1:$SITE_PORT$PREFIX/__portal.html" 2>/dev/null && break
  sleep 0.2
done

# شاشة الدخول
shot badinvite portal-login-failed "" 390 900 "t=pt_synthetic_used&notok=1"
shot data portal-login-nolink "" 390 900 "notok=1"
shot notdeployed portal-login-unavailable "" 390 900 "t=pt_synthetic&notok=1"
# القضايا
shot data portal-cases-data cases 390 900
shot empty portal-cases-empty cases 390 900
shot error portal-cases-error cases 390 900
shot noshare portal-cases-noshare cases 390 900
shot gated portal-cases-gated cases 390 900
# تفاصيل القضية
shot data portal-case-data cases/view 390 900 "id=case-syn-1"
shot empty portal-case-empty cases/view 390 900 "id=case-syn-1"
shot error portal-case-error cases/view 390 900 "id=case-syn-1"
shot data portal-case-notfound cases/view 390 900 "id=case-missing"
# الرسائل والفواتير
shot data portal-messages-data messages 390 900
shot empty portal-messages-empty messages 390 900
shot error portal-messages-error messages 390 900
shot data portal-invoices-data invoices 390 900
shot empty portal-invoices-empty invoices 390 900
# عرض المكتب
shot data portal-cases-wide cases 1440 900
shot data portal-case-wide cases/view 1440 900 "id=case-syn-1"
