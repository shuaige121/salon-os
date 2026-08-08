#!/usr/bin/env bash
# Build the Windows POS installer from Linux.
#
# net8.0-windows WinForms cross-compiles thanks to EnableWindowsTargeting in the
# csproj, and NSIS has a native Linux makensis — so no Windows box is needed.
#
# Requires: the official .NET SDK (the Ubuntu-packaged dotnet-sdk-8.0 omits the
# WindowsDesktop targets and fails with MSB4019) and makensis.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROJECT="$ROOT/windows/SalonOs.Pos/SalonOs.Pos.csproj"
PUBLISH_DIR="$ROOT/dist/win-x64/app"
INSTALLER="$ROOT/dist/SalonOS-POS-Setup.exe"
NSI="$ROOT/installer/SalonOsPos.nsi"
VERSION="${APP_VERSION:-0.1.0}"

DOTNET="${DOTNET:-$HOME/.dotnet/dotnet}"
command -v "$DOTNET" >/dev/null 2>&1 || DOTNET=dotnet
command -v "$DOTNET" >/dev/null 2>&1 || { echo "dotnet not found" >&2; exit 1; }
command -v makensis >/dev/null 2>&1 || { echo "makensis not found (apt install nsis)" >&2; exit 1; }

echo "==> publishing $PROJECT"
rm -rf "$ROOT/dist"
DOTNET_CLI_TELEMETRY_OPTOUT=1 "$DOTNET" publish "$PROJECT" \
  -c Release \
  -r win-x64 \
  --self-contained true \
  -p:PublishSingleFile=true \
  -p:IncludeNativeLibrariesForSelfExtract=true \
  -p:EnableCompressionInSingleFile=true \
  -p:DebugType=none \
  -p:GenerateDocumentationFile=false \
  -o "$PUBLISH_DIR"

[[ -f "$PUBLISH_DIR/SalonOs.Pos.exe" ]] || { echo "publish produced no exe" >&2; exit 1; }

echo "==> packaging installer"
makensis -NOCD \
  "-DAPP_SOURCE=$PUBLISH_DIR" \
  "-DOUTPUT_EXE=$INSTALLER" \
  "-DAPP_VERSION=$VERSION" \
  "$NSI"

[[ -f "$INSTALLER" ]] || { echo "makensis produced no installer" >&2; exit 1; }

sha256sum "$INSTALLER" | awk '{print $1}' > "$INSTALLER.sha256"
echo "==> installer: $INSTALLER ($(du -h "$INSTALLER" | cut -f1))"
echo "==> sha256:    $(cat "$INSTALLER.sha256")"
