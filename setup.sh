#!/usr/bin/env bash
# تثبيت وتشغيل المشروع بأمر واحد (ماك / لينكس).
#
#   ./setup.sh              تثبيت المكتبات وتشغيل السيرفر المحلي
#   ./setup.sh --build      تثبيت + بناء نسخة الإنتاج + معاينة
#
# لو الملف مش قابل للتنفيذ:  bash setup.sh
set -euo pipefail

cd "$(dirname "$0")"

info() { printf '\033[1;36m%s\033[0m\n' "$1"; }
warn() { printf '\033[1;33m%s\033[0m\n' "$1"; }
fail() { printf '\033[1;31m%s\033[0m\n' "$1" >&2; exit 1; }

info "HAMZZA LAW — إعداد المشروع"

# ١) Node.js
if ! command -v node >/dev/null 2>&1; then
  fail "Node.js مش متثبت. نزّله من https://nodejs.org (نسخة LTS) وشغّل الأمر تاني."
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
NODE_MINOR="$(node -p 'process.versions.node.split(".")[1]')"
if [ "$NODE_MAJOR" -lt 20 ] || { [ "$NODE_MAJOR" -eq 20 ] && [ "$NODE_MINOR" -lt 11 ]; }; then
  fail "النسخة $(node -v) قديمة. المطلوب Node.js 20.11 أو أحدث (المُوصى به 22)."
fi
info "Node.js $(node -v) ✓"

# ٢) npm
command -v npm >/dev/null 2>&1 || fail "npm مش موجود. ثبّت Node.js من الموقع الرسمي."

# ٣) المكتبات
if [ -f package-lock.json ]; then
  info "تثبيت المكتبات (npm ci)…"
  npm ci
else
  warn "مفيش package-lock.json — هستخدم npm install"
  npm install
fi

# ٤) ملف الإعدادات (اختياري)
if [ ! -f .env.local ] && [ -f .env.example ]; then
  cp .env.example .env.local
  info "عملت .env.local من .env.example (القيم الافتراضية كفاية للتشغيل المحلي)."
fi

# ٥) الفحص
info "فحص سريع…"
npm run lint
npm run test

# ٦) التشغيل
if [ "${1:-}" = "--build" ]; then
  info "بناء نسخة الإنتاج…"
  NEXT_PUBLIC_BASE_PATH="${NEXT_PUBLIC_BASE_PATH:-}" npm run build
  info "التشغيل على http://127.0.0.1:8099/"
  npm run preview
else
  info "كل حاجة جاهزة. السيرفر شغال على: http://localhost:3010"
  info "للإيقاف: Ctrl + C"
  npm run dev
fi
