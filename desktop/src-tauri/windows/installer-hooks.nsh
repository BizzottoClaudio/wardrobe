; The updater installs over the previous version without uninstalling it, and
; the uninstaller only knows the files of its own version: without this, files
; that a new version no longer ships stay on the disk forever.
; Runs before Tauri's own check, so the app is closed here first. Only the two
; folders the installer fills are emptied, and only where this app put them:
; the user's data lives in %APPDATA%, never here.
!macro NSIS_HOOK_PREINSTALL
  ${If} ${FileExists} "$INSTDIR\server\server.cjs"
  ${AndIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    RMDir /r "$INSTDIR\server"
    RMDir /r "$INSTDIR\web"
  ${EndIf}
!macroend
