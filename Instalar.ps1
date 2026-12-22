param([switch]$SemAbrir)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
docker info | Out-Null
if ($LASTEXITCODE) { throw "Inicie o Docker Desktop com containers Linux." }
docker compose -p elo up -d --build
if ($LASTEXITCODE) { throw "Falha ao instalar. Confira a rede e a porta 3080." }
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
