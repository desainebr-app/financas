#!/bin/sh
# Runs inside the emulator job: installs the signed app, opens it and checks the login screen.
set -x
app=io.github.desainebrapp.tino
adb install public/tino.apk 2>&1 | tee -a out/resultado.txt
# the emulator's own home screen sometimes hangs and covers the app
adb shell settings put global hide_error_dialogs 1
adb shell pm disable-user --user 0 com.google.android.apps.nexuslauncher
adb logcat -c
adb shell am start -W -n $app/.MainActivity | tee -a out/resultado.txt
ok=
for i in $(seq 1 20); do
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml out/tela.xml >/dev/null 2>&1
  grep -q 'Criar conta' out/tela.xml 2>/dev/null && ok=1 && break
  # "Close app" on someone else's error dialog
  if grep -q 'Close app' out/tela.xml 2>/dev/null; then
    adb shell input tap $(python3 -c "import re; b=re.search(r'text=\"Close app\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]', open('out/tela.xml').read()); a,c,d,e=map(int,b.groups()); print((a+d)//2,(c+e)//2)")
  fi
  sleep 3
done
adb exec-out screencap -p > out/tela.png
adb logcat -d | grep -E 'AndroidRuntime|Capacitor|chromium' | tail -80 > out/log.txt
[ -n "$ok" ] && echo 'TELA DE LOGIN: OK' | tee -a out/resultado.txt || { echo 'TELA DE LOGIN: FALHOU' | tee -a out/resultado.txt; exit 1; }

# a made-up user must get the server's "wrong password" answer: proves the app reaches the database
centro() { python3 - "$1" "$2" <<'PY'
import re, sys
nodes = [dict(re.findall(r'([\w-]+)="([^"]*)"', m)) for m in re.findall(r'<node[^>]*>', open('out/tela.xml').read())]
hits = [n for n in nodes if sys.argv[1] in n['class'] and (sys.argv[1] == 'EditText' or n['text'] == 'Entrar')]
a, b, c, d = map(int, re.findall(r'\d+', hits[int(sys.argv[2])]['bounds']))
print((a + c) // 2, (b + d) // 2)
PY
}
email=$(centro EditText 0)
adb shell input tap $email; sleep 2
adb shell input text ninguem@example.com
adb shell input keyevent KEYCODE_TAB; sleep 1
adb shell input text inventada123
adb shell input keyevent KEYCODE_ENTER
ok=
for i in $(seq 1 10); do
  sleep 2
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml out/tela2.xml >/dev/null 2>&1
  grep -q 'Email ou senha incorretos' out/tela2.xml 2>/dev/null && ok=1 && break
done
adb exec-out screencap -p > out/tela2.png
[ -n "$ok" ] && echo 'SERVIDOR RESPONDEU: OK' | tee -a out/resultado.txt || { echo 'SERVIDOR RESPONDEU: FALHOU' | tee -a out/resultado.txt; exit 1; }
