!ifndef APP_SOURCE
  !define APP_SOURCE "..\dist\win-x64\app"
!endif

!ifndef OUTPUT_EXE
  !define OUTPUT_EXE "..\dist\SalonOS-POS-Setup.exe"
!endif

!ifndef APP_VERSION
  !define APP_VERSION "0.1.0"
!endif

Name "Salon OS POS"
OutFile "${OUTPUT_EXE}"
InstallDir "$LOCALAPPDATA\Salon OS POS"
RequestExecutionLevel user
ShowInstDetails show
ShowUninstDetails show
Unicode true
SetCompressor /SOLID lzma

VIProductVersion "0.1.0.0"
VIAddVersionKey "ProductName" "Salon OS POS"
VIAddVersionKey "CompanyName" "Salon OS"
VIAddVersionKey "FileDescription" "Salon OS POS terminal"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "Salon OS"

Page directory
Page instfiles

UninstPage uninstConfirm
UninstPage instfiles

; The shell is a WebView2 host: without the Evergreen runtime it launches and
; shows nothing but a blank window. Windows 11 ships it, many Windows 10
; machines do not — so check and bootstrap rather than fail silently in store.
Function EnsureWebView2
  ClearErrors
  ReadRegStr $0 HKLM \
    "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  IfErrors 0 checkValue
  ClearErrors
  ReadRegStr $0 HKCU \
    "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  IfErrors notFound

  checkValue:
    StrCmp $0 "" notFound
    StrCmp $0 "0.0.0.0" notFound
    DetailPrint "WebView2 runtime found: $0"
    Return

  notFound:
    DetailPrint "WebView2 runtime missing - downloading Evergreen bootstrapper..."
    StrCpy $1 "$TEMP\MicrosoftEdgeWebview2Setup.exe"
    nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -Uri https://go.microsoft.com/fwlink/p/?LinkId=2124703 -OutFile ''$1'' -UseBasicParsing } catch { exit 1 }"'
    Pop $2
    StrCmp $2 "0" 0 downloadFailed
    DetailPrint "Installing WebView2 runtime..."
    ExecWait '"$1" /silent /install' $3
    Delete "$1"
    DetailPrint "WebView2 installer exit code: $3"
    Return

  downloadFailed:
    MessageBox MB_ICONEXCLAMATION|MB_OK \
      "WebView2 runtime could not be installed automatically. Please install it manually, then start Salon OS POS: https://developer.microsoft.com/microsoft-edge/webview2/"
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  Call EnsureWebView2
  ; The .xml files are IntelliSense docs shipped by the WebView2 package and are
  ; dead weight at runtime (~800 KB).
  File /r /x "*.xml" /x "*.pdb" "${APP_SOURCE}\*.*"
  CreateDirectory "$SMPROGRAMS\Salon OS"
  CreateShortcut "$SMPROGRAMS\Salon OS\Salon OS POS.lnk" "$INSTDIR\SalonOs.Pos.exe"
  CreateShortcut "$DESKTOP\Salon OS POS.lnk" "$INSTDIR\SalonOs.Pos.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "DisplayName" "Salon OS POS"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "Publisher" "Salon OS"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "DisplayIcon" "$INSTDIR\SalonOs.Pos.exe"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Salon OS POS.lnk"
  Delete "$SMPROGRAMS\Salon OS\Salon OS POS.lnk"
  RMDir "$SMPROGRAMS\Salon OS"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS"
  RMDir /r "$INSTDIR"
SectionEnd
