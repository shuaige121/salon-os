$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$project = Join-Path $root "windows\SalonOs.Pos\SalonOs.Pos.csproj"
$publishDir = Join-Path $root "dist\win-x64\app"
$installerDir = Join-Path $root "dist"
$installer = Join-Path $installerDir "SalonOS-POS-Setup.exe"
$nsi = Join-Path $root "installer\SalonOsPos.nsi"

New-Item -ItemType Directory -Force $publishDir | Out-Null
New-Item -ItemType Directory -Force $installerDir | Out-Null

dotnet publish $project `
  -c Release `
  -r win-x64 `
  --self-contained true `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -o $publishDir

$makensis = Get-Command makensis -ErrorAction SilentlyContinue
if (-not $makensis) {
  throw "makensis was not found. Install NSIS first, for example: choco install nsis -y"
}

& $makensis.Source "/DAPP_SOURCE=$publishDir" "/DOUTPUT_EXE=$installer" $nsi
Write-Host "Installer created: $installer"
