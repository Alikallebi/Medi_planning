# Script de redémarrage du backend CLINISYS
# Usage: .\restart-backend.ps1

Write-Host "Arrêt des processus Backend existants..." -ForegroundColor Yellow
Get-Process -Name "Backend" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
Write-Host "Démarrage du backend..." -ForegroundColor Green
Set-Location "$PSScriptRoot\Backend"
dotnet run
