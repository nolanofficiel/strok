; Crochets de l'installateur NSIS de Strok.
;
; L'application s'appelait « XPen Studio » avant la version 1.2.0. Deux
; installations séparées posaient problème : l'ancienne application se
; mettait à jour en installant Strok, puis se relançait elle-même.
; Après l'installation de Strok, on retire donc l'ancienne version.

!macro NSIS_HOOK_POSTINSTALL
  ; Ancienne installation par utilisateur : %LOCALAPPDATA%\XPen Studio
  IfFileExists "$LOCALAPPDATA\XPen Studio\uninstall.exe" 0 xpen_clean_shortcuts
    DetailPrint "Suppression de l'ancienne version XPen Studio..."
    nsExec::ExecToLog '"$LOCALAPPDATA\XPen Studio\uninstall.exe" /S _?=$LOCALAPPDATA\XPen Studio'
    Pop $0
    ; Les fichiers restants (dossier non vide) sont retirés sans toucher
    ; aux éventuels dessins de l'utilisateur, qui sont dans Images.
    RMDir /r "$LOCALAPPDATA\XPen Studio"

  xpen_clean_shortcuts:
    Delete "$APPDATA\Microsoft\Windows\Start Menu\Programs\XPen Studio.lnk"
    RMDir /r "$APPDATA\Microsoft\Windows\Start Menu\Programs\XPen Studio"
    Delete "$DESKTOP\XPen Studio.lnk"

    ; Entrées d'installation de l'ancienne application.
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\XPen Studio"
!macroend
