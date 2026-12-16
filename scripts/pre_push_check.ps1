# Redivio ERP - Pre-Push Syntax & ES Module Integrity Check
$ErrorActionPreference = "Stop"

Write-Host "1) Checking JavaScript syntax across static/js..." -ForegroundColor Cyan
$jsFiles = Get-ChildItem -Path "redivio_project\static\js" -Recurse -Filter "*.js"
foreach ($file in $jsFiles) {
    node --check $file.FullName
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAILED JS syntax check: $($file.FullName)" -ForegroundColor Red
        exit 1
    }
}
Write-Host "All $($jsFiles.Count) JS file(s) passed syntax check." -ForegroundColor Green

Write-Host "2) Verifying ES Module runtime imports..." -ForegroundColor Cyan
$esModules = @(
    "./redivio_project/static/js/core/api.js",
    "./redivio_project/static/js/core/formatters.js",
    "./redivio_project/static/js/core/router.js",
    "./redivio_project/static/js/modules/ecommerce.js",
    "./redivio_project/static/js/modules/contracting.js",
    "./redivio_project/static/js/modules/accounting.js",
    "./redivio_project/static/js/modules/pos.js",
    "./redivio_project/static/js/modules/procurement.js",
    "./redivio_project/static/js/modules/sales.js"
)
foreach ($mod in $esModules) {
    node -e "import('$mod').then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); })"
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAILED ES module import: $mod" -ForegroundColor Red
        exit 1
    }
}
Write-Host "All $($esModules.Count) ES modules loaded cleanly." -ForegroundColor Green
