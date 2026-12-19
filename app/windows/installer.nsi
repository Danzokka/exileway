Unicode true
!include LogicLib.nsh
!include FileFunc.nsh
!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\poe2-lab"

Name "poe2-lab"
OutFile "${OUTFILE}"
Icon "${ICON}"
UninstallIcon "${ICON}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\poe2-lab"
InstallDirRegKey HKCU "${UNINSTALL}" "InstallLocation"
SetCompressor /SOLID lzma
Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

; O motor sai sozinho quando o app fecha, mas leva um instante para soltar os arquivos.
!macro CloseApp
  nsExec::Exec 'taskkill /IM poe2-lab.exe /F'
  Pop $0
  nsExec::Exec 'taskkill /IM poe2lab.exe /F'
  Pop $0
  ${For} $1 1 50
    ClearErrors
    Delete "$INSTDIR\vendor\luajit\src\luajit.exe"
    ${IfNot} ${Errors}
      ${Break}
    ${EndIf}
    Sleep 100
  ${Next}
!macroend

Section
  !insertmacro CloseApp
  RMDir /r "$INSTDIR\vendor"
  RMDir /r "$INSTDIR\engine"
  SetOutPath "$INSTDIR"
  File "${STAGE}\poe2-lab.exe"
  File "${STAGE}\poe2lab.exe"
  File "${STAGE}\LICENSE"
  File "${STAGE}\THIRD_PARTY.md"
  File /r "${STAGE}\vendor"
  File /r "${STAGE}\engine"
  ; o personagem, as escolhas e a arte baixada são de quem usa: a atualização só soma
  File /r "${STAGE}\design"
  CreateShortcut "$SMPROGRAMS\poe2-lab.lnk" "$INSTDIR\poe2-lab.exe"
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "poe2-lab"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\poe2-lab.exe"
  WriteRegStr HKCU "${UNINSTALL}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL}" "NoRepair" 1
SectionEnd

; O atualizador do Tauri passa /R para o app reabrir no fim.
Function .onInstSuccess
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/R" $1
  ${IfNot} ${Errors}
    Exec '"$INSTDIR\poe2-lab.exe"'
  ${EndIf}
FunctionEnd

Section Uninstall
  !insertmacro CloseApp
  RMDir /r "$INSTDIR\vendor"
  RMDir /r "$INSTDIR\engine"
  RMDir /r "$INSTDIR\design"
  RMDir /r "$INSTDIR\cache"
  Delete "$INSTDIR\poe2-lab.exe"
  Delete "$INSTDIR\poe2lab.exe"
  Delete "$INSTDIR\uninstall.exe"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\THIRD_PARTY.md"
  Delete "$INSTDIR\settings.json"
  Delete "$SMPROGRAMS\poe2-lab.lnk"
  DeleteRegKey HKCU "${UNINSTALL}"
  ; builds\ fica: é o histórico do personagem
  RMDir "$INSTDIR"
SectionEnd
