@echo off
rem ПаркирайБГ — двоен клик: пуска сървъра (ако не върви) и отваря приложението в отделен прозорец.
rem Спиране на сървъра: stop в същата папка с „npm run stop“.
chcp 65001 >nul
cd /d "%~dp0"
node scripts\launch.mjs %*
if errorlevel 1 (
  echo.
  echo Нещо не стана — виж съобщението по-горе ^(логът е в .next\launch.log^).
  pause
)
