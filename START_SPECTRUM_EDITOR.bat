@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Spectrum Editor - Bun Auto Launcher
color 0B

echo ======================================================
echo       SPECTRUM EDITOR - BUN AUTO RUN
echo ======================================================
echo.

REM Add the standard Bun install directory to this session PATH.
if exist "%USERPROFILE%\.bun\bin\bun.exe" set "PATH=%USERPROFILE%\.bun\bin;%PATH%"

REM Install Bun automatically when it is not available.
where bun >nul 2>nul
if errorlevel 1 (
    echo [INFO] Bun tidak ditemukan. Memulai instalasi otomatis...
    where powershell >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] PowerShell tidak ditemukan. Instal Bun dari https://bun.sh
        pause
        exit /b 1
    )
    powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://bun.sh/install.ps1 | iex"
    if errorlevel 1 (
        echo [ERROR] Instalasi Bun gagal. Periksa koneksi internet atau instal manual dari https://bun.sh
        pause
        exit /b 1
    )
    if exist "%USERPROFILE%\.bun\bin\bun.exe" set "PATH=%USERPROFILE%\.bun\bin;%PATH%"
)

where bun >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Bun belum tersedia di PATH.
    echo Tutup CMD, buka kembali, lalu jalankan BAT ini lagi.
    pause
    exit /b 1
)

echo [OK] Bun version:
bun --version
echo.

if not exist "package.json" (
    echo [ERROR] package.json tidak ditemukan.
    echo Letakkan BAT ini di folder utama proyek Spectrum Editor.
    pause
    exit /b 1
)
if not exist "bun.lock" (
    echo [ERROR] bun.lock tidak ditemukan. Pastikan menggunakan ZIP versi Bun.
    pause
    exit /b 1
)

REM Install or verify project dependencies.
echo [INFO] Memeriksa dan memasang dependensi...
call bun install --frozen-lockfile
if errorlevel 1 (
    echo.
    echo [ERROR] Instalasi dependensi gagal. Periksa koneksi internet dan bun.lock.
    pause
    exit /b 1
)

REM Kill any process currently listening on TCP port 3000 before starting Vite.
echo.
echo [INFO] Memeriksa port 3000...
if not exist "KILL_PORT_3000.ps1" (
    echo [ERROR] KILL_PORT_3000.ps1 tidak ditemukan.
    pause
    exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0KILL_PORT_3000.ps1"
if errorlevel 1 (
    echo [ERROR] Port 3000 gagal dikosongkan.
    echo Tutup proses yang memakai port tersebut secara manual, lalu coba lagi.
    pause
    exit /b 1
)

echo.
echo [INFO] Port 3000 siap digunakan.
echo [INFO] Menjalankan Spectrum Editor...
echo [INFO] Browser akan terbuka otomatis setelah server aktif.
echo [INFO] URL: http://127.0.0.1:3000
echo [INFO] Biarkan jendela ini tetap terbuka selama aplikasi digunakan.
echo [INFO] Tekan Ctrl+C untuk menghentikan server.
echo.

REM Open the browser only after Vite responds.
start "Spectrum Editor - Browser Opener" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "$url='http://127.0.0.1:3000'; for($i=0; $i -lt 60; $i++){ try { $r=Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2; if($r.StatusCode -ge 200){ Start-Process $url; exit 0 } } catch {}; Start-Sleep -Seconds 1 }; exit 1"

call bun run dev -- --host 127.0.0.1 --strictPort
if errorlevel 1 (
    echo.
    echo [ERROR] Spectrum Editor berhenti karena terjadi kesalahan.
    pause
)
endlocal
