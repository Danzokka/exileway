Unicode true
; o primeiro idioma vale para quem não tem o Windows em nenhum deles
LoadLanguageFile "${NSISDIR}\Contrib\Language files\English.nlf"
LoadLanguageFile "${NSISDIR}\Contrib\Language files\PortugueseBR.nlf"
!include LogicLib.nsh
!include FileFunc.nsh
!ifndef NAME
  !define NAME "ExileWay"
!endif
; Name until 0.2.1; the old install hands its data over to the new one.
!ifndef OLD
  !define OLD "poe2-lab"
!endif
!ifndef OLD_CLI
  !define OLD_CLI "poe2lab"
!endif
!define KEYS "Software\Microsoft\Windows\CurrentVersion\Uninstall"
!define UNINSTALL "${KEYS}\${NAME}"

LangString CopyFailed ${LANG_ENGLISH} "Could not copy your ${OLD} data. ${OLD} is still installed, and nothing was deleted."
LangString CopyFailed ${LANG_PORTUGUESEBR} "Não consegui copiar os seus dados do ${OLD}. Ele continua instalado, e nada foi apagado."
LangString FolderFailed ${LANG_ENGLISH} "Could not prepare your data folder. Close ${NAME} and try again. Nothing was deleted."
LangString FolderFailed ${LANG_PORTUGUESEBR} "Não consegui preparar a pasta dos seus dados. Feche o ${NAME} e tente de novo. Nada foi apagado."

Name "${NAME}"
OutFile "${OUTFILE}"
Icon "${ICON}"
UninstallIcon "${ICON}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\${NAME}"
InstallDirRegKey HKCU "${UNINSTALL}" "InstallLocation"
SetCompressor /SOLID lzma
Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Var OldDir

; The engine exits when the app closes, but takes a moment to release its files.
!macro CloseApp DIR APP CLI
  nsExec::Exec '"$SYSDIR\taskkill.exe" /IM "${APP}" /F'
  Pop $0
  nsExec::Exec '"$SYSDIR\taskkill.exe" /IM "${CLI}" /F'
  Pop $0
  ${For} $1 1 50
    ${IfNot} ${FileExists} "${DIR}\vendor\luajit\src\luajit.exe"
      ${Break}
    ${EndIf}
    ClearErrors
    FileOpen $2 "${DIR}\vendor\luajit\src\luajit.exe" a
    ${IfNot} ${Errors}
      FileClose $2
      ${Break}
    ${EndIf}
    Sleep 100
  ${Next}
!macroend

!macro CopyOld PATH
  ${If} ${FileExists} "$OldDir\${PATH}"
    CopyFiles /SILENT "$OldDir\${PATH}" "$INSTDIR"
  ${EndIf}
!macroend

Function MoveFromOld
  ReadRegStr $OldDir HKCU "${KEYS}\${OLD}" "InstallLocation"
  ${If} $OldDir == ""
  ${OrIfNot} ${FileExists} "$OldDir\${OLD}.exe"
    Return
  ${EndIf}
  ; whoever already uses the new version keeps its data
  ${If} $OldDir != $INSTDIR
    ${If} ${FileExists} "$INSTDIR\ui\data.json"
    ${OrIf} ${FileExists} "$INSTDIR\design\data.json"
      ; nada foi copiado, então RemoveOld também não apaga
      StrCpy $OldDir ""
      Return
    ${EndIf}
  ${EndIf}
  !insertmacro CloseApp $OldDir "${OLD}.exe" "${OLD_CLI}.exe"
  ${If} $OldDir != $INSTDIR
    ClearErrors
    !insertmacro CopyOld "builds"
    !insertmacro CopyOld "design"
    !insertmacro CopyOld "cache"
    !insertmacro CopyOld "settings.json"
    ${If} ${Errors}
      MessageBox MB_OK|MB_ICONSTOP $(CopyFailed) /SD IDOK
      SetErrorLevel 2
      Abort
    ${EndIf}
  ${EndIf}
FunctionEnd

; Until 0.2.1 the collected data and the art were in design\.
Function RenameUi
  ${IfNot} ${FileExists} "$INSTDIR\design\*.*"
  ${OrIf} ${FileExists} "$INSTDIR\ui\*.*"
    Return
  ${EndIf}
  ClearErrors
  Rename "$INSTDIR\design" "$INSTDIR\ui"
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP $(FolderFailed) /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
FunctionEnd

Function RemoveOld
  ${If} $OldDir == ""
  ${OrIfNot} ${FileExists} "$OldDir\${OLD}.exe"
    Return
  ${EndIf}
  ${If} $OldDir != $INSTDIR
  ${AndIfNot} ${FileExists} "$INSTDIR\ui\tree.json"
    Return
  ${EndIf}
  Delete "$OldDir\${OLD}.exe"
  Delete "$OldDir\${OLD_CLI}.exe"
  ${If} $OldDir != $INSTDIR
    RMDir /r "$OldDir\vendor"
    RMDir /r "$OldDir\engine"
    RMDir /r "$OldDir\design"
    RMDir /r "$OldDir\cache"
    RMDir /r "$OldDir\builds"
    Delete "$OldDir\uninstall.exe"
    Delete "$OldDir\LICENSE"
    Delete "$OldDir\THIRD_PARTY.md"
    Delete "$OldDir\settings.json"
    RMDir "$OldDir"
  ${EndIf}
  Delete "$SMPROGRAMS\${OLD}.lnk"
  DeleteRegKey HKCU "${KEYS}\${OLD}"
FunctionEnd

Section
  ; as pastas vendor, engine, ui e cache são apagadas, então a pasta precisa ser só do app
  ${GetFileName} $INSTDIR $0
  ${If} $0 != "${NAME}"
  ${AndIfNot} ${FileExists} "$INSTDIR\${NAME}.exe"
    StrCpy $INSTDIR "$INSTDIR\${NAME}"
  ${EndIf}
  !insertmacro CloseApp $INSTDIR "${NAME}.exe" "exway.exe"
  SetOutPath "$INSTDIR"
  Call MoveFromOld
  Call RenameUi
  RMDir /r "$INSTDIR\vendor"
  RMDir /r "$INSTDIR\engine"
  ClearErrors
  File "/oname=${NAME}.exe" "${STAGE}\ExileWay.exe"
  File "${STAGE}\exway.exe"
  File "${STAGE}\LICENSE"
  File "${STAGE}\THIRD_PARTY.md"
  File /r "${STAGE}\vendor"
  File /r "${STAGE}\engine"
  ; the character, the choices and the downloaded art belong to the player: an update only adds files
  File /r "${STAGE}\ui"
  CreateShortcut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${NAME}.exe"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\${NAME}.exe"
  WriteRegStr HKCU "${UNINSTALL}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL}" "NoRepair" 1
  ${IfNot} ${Errors}
    Call RemoveOld
  ${EndIf}
SectionEnd

; The Tauri updater passes /R so the app opens again at the end.
Function .onInstSuccess
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/R" $1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\${NAME}.exe"'
  ${EndIf}
FunctionEnd

Section Uninstall
  !insertmacro CloseApp $INSTDIR "${NAME}.exe" "exway.exe"
  RMDir /r "$INSTDIR\vendor"
  RMDir /r "$INSTDIR\engine"
  RMDir /r "$INSTDIR\ui"
  RMDir /r "$INSTDIR\cache"
  Delete "$INSTDIR\${NAME}.exe"
  Delete "$INSTDIR\exway.exe"
  Delete "$INSTDIR\uninstall.exe"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\THIRD_PARTY.md"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  DeleteRegKey HKCU "${UNINSTALL}"
  ; escrito pelo app quando a pessoa pede para abrir com o Windows
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
  ; nome do app nas notificações do Windows
  DeleteRegKey HKCU "Software\Classes\AppUserModelId\dev.exileway.app"
  ; ficam os dados da pessoa e o settings.json, que diz o que o assistente não pode ler
  RMDir "$INSTDIR"
SectionEnd
