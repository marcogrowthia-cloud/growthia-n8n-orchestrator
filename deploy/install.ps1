# Instalación/recuperación automatizada en Windows (Docker Desktop + Node). Idempotente.
#   .\install.ps1                       instalación nueva
#   .\install.ps1 -Restore <ruta.tgz>   recupera un respaldo
param([string]$Restore = "")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
New-Item -ItemType Directory -Force secrets, data | Out-Null
icacls secrets /inheritance:r /grant:r "$($env:USERNAME):(OI)(CI)F" | Out-Null
if (-not (Test-Path secrets\encryption.key)) {
  $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  -join ($b | ForEach-Object { $_.ToString("x2") }) | Set-Content -NoNewline secrets\encryption.key
}
if ($Restore) {
  $expected = (Get-Content "$Restore.sha256").Split(" ")[0]
  if ((Get-FileHash $Restore -Algorithm SHA256).Hash.ToLower() -ne $expected) { throw "Suma SHA-256 no coincide" }
  if ((Get-ChildItem data).Count -gt 0) { throw "data\ no está vacía; aborto" }
  tar -xzf $Restore -C data
}
$key = Get-Content secrets\encryption.key
$lines = @("N8N_ENCRYPTION_KEY=$key") + (Get-Content .env.example | Where-Object { $_ -notmatch '^(#|N8N_ENCRYPTION_KEY)' })
$lines | Set-Content .env
docker compose up -d
$port = ((Get-Content .env | Select-String '^N8N_HOST_PORT=').ToString().Split('=')[1])
node bootstrap.mjs --url "http://localhost:$port" --secrets .\secrets --workflows ..\workflows
