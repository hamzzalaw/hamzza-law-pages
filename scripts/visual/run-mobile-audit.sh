#!/bin/bash
# قياس الموبايل بأمر واحد: mock على ٨٤٤٤ + سايت على ٨٠٩٩ + كروم بعرض التليفون.
# نفس بنية run-probe.sh (البورتات ثابتة لأن التوجيه في السكربت ثابت).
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
    echo "STOP: البورت $p مشغول" >&2; exit 1
  fi
done

HERE_ERR="$REPO/scripts/error-states"
mkdir -p "$HERE_ERR/logs"
rm -rf /tmp/mobile-audit-profile

MOCK_MODE=data python3 "$HERE_ERR/mock-api.py" "$MOCK_PORT" >/tmp/mobile-mock.log 2>&1 &
MOCK_PID=$!
python3 "$HERE_ERR/serve-prefix.py" "$OUT" "$PREFIX" "$SITE_PORT" >/tmp/mobile-site.log 2>&1 &
SITE_PID=$!
cleanup() { kill "$MOCK_PID" "$SITE_PID" 2>/dev/null; wait "$MOCK_PID" "$SITE_PID" 2>/dev/null; }
trap cleanup EXIT

sleep 1
cd "$REPO" || exit 1
node scripts/visual/audit-mobile.mjs
