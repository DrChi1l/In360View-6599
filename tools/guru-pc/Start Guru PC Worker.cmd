@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -Command "$s=Read-Host 'In360View worker key' -AsSecureString; $b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { $env:IN360VIEW_GURU_PC_SECRET=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b); node '.\Guru-Pc-Worker.mjs' } finally { Remove-Item Env:IN360VIEW_GURU_PC_SECRET -ErrorAction SilentlyContinue; [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }"
pause
