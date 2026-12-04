# Detiene n8n (modo Node)
Set-Location $PSScriptRoot
if (Test-Path logs\n8n.pid) { $id = Get-Content logs\n8n.pid; taskkill /PID $id /T /F | Out-Null; Remove-Item logs\n8n.pid; Write-Host "n8n detenido" } else { Write-Host "No hay PID registrado" }
