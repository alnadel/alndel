<#
TCL Google TV debloat over Wireless debugging. Needs only Google's adb (Android SDK Platform-Tools).
Windows PowerShell 5.1 or PowerShell 7. Run it with:  powershell -ExecutionPolicy Bypass -File .\debloat.ps1 ...

  .\debloat.ps1 pair    <tv-ip>:<pairing-port> <6-digit-code>   once, from "Pair device with pairing code"
  .\debloat.ps1 apply   <tv-ip>:<port> [list-file]              port from the main Wireless debugging screen
  .\debloat.ps1 restore <tv-ip>:<port> [backup-folder]          undo every run, or just the one given

apply saves a backup first, disables only packages that are installed and enabled, and writes what it
changed to backups\<time>\changed.txt. restore enables exactly those again. Nothing is uninstalled.
#>
param(
  [Parameter(Position = 0)][string]$Command,
  [Parameter(Position = 1)][string]$Target,
  [Parameter(Position = 2)][string]$Extra
)

$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Backups = Join-Path $Here 'backups'

# Packages the script refuses to disable, whatever the list says: inputs, remote, quick settings,
# Wi-Fi-related TCL services, the Google TV home and setup, Play services and Store, and MediaTek.
$NeverRe = '^(android|com\.tcl\.(tv|tvinput|suspension|dashboard|autopair|systemserver|providers\.config|initsetup|factory\.view|globalkeyoverlay|systemui\.plugin|inputmethod\.international)|com\.mediatek\..+|com\.google\.android\.(apps\.tv\.launcherx|tungsten\.setupwraith|gms|gsf|tvlauncher|leanbacklauncher|tv\.remote\.service)|com\.android\.(vending|tv\.settings|settings|systemui|location\.fused|providers\..+))$'
$PkgRe = '^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$'

function Die([string]$Message) {
  Write-Host "Error: $Message" -ForegroundColor Red
  exit 1
}

function Show-Usage {
  Write-Host @'
  .\debloat.ps1 pair    <tv-ip>:<pairing-port> <6-digit-code>
  .\debloat.ps1 apply   <tv-ip>:<port> [list-file]
  .\debloat.ps1 restore <tv-ip>:<port> [backup-folder]
'@
  exit 2
}

if (-not (Get-Command adb -ErrorAction SilentlyContinue)) {
  Die 'adb not found. Install Android SDK Platform-Tools (https://developer.android.com/tools/releases/platform-tools) and add its folder to PATH, or run this from inside that folder.'
}

# One shell command on the TV; returns its output lines without carriage returns.
function Tv {
  & adb -s $script:Target shell @args 2>&1 | ForEach-Object { "$_".TrimEnd("`r") }
}

function Get-State {
  foreach ($line in (& adb devices)) {
    $parts = "$line".Trim() -split '\s+'
    if ($parts.Count -ge 2 -and $parts[0] -eq $script:Target) { return $parts[1] }
  }
  return ''
}

function Connect-Tv {
  if ($script:Target -notmatch ':') { Die 'give the TV as <ip>:<port>, the port shown on the Wireless debugging screen' }
  if ((Get-State) -ne 'device') {
    & adb connect $script:Target *> $null
    Start-Sleep -Seconds 1
  }
  $state = Get-State
  if ($state -eq 'unauthorized') { Die 'the TV has not allowed this computer yet. Pair first, or accept the prompt on the TV.' }
  if ($state -ne 'device') {
    Die "cannot reach $($script:Target). Check the IP and port on the TV's Wireless debugging screen (the port changes each time it is switched on), and that this computer is on the same Wi-Fi."
  }
}

# Package names only: drop comments and blanks, reject anything that is not a package name.
function Read-List([string]$Path) {
  $pkgs = @()
  foreach ($line in (Get-Content -LiteralPath $Path)) {
    $pkg = (($line -split '#', 2)[0]) -replace '\s', ''
    if ($pkg -eq '') { continue }
    if ($pkg -notmatch $PkgRe) { Die "not a package name in ${Path}: $line" }
    $pkgs += $pkg
  }
  if ($pkgs.Count -eq 0) { Die "no packages in $Path" }
  return $pkgs
}

# Main user only. Without --user, Android also lists what is disabled inside a Google TV kids profile,
# and those packages would be skipped as already off while still running for everyone else.
function Get-Packages {
  @(Tv pm list packages --user 0 @args | Where-Object { $_ -like 'package:*' } | ForEach-Object { $_.Substring(8) } | Sort-Object)
}

function Invoke-Apply {
  if (-not $Target) { Show-Usage }
  $list = $Extra
  if (-not $list) { $list = Join-Path $Here 'debloat.txt' }
  if (-not (Test-Path -LiteralPath $list -PathType Leaf)) { Die "list not found: $list" }
  $pkgs = @(Read-List $list)
  Connect-Tv

  $brand = @(Tv getprop ro.product.brand)[0]
  $model = @(Tv getprop ro.product.model)[0]
  $android = @(Tv getprop ro.build.version.release)[0]
  Write-Host "TV: $brand $model, Android $android"
  if ($brand -notmatch 'tcl' -and $env:FORCE -ne '1') {
    Die "this list is for TCL TVs and this one reports brand `"$brand`". Set `$env:FORCE='1' to go ahead anyway."
  }

  $dir = Join-Path $Backups (Get-Date -Format 'yyyyMMdd-HHmmss')
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $installed = Get-Packages
  $disabledBefore = Get-Packages '-d'
  [System.IO.File]::WriteAllLines((Join-Path $dir 'getprop.txt'), [string[]]@(Tv getprop))
  [System.IO.File]::WriteAllLines((Join-Path $dir 'installed.txt'), [string[]]$installed)
  [System.IO.File]::WriteAllLines((Join-Path $dir 'disabled-before.txt'), [string[]]$disabledBefore)
  $changedFile = Join-Path $dir 'changed.txt'
  [System.IO.File]::WriteAllText($changedFile, '')
  Write-Host "Backup: $dir"
  Write-Host ''

  $changed = 0; $skipped = 0; $failed = 0
  foreach ($pkg in $pkgs) {
    if ($pkg -match $NeverRe) {
      Write-Host "  keep     $pkg (protected, never disabled)"; $skipped++; continue
    }
    if ($installed -cnotcontains $pkg) { continue }  # not on this TV
    if ($disabledBefore -ccontains $pkg) {
      Write-Host "  already  $pkg"; $skipped++; continue
    }
    $out = (Tv pm disable-user --user 0 $pkg) -join ' '
    if ($out -match 'new state: disabled-user') {
      Write-Host "  disabled $pkg"; [System.IO.File]::AppendAllText($changedFile, "$pkg`n"); $changed++
    } else {
      Write-Host "  FAILED   ${pkg}: $out" -ForegroundColor Yellow; $failed++
    }
  }

  Write-Host ''
  Write-Host "Done: $changed disabled, $skipped skipped, $failed failed."
  Write-Host "Restart the TV to clear what the disabled apps already put on screen:  adb -s $Target reboot"
  Write-Host "Undo:  .\debloat.ps1 restore $Target   (only this run: add `"$dir`")"
}

function Invoke-Restore {
  if (-not $Target) { Show-Usage }
  if ($Extra) {
    $one = Join-Path $Extra 'changed.txt'
    if (-not (Test-Path -LiteralPath $one -PathType Leaf)) { Die "no changed.txt in $Extra" }
    $files = @($one)
  } else {
    $files = @(Get-ChildItem -Path $Backups -Filter 'changed.txt' -Recurse -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
    if ($files.Count -eq 0) { Die "no backups found in $Backups" }
  }
  Connect-Tv
  Write-Host "Re-enabling what these runs disabled: $($files -join ', ')"
  $pkgs = @($files | ForEach-Object { Get-Content -LiteralPath $_ } | Where-Object { $_ -match $PkgRe } | Sort-Object -Unique)
  $n = 0
  foreach ($pkg in $pkgs) {
    $out = (Tv pm enable --user 0 $pkg) -join ' '
    if ($out -match 'new state: enabled') {
      Write-Host "  enabled  $pkg"; $n++
    } else {
      Write-Host "  FAILED   ${pkg}: $out" -ForegroundColor Yellow
    }
  }
  Write-Host "Done: $n re-enabled. Restart the TV:  adb -s $Target reboot"
}

switch ($Command) {
  'pair' {
    if (-not $Target -or -not $Extra) { Show-Usage }
    & adb pair $Target $Extra
    Write-Host ''
    Write-Host 'Paired. Now look at the main Wireless debugging screen on the TV for "IP address & Port"'
    Write-Host "(a different port from the pairing one) and run:  .\debloat.ps1 apply <that ip:port>"
  }
  'apply' { Invoke-Apply }
  'restore' { Invoke-Restore }
  default { Show-Usage }
}
