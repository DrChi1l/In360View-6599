$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "../..")
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is missing." }
try { $null = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 5 } catch { throw "Start Ollama first using tools/guru-local/start-ollama.ps1 in another window." }
if (-not $env:GURU_CONTEXT) { $env:GURU_CONTEXT = "8192" }
node tools/guru-local/studio.mjs
