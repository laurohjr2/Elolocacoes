param([switch]$SemAbrir)
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
docker info | Out-Null
if ($LASTEXITCODE) { throw "Abra o Docker Desktop." }
$container = docker compose -p elo ps --all --quiet elo
if ($LASTEXITCODE -or -not $container) { throw "Instalacao elo nao localizada. Verifique o Docker e a pasta. Para uma nova instalacao, use Instalar.ps1." }
$backupDir = Join-Path $env:LOCALAPPDATA "EloLocacoes\Backups"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$backup = Join-Path $backupDir ("elo-" + (Get-Date -Format "yyyyMMdd-HHmmss-fff") + ".db")
docker compose -p elo build
if ($LASTEXITCODE) { throw "Falha ao preparar a nova imagem. A instalacao anterior foi mantida." }
docker compose -p elo stop elo
if ($LASTEXITCODE) { throw "Nao foi possivel parar o sistema." }
try {
    docker cp "${container}:/app/data/elo.db" "$backup"
    if ($LASTEXITCODE -or (Get-Item -LiteralPath $backup).Length -lt 512) { throw "Copia incompleta. Atualizacao interrompida." }
    Write-Host "Backup criado em $backup"
} catch {
    docker compose -p elo start elo
    throw
}
docker compose -p elo up -d --no-build
if ($LASTEXITCODE) { throw "Falha ao iniciar. Preserve o backup em $backup" }
$url = "http://127.0.0.1:3080"
foreach ($i in 1..45) {
    try {
        Invoke-WebRequest "$url/index.html" -UseBasicParsing -TimeoutSec 2 | Out-Null
        if (-not $SemAbrir) { Start-Process $url }
        exit 0
    } catch { Start-Sleep 1 }
}
docker compose -p elo logs --tail 20
throw "O aplicativo nao respondeu."
