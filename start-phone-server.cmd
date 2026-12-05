@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"

echo.
echo ============================================
echo   NIGHTNOOK  Phone Access
echo ============================================
echo.
echo Keep this window open while using the site.
echo On your phone, open one of these addresses:
echo.

for /f "tokens=2 delims=:" %%A in ('ipconfig ^| findstr /i "IPv4"') do (
  set "ADDR=%%A"
  set "ADDR=!ADDR: =!"
  if not "!ADDR!"=="" echo   http://!ADDR!:8080/
)

echo.
echo Phone and computer must be on the same Wi-Fi.
echo If the phone cannot connect, allow Python on Private networks
echo in Windows Firewall, or use an HTTPS-hosted copy of this folder.
echo.
echo Press Ctrl+C to stop the server.
echo.

python -m http.server 8080 --bind 0.0.0.0

echo.
echo Server stopped.
pause
