# Start LPG Monitor locally (Node.js + Node-RED + Dashboard)
# No Render / cloud host required.

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$env:npm_config_script_shell = 'C:\Windows\System32\cmd.exe'

Write-Host "=== LPG Monitor local start ===" -ForegroundColor Cyan

function Ensure-Env($dir) {
  $example = Join-Path $dir '.env.example'
  $envFile = Join-Path $dir '.env'
  if ((Test-Path $example) -and -not (Test-Path $envFile)) {
    Copy-Item $example $envFile
    Write-Host "Created $envFile"
  }
}

Ensure-Env (Join-Path $Root 'backend')
Ensure-Env (Join-Path $Root 'dashboard')

Write-Host "Installing backend (Node.js + Node-RED)..." -ForegroundColor Cyan
Push-Location (Join-Path $Root 'backend')
npm install --script-shell "C:\Windows\System32\cmd.exe"
Pop-Location

Write-Host "Installing dashboard..." -ForegroundColor Cyan
Push-Location (Join-Path $Root 'dashboard')
npm install --script-shell "C:\Windows\System32\cmd.exe"
Pop-Location

Write-Host "`nStarting backend on :4000 (API + Node-RED /red)..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\backend'; npm run dev"

Start-Sleep -Seconds 2

Write-Host "Starting dashboard on :5173..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\dashboard'; npm run dev"

Write-Host @"

Open:
  Dashboard : http://localhost:5173
  Login     : lpg@system.com / Password123@!
  Node-RED  : http://localhost:4000/red
  Data file : backend\data\safety.json

"@ -ForegroundColor Cyan
