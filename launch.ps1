# ПаркирайБГ — пуска сървъра (ако не върви) и отваря приложението в отделен прозорец.
# Двоен клик по launch.ps1 по подразбиране го отваря в Notepad: ползвай десен бутон → „Run with PowerShell“
# или launch.cmd (двоен клик работи направо).
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location -LiteralPath $PSScriptRoot
& node (Join-Path $PSScriptRoot "scripts\launch.mjs") @args
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "Нещо не стана — виж съобщението по-горе (логът е в .next\launch.log)."
  Read-Host "Натисни Enter за изход"
}
