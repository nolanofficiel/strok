Unicode true

!ifndef VERSION
  !define VERSION "0.0.0"
!endif

Name "XPen Studio"
Caption "Installation de XPen Studio"
OutFile "XPen-Studio-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\XPen Studio"
InstallDirRegKey HKCU "Software\XPen Studio" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails nevershow
ShowUninstDetails nevershow

!include "MUI2.nsh"
!define MUI_ICON "installer\icon.ico"
!define MUI_UNICON "installer\icon.ico"
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "French"

Section "XPen Studio" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File "/oname=XPen Studio.exe" "target\release\xpen-studio.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\XPen Studio" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio" "DisplayName" "XPen Studio"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio" "Publisher" "nolanofficiel"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio" "DisplayIcon" "$INSTDIR\XPen Studio.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio" "NoRepair" 1
  CreateDirectory "$SMPROGRAMS\XPen Studio"
  CreateShortcut "$SMPROGRAMS\XPen Studio\XPen Studio.lnk" "$INSTDIR\XPen Studio.exe"
  CreateShortcut "$SMPROGRAMS\XPen Studio\Désinstaller XPen Studio.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\XPen Studio.lnk" "$INSTDIR\XPen Studio.exe"
SectionEnd

Section "Uninstall"
  Delete "$INSTDIR\XPen Studio.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$DESKTOP\XPen Studio.lnk"
  Delete "$SMPROGRAMS\XPen Studio\XPen Studio.lnk"
  Delete "$SMPROGRAMS\XPen Studio\Désinstaller XPen Studio.lnk"
  RMDir "$SMPROGRAMS\XPen Studio"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPenStudio"
  DeleteRegKey HKCU "Software\XPen Studio"
SectionEnd
