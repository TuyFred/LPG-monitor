# Expose local Node.js (:4000) with a public HTTPS URL for Vercel live data.
# Requires: cloudflared  OR  ngrok
# Backend must already be running (npm run dev in backend).

$ErrorActionPreference = 'Stop'
$Port = 4000

Write-Host "=== Expose LPG Node.js backend for Vercel ===" -ForegroundColor Cyan
Write-Host "Make sure backend is running on http://localhost:$Port" -ForegroundColor Yellow
Write-Host ""

$cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($cloudflared) {
  Write-Host "Using Cloudflare Tunnel (quick). Copy the https://*.trycloudflare.com URL into the Vercel login Backend URL field." -ForegroundColor Green
  Write-Host "Also set CORS in backend/.env if needed, then restart backend:" -ForegroundColor Green
  Write-Host '  CORS_ORIGIN=http://localhost:5173,https://*.vercel.app,*' -ForegroundColor Gray
  Write-Host ""
  & cloudflared tunnel --url "http://localhost:$Port"
  exit $LASTEXITCODE
}

$ngrok = Get-Command ngrok -ErrorAction SilentlyContinue
if ($ngrok) {
  Write-Host "Using ngrok. Copy the https Forwarding URL into the Vercel login Backend URL field." -ForegroundColor Green
  Write-Host ""
  & ngrok http $Port
  exit $LASTEXITCODE
}

Write-Host @"
Neither cloudflared nor ngrok was found.

Option A — Cloudflare (free, no account for quick tunnels):
  1. Download: https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/
  2. Add cloudflared.exe to PATH
  3. Run this script again

Option B — ngrok:
  1. Install from https://ngrok.com/download
  2. ngrok config add-authtoken <token>
  3. Run this script again

Then on your Vercel dashboard login page, paste the https://... URL as Live backend URL.
"@ -ForegroundColor Yellow
exit 1
