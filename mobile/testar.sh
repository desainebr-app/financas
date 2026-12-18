#!/bin/sh
# Runs inside the emulator job: installs the signed app, opens it and checks the login screen.
set -x
app=io.github.desainebrapp.tino
adb install public/tino.apk 2>&1 | tee -a out/resultado.txt
adb logcat -c
adb shell am start -W -n $app/.MainActivity | tee -a out/resultado.txt
ok=
for i in $(seq 1 20); do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml out/tela.xml >/dev/null 2>&1
  grep -q 'Criar conta' out/tela.xml 2>/dev/null && ok=1 && break
  sleep 3
done
adb exec-out screencap -p > out/tela.png
adb logcat -d | grep -E 'AndroidRuntime|Capacitor|chromium' | tail -80 > out/log.txt
[ -n "$ok" ] && echo 'TELA DE LOGIN: OK' | tee -a out/resultado.txt || { echo 'TELA DE LOGIN: FALHOU' | tee -a out/resultado.txt; exit 1; }
