@echo off
setlocal
cd /d "%~dp0"
for /f "tokens=2 delims=@" %%V in ('powershell.exe -NoProfile -Command "(Get-Content -Raw package.json | ConvertFrom-Json).packageManager"') do set "BUN_VERSION=%%V"
if not exist "scripts\bun-%BUN_VERSION%.sha256" exit /b 1
set "UV_VERSION=0.13.13"
set "ARCH=x86_64"
set "BUN_ARCH=x64-baseline"
if /i "%PROCESSOR_ARCHITECTURE%"=="ARM64" (
    set "ARCH=aarch64"
    set "BUN_ARCH=aarch64"
)
set "BIN=%CD%\.tools\windows-%ARCH%\%BUN_VERSION%-%UV_VERSION%"
if not exist "%BIN%" mkdir "%BIN%" || exit /b 1
set "PATH=%BIN%;%PATH%"
set "PKG=bun-windows-%BUN_ARCH%"
if not exist "%BIN%\bun.exe" (
    echo Downloading Bun...
    curl.exe -fsSL --retry 3 "https://github.com/oven-sh/bun/releases/download/bun-v%BUN_VERSION%/%PKG%.zip" -o "%BIN%\bun.zip" || exit /b 1
    powershell.exe -NoProfile -Command "$hash = (Get-FileHash -LiteralPath (Join-Path $env:BIN 'bun.zip') -Algorithm SHA256).Hash; if ((Get-Content 'scripts/bun-%BUN_VERSION%.sha256') -notcontains ($hash + '  %PKG%.zip')) { throw 'Bun checksum mismatch.' }" || exit /b 1
    tar.exe -xf "%BIN%\bun.zip" -C "%BIN%" --strip-components 1 %PKG%/bun.exe || exit /b 1
    del "%BIN%\bun.zip"
)
if not exist "%BIN%\uv.exe" (
    echo Downloading uv...
    curl.exe -fsSL --retry 3 "https://github.com/astral-sh/uv/releases/download/%UV_VERSION%/uv-%ARCH%-pc-windows-msvc.zip" -o "%BIN%\uv.zip" || exit /b 1
    tar.exe -xf "%BIN%\uv.zip" -C "%BIN%" uv.exe || exit /b 1
    del "%BIN%\uv.zip"
)
"%BIN%\bun.exe" scripts/lab.ts %*
