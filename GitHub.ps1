param([string]$PastaPDF = (Join-Path $HOME "Downloads"))
$ErrorActionPreference="Stop"
Set-Location -LiteralPath $PSScriptRoot
docker info | Out-Null
if ($LASTEXITCODE) { throw "Inicie o Docker Desktop." }
$existing = docker compose -p elo ps --all --quiet elo
if ($LASTEXITCODE) { throw "Verifique o Docker Compose." }
$script = if ($existing) { "Atualizar.ps1" } else { "Instalar.ps1" }
powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot $script) -SemAbrir
if ($LASTEXITCODE) { throw "A instalacao falhou." }
$names = @("extrato_*_2026-11.pdf","financeiro_2026-01-01_2026-12-22.pdf","frota_2026-12-01_2026-12-22.pdf","locacoes_2026-01-01_2026-12-22.pdf","repasse_resumo_geral_2026-12.pdf")
$files = @($names | ForEach-Object { Get-ChildItem -LiteralPath $PastaPDF -Filter $_ -File -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName } })
if ($files.Count -eq 5) {
    $folder = "/tmp/elo-" + [guid]::NewGuid().ToString("N")
    docker compose -p elo exec -T elo mkdir $folder
    if ($LASTEXITCODE) { throw "Falha ao criar a pasta temporaria." }
    try {
        foreach ($file in $files) {
            docker compose -p elo cp "$file" "elo:$folder/"
            if ($LASTEXITCODE) { throw "Falha ao copiar PDF." }
        }
        docker compose -p elo exec -T elo node import.mjs $folder
        if ($LASTEXITCODE) { throw "Importacao interrompida. Confira os cinco PDFs." }
    } finally {
        docker compose -p elo exec -T elo rm -rf $folder
    }
} else {
    Write-Host "Sistema instalado sem importar. Encontrei $($files.Count) de 5 PDFs em $PastaPDF."
}
Start-Process "http://127.0.0.1:3080"
