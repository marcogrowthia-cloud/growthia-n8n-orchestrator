# Instalación/recuperación de n8n SIN Docker (Node >= 24). Idempotente.
#   .\install-node.ps1                        instalación nueva
#   .\install-node.ps1 -Restore <ruta.tgz>    recupera un respaldo (exige secrets\encryption.key ORIGINAL)
#   .\install-node.ps1 -AutoStart             además registra el inicio automático al iniciar sesión
#   .\install-node.ps1 -AutorizarPruebaMarco  siembra AUT-MARCO-PRUEBA-01 (proyecto DEMO-MARCO, gasto 0, 3 usos, 7 días)
param([string]$Restore = "", [switch]$AutoStart, [switch]$AutorizarPruebaMarco)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$major = [int]((node --version).TrimStart('v').Split('.')[0])
if ($major -lt 24) { throw "n8n 2.49.9 requiere Node >= 24 (instalado: $(node --version)). Actualiza desde https://nodejs.org" }
New-Item -ItemType Directory -Force secrets, data, runtime, logs | Out-Null
icacls secrets /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)F" | Out-Null
if ($Restore) {
  if (-not (Test-Path secrets\encryption.key)) { throw "Para restaurar, copia primero la encryption.key original en secrets\" }
  $expected = (Get-Content "$Restore.sha256").Split(" ")[0]
  if ((Get-FileHash $Restore -Algorithm SHA256).Hash.ToLower() -ne $expected) { throw "Suma SHA-256 no coincide" }
  if ((Test-Path data\.n8n) -and (Get-ChildItem data\.n8n).Count -gt 0) { throw "data\.n8n no está vacía; aborto" }
  New-Item -ItemType Directory -Force data\.n8n | Out-Null
  tar -xzf $Restore -C data\.n8n
}
if (-not (Test-Path secrets\encryption.key)) {
  $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  -join ($b | ForEach-Object { $_.ToString("x2") }) | Set-Content -NoNewline secrets\encryption.key
}
$ver = (Get-Content .env.example | Select-String '^N8N_VERSION=').ToString().Split('=')[1]
$installed = $null
if (Test-Path runtime\node_modules\n8n\package.json) { $installed = (Get-Content runtime\node_modules\n8n\package.json -Raw | ConvertFrom-Json).version }
if ($installed -ne $ver) {
  Write-Host "Instalando n8n $ver (varios minutos)..."
  # typescript 7.0.2 (publicado 2026-12-04) fue bloqueado por Avast como malicioso: se fuerza una versión estable conocida.
  # No usar --legacy-peer-deps: omite peers que n8n necesita (date-fns, ts-toolbelt) y rompe workflows.
  $pkg = '{"name":"growthia-n8n-runtime","private":true,"dependencies":{"n8n":"' + $ver + '"},"overrides":{"typescript":"5.9.3"}}'
  Set-Content -Path runtime\package.json -Value $pkg
  npm install --prefix runtime "n8n@$ver" --omit=dev --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "npm install falló" }
}
$up = $false
try { $up = (Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5678/healthz -TimeoutSec 2).StatusCode -eq 200 } catch {}
if (-not $up) { .\start-n8n.ps1 }
$extra = @(); if ($AutorizarPruebaMarco) { $extra += "--autorizar-prueba-marco" }
node bootstrap.mjs --url "http://127.0.0.1:5678" --internal-url "http://127.0.0.1:5678" --secrets .\secrets --workflows ..\workflows @extra
if ($LASTEXITCODE -ne 0) { throw "bootstrap falló" }
if ($AutoStart) {
  $act = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSScriptRoot\start-n8n.ps1`""
  Register-ScheduledTask -TaskName "GrowthIA n8n" -Action $act -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) -Force | Out-Null
  Write-Host "Inicio automático registrado (tarea 'GrowthIA n8n')"
}
Write-Host "Listo: http://127.0.0.1:5678 · contraseña owner en secrets\owner.pw"
