#!/bin/sh
# Teste no celular virtual (GitHub, branch de teste): abre o app, espera a versão nova baixar em segundo plano, sai e volta (22/11/2026).
set -x
adb install -r Eldrin-app.apk
adb shell pm grant br.com.eldrinonline.app android.permission.POST_NOTIFICATIONS || true
adb logcat -c
adb shell am start -n br.com.eldrinonline.app/.MainActivity
sleep 20
adb exec-out screencap -p > tela-1.png
PID=$(adb shell pidof br.com.eldrinonline.app | tr -d '\r')
adb forward tcp:9222 localabstract:webview_devtools_remote_$PID
python3 app-android/teste-celular.py > teste.txt 2>&1 || true
adb exec-out screencap -p > tela-2.png
sleep 20
adb exec-out screencap -p > tela-3.png
adb logcat -d > logcat-tudo.txt
grep -iE "capacitor|capgo|updater|eldrin|chromium|AndroidRuntime" logcat-tudo.txt | tail -400 > logcat.txt || true
echo "logcat — builtin: $(grep -ci 'builtin' logcat-tudo.txt) manifest: $(grep -ci 'manifest' logcat-tudo.txt)" >> teste.txt
grep -iE 'manifest|builtin|delta' logcat-tudo.txt | tail -40 >> teste.txt || true
cat teste.txt
true
