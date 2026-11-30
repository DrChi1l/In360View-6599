$ErrorActionPreference = "Stop"
$exe = Join-Path $env:LOCALAPPDATA "Programs/Ollama/ollama.exe"
if (-not (Test-Path $exe)) {
    $cmd = Get-Command ollama -ErrorAction SilentlyContinue
    if (-not $cmd) { throw "Ollama executable not found. Install Ollama or locate its executable." }
    $exe = $cmd.Source
}
$env:OLLAMA_HOST = "127.0.0.1:11434"
$env:OLLAMA_NO_CLOUD = "1"
$env:OLLAMA_FLASH_ATTENTION = "1"
$env:OLLAMA_KV_CACHE_TYPE = "q8_0"
$env:OLLAMA_NUM_PARALLEL = "1"
$env:OLLAMA_KEEP_ALIVE = "30m"
& $exe serve
