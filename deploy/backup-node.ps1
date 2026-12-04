# Respaldo en modo Node: exportación lógica de workflows + copia fría de data\.n8n con SHA-256.
# El tgz es compatible con install.ps1 -Restore (Docker) e install-node.ps1 -Restore.
$ErrorActionPreference = "Stop"; Set-Location $PSScriptRoot
. .\n8n-env.ps1
$ts = Get-Date -Format "yyyyMMdd-HHmmss"; $d = "backups\$ts"; New-Item -ItemType Directory -Force "$d\workflows" | Out-Null
& runtime\node_modules\.bin\n8n.cmd export:workflow --all --separate --pretty --output="$d\workflows" | Out-Null
.\stop-n8n.ps1
tar -czf "$d\n8n-data.tgz" -C data\.n8n .
.\start-n8n.ps1 | Out-Null
"$((Get-FileHash "$d\n8n-data.tgz" -Algorithm SHA256).Hash.ToLower())  n8n-data.tgz" | Set-Content "$d\n8n-data.tgz.sha256"
Write-Output $d
