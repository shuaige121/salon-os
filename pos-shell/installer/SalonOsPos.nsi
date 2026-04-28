!ifndef APP_SOURCE
  !define APP_SOURCE "..\dist\win-x64\app"
!endif

!ifndef OUTPUT_EXE
  !define OUTPUT_EXE "..\dist\SalonOS-POS-Setup.exe"
!endif

Name "Salon OS POS"
OutFile "${OUTPUT_EXE}"
InstallDir "$LOCALAPPDATA\Salon OS POS"
RequestExecutionLevel user
ShowInstDetails show
ShowUninstDetails show

Page directory
Page instfiles

UninstPage uninstConfirm
UninstPage instfiles

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "${APP_SOURCE}\*.*"
  CreateDirectory "$SMPROGRAMS\Salon OS"
  CreateShortcut "$SMPROGRAMS\Salon OS\Salon OS POS.lnk" "$INSTDIR\SalonOs.Pos.exe"
  CreateShortcut "$DESKTOP\Salon OS POS.lnk" "$INSTDIR\SalonOs.Pos.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "DisplayName" "Salon OS POS"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "DisplayVersion" "0.1.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS" "Publisher" "Salon OS"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Salon OS POS.lnk"
  Delete "$SMPROGRAMS\Salon OS\Salon OS POS.lnk"
  RMDir "$SMPROGRAMS\Salon OS"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SalonOSPOS"
  RMDir /r "$INSTDIR"
SectionEnd
