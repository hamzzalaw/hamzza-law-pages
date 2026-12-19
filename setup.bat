@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
REM ---------------------------------------------------------------------------
REM  تثبيت وتشغيل المشروع بأمر واحد (ويندوز).
REM
REM    دوس مرتين على الملف ده، أو من CMD:  setup.bat
REM    للبناء والمعاينة:                    setup.bat --build
REM ---------------------------------------------------------------------------

cd /d "%~dp0"

echo.
echo ==========================================
echo   HAMZZA LAW - إعداد المشروع
echo ==========================================
echo.

REM ── ١) Node.js ──
where node >nul 2>nul
if errorlevel 1 (
  echo [خطأ] Node.js مش متثبت.
  echo نزّله من https://nodejs.org - اختار نسخة LTS - وشغّل الملف ده تاني.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do set NODEV=%%v
echo Node.js !NODEV! - تمام

REM ── ٢) المكتبات ──
if exist package-lock.json (
  echo.
  echo تثبيت المكتبات ^(npm ci^)...
  call npm ci
) else (
  echo.
  echo مفيش package-lock.json - هستخدم npm install
  call npm install
)
if errorlevel 1 (
  echo.
  echo [خطأ] تثبيت المكتبات فشل. اتأكد إن فيه إنترنت، وشوف الرسالة فوق.
  pause
  exit /b 1
)

REM ── ٣) ملف الإعدادات ──
if not exist .env.local (
  if exist .env.example (
    copy /y .env.example .env.local >nul
    echo عملت .env.local من .env.example
  )
)

REM ── ٤) الفحص ──
echo.
echo فحص سريع...
call npm run lint
if errorlevel 1 goto failed
call npm run test
if errorlevel 1 goto failed

REM ── ٥) التشغيل ──
echo.
if /i "%~1"=="--build" (
  echo بناء نسخة الإنتاج...
  call npm run build
  if errorlevel 1 goto failed
  echo.
  echo التشغيل على http://127.0.0.1:8099/
  call npm run preview
) else (
  echo كل حاجة جاهزة. السيرفر شغال على: http://localhost:3010
  echo للإيقاف: Ctrl + C
  echo.
  call npm run dev
)
exit /b 0

:failed
echo.
echo [خطأ] الفحص أو البناء فشل. شوف الرسالة فوق.
echo لو المشكلة في TypeScript: npm run typecheck
pause
exit /b 1
