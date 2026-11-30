param(
    [ValidateSet("android","ios","both")]
    [string]$Platform = "android"
)
$ErrorActionPreference = "Stop"
function Run([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed (exit $LASTEXITCODE)." }
}
$original = Get-Location
try {
    Set-Location $PSScriptRoot
    foreach ($name in @("bun","npx.cmd")) {
        if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
            throw "Missing $name. Install Node.js LTS and Bun, then reopen PowerShell."
        }
    }
    $root = (Resolve-Path "../..").Path
    Write-Host "In360View mobile - private test build" -ForegroundColor Cyan
    Set-Location $root
    Run "bun" @("install","--frozen-lockfile")
    Set-Location $PSScriptRoot
    & npx.cmd --yes eas-cli@latest whoami
    if ($LASTEXITCODE -ne 0) {
        Run "npx.cmd" @("--yes","eas-cli@latest","login")
    }
    $config = Get-Content app.json -Raw | ConvertFrom-Json
    if (-not $config.expo.extra.eas.projectId) {
        Write-Host "First-time setup: select your existing In360View Expo project, or create one."
        Run "npx.cmd" @("--yes","eas-cli@latest","init")
        Write-Host "Open https://expo.dev/accounts and select your project."
        Write-Host "In the project's Environment variables, add the two PUBLIC Supabase client values to Preview:"
        Write-Host "EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
        Write-Host "Do not use the service-role key or a secret API key."
        $confirm = Read-Host "Type READY once those Preview variables are configured"
        if ($confirm -ne "READY") { Write-Host "Setup stopped. Run this script again after configuring Preview."; return }
    }
    if ($Platform -eq "ios" -or $Platform -eq "both") {
        Write-Host "iPhone internal distribution requires an active Apple Developer membership and registered device(s)."
        Write-Host "Follow Expo's prompts to register devices and configure signing."
    }
    $target = if ($Platform -eq "both") { "all" } else { $Platform }
    Run "npx.cmd" @("--yes","eas-cli@latest","build","--platform",$target,"--profile","preview")
    Write-Host "Use the install link from your Expo build details. Android: install the APK. iPhone: install the signed internal build on a registered device."
} finally {
    Set-Location $original
}
