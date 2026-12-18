@echo off
setlocal
cd /d "%~dp0"
set "BUN_VERSION=1.4.5"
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
    curl.exe -fsSL --retry 3 "https://registry.npmjs.org/@oven/%PKG%/-/%PKG%-%BUN_VERSION%.tgz" -o "%BIN%\bun.tgz" || exit /b 1
    tar.exe -xzf "%BIN%\bun.tgz" -C "%BIN%" --strip-components 2 package/bin/bun.exe || exit /b 1
    del "%BIN%\bun.tgz"
)
if not exist "%BIN%\uv.exe" (
    echo Downloading uv...
    curl.exe -fsSL --retry 3 "https://github.com/astral-sh/uv/releases/download/%UV_VERSION%/uv-%ARCH%-pc-windows-msvc.zip" -o "%BIN%\uv.zip" || exit /b 1
    tar.exe -xf "%BIN%\uv.zip" -C "%BIN%" uv.exe || exit /b 1
    del "%BIN%\uv.zip"
)
"%BIN%\bun.exe" scripts/lab.ts %*
