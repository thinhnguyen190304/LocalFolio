# Build app bằng toolchain Rust GNU (dùng khi máy KHÔNG có Visual Studio C++ Build Tools).
# Yêu cầu: rustup toolchain x86_64-pc-windows-gnu (mặc định) + w64devkit (gcc, dlltool, windres).
# Cách dùng:  powershell -ExecutionPolicy Bypass -File scripts\build-windows-gnu.ps1
# (Trên máy có MSVC thì chỉ cần chạy `npm run tauri build` bình thường, không cần script này.)

# Không đặt ErrorActionPreference = Stop: PowerShell 5.1 coi stderr của lệnh native (npm/vite cảnh báo) là lỗi dừng giữa chừng.
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
$w64 = Join-Path $env:LOCALAPPDATA "w64devkit\w64devkit\bin"
if (-not (Test-Path (Join-Path $w64 "gcc.exe"))) {
    throw "Không tìm thấy w64devkit tại $w64. Tải w64devkit-x64 từ https://github.com/skeeto/w64devkit/releases và giải nén vào $env:LOCALAPPDATA\w64devkit."
}

$nodeDir = (Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if ($nodeDir) { $nodeDir = Split-Path -Parent $nodeDir } else { $nodeDir = "C:\Program Files\nodejs" }

$env:Path = "$cargoBin;$w64;$nodeDir;C:\Windows\System32;C:\Windows;C:\Windows\System32\Wbem"
$env:CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER = "rust-lld"
$env:CC_x86_64_pc_windows_gnu = Join-Path $w64 "gcc.exe"
$env:AR_x86_64_pc_windows_gnu = Join-Path $w64 "ar.exe"
$env:WINDRES = Join-Path $w64 "windres.exe"

& npm run tauri build @args 2>&1 | ForEach-Object { "$_" }
exit $LASTEXITCODE
