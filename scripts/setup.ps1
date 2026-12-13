# Smart Gas Safety — Windows setup helper
# Run from project root: .\scripts\setup.ps1

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot

Write-Host "=== Smart IoT Gas Safety Setup ===" -ForegroundColor Cyan
Write-Host "Project root: $Root"

function Ensure-Env($dir) {
  $example = Join-Path $dir '.env.example'
  $envFile = Join-Path $dir '.env'
  if ((Test-Path $example) -and -not (Test-Path $envFile)) {
    Copy-Item $example $envFile
    Write-Host "Created $envFile — edit credentials before production use." -ForegroundColor Yellow
  } elseif (Test-Path $envFile) {
    Write-Host "Found existing $envFile"
  }
}

# Node check
try {
  $node = node -v
  $npm = npm -v
  Write-Host "Node $node / npm $npm"
} catch {
  Write-Error "Node.js not found. Install LTS from https://nodejs.org and re-run."
}

Ensure-Env (Join-Path $Root 'backend')
Ensure-Env (Join-Path $Root 'dashboard')

# Help native postinstall scripts on Windows
$env:npm_config_script_shell = 'C:\Windows\System32\cmd.exe'

Write-Host "`nInstalling backend dependencies..." -ForegroundColor Cyan
Push-Location (Join-Path $Root 'backend')
npm install --script-shell "C:\Windows\System32\cmd.exe"
npm run init-db
Pop-Location

Write-Host "`nInstalling dashboard dependencies..." -ForegroundColor Cyan
Push-Location (Join-Path $Root 'dashboard')
npm install --script-shell "C:\Windows\System32\cmd.exe"
Pop-Location

Write-Host "`nSetup complete." -ForegroundColor Green
Write-Host "Next steps:"
Write-Host "  1) Edit backend\.env and dashboard\.env"
Write-Host "  2) Edit firmware\esp32-gas-safety\config.h"
Write-Host "  3) cd backend; npm run dev"
Write-Host "  4) cd dashboard; npm run dev"
Write-Host "  5) Flash ESP32 firmware in Arduino IDE"
Write-Host "Docs: docs\installation-windows.md"
