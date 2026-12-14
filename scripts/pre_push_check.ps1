# Redivio ERP - Pre-Push Syntax & Safety Check
$ErrorActionPreference = "Stop"

Write-Host "Checking JavaScript syntax across static/js..." -ForegroundColor Cyan
$jsFiles = Get-ChildItem -Path "redivio_project\static\js" -Recurse -Filter "*.js"
foreach ($file in $jsFiles) {
    node --check $file.FullName
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAILED JS syntax check: $($file.FullName)" -ForegroundColor Red
        exit 1
    }
}
Write-Host "All $($jsFiles.Count) JS file(s) passed syntax check." -ForegroundColor Green
