# Registers a Windows Scheduled Task that pulls new CaseCheck cases from the live site
# into Documents\CaseCheck-Charts every 3 minutes (auto-download on new case).
# Pure ASCII (Windows PowerShell 5.1). Re-run to update.

$ErrorActionPreference = 'Stop'
$TaskName = 'CaseCheck Chart Sync'
# Uses this script's own folder, so it works from wherever you cloned the repo.
$Node = (Get-Command node).Source
$WorkDir = $PSScriptRoot
$Script = Join-Path $WorkDir 'sync-charts.cjs'

$action = New-ScheduledTaskAction -Execute $Node -Argument 'sync-charts.cjs' -WorkingDirectory $WorkDir

$atStart = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
  -RepetitionInterval (New-TimeSpan -Minutes 3) -RepetitionDuration (New-TimeSpan -Days 3650)
$atLogon = New-ScheduledTaskTrigger -AtLogOn

$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)

$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($atStart, $atLogon) `
  -Settings $settings -Principal $principal `
  -Description 'Pull new paid CaseCheck cases from casecheck-site.onrender.com into Documents\CaseCheck-Charts (InstantHPI chart layout) every 3 minutes.' | Out-Null

Write-Output ("Registered '" + $TaskName + "' (every 3 min + at logon). node=" + $Node)
