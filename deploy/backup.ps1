$ErrorActionPreference = "Stop"; Set-Location $PSScriptRoot
$ts = Get-Date -Format "yyyyMMdd-HHmmss"; $d = "backups\$ts"; New-Item -ItemType Directory -Force $d | Out-Null
$c = docker compose ps -q n8n
docker exec $c n8n export:workflow --all --separate --pretty --output=/home/node/.n8n/export-$ts/ | Out-Null
Move-Item "data\export-$ts" "$d\workflows"
docker compose stop n8n | Out-Null; tar -czf "$d\n8n-data.tgz" -C data .; docker compose start n8n | Out-Null
"$((Get-FileHash "$d\n8n-data.tgz" -Algorithm SHA256).Hash.ToLower())  n8n-data.tgz" | Set-Content "$d\n8n-data.tgz.sha256"
Write-Output $d
