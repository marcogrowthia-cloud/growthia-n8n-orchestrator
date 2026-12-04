# Inicia n8n (modo Node) en segundo plano, solo en 127.0.0.1:5678. Registro en logs\n8n.log
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
. .\n8n-env.ps1
New-Item -ItemType Directory -Force logs | Out-Null
$exe = Join-Path $PSScriptRoot "runtime\node_modules\.bin\n8n.cmd"
if (-not (Test-Path $exe)) { throw "n8n no está instalado: ejecuta install-node.ps1" }
$p = Start-Process -FilePath $exe -ArgumentList "start" -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput logs\n8n.log -RedirectStandardError logs\n8n.err.log
$p.Id | Set-Content logs\n8n.pid
for ($i = 0; $i -lt 90; $i++) {
  try { if ((Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5678/healthz -TimeoutSec 2).StatusCode -eq 200) { Write-Host "n8n listo en http://127.0.0.1:5678 (PID $($p.Id))"; exit 0 } } catch {}
  Start-Sleep 2
}
throw "n8n no respondió en 3 minutos; revisa logs\n8n.err.log"
