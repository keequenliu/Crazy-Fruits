#!/usr/bin/env bash
# 在已启动的模拟器上运行仪器测试，并把截图和日志取出来（在 android/ 目录下执行）。
set -u
out=emulator-output
mkdir -p "$out"
adb logcat -c
# 测试框架默认结束后卸载应用，截图会一起丢失；这里自己安装和运行。
./gradlew assembleDebug assembleDebugAndroidTest -PemulatorAbi --stacktrace || exit 1
adb install -r app/build/outputs/apk/debug/app-debug.apk || exit 1
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk || exit 1

runs=0
instrument() {
  runs=$((runs + 1))
  adb shell am instrument -w "$@" com.crazyfruits.tv.test/androidx.test.runner.AndroidJUnitRunner | tee -a "$out/result.txt"
}
# 和真实使用一样，每次打开游戏都是新进程（退出游戏时进程会结束）。
flow=com.crazyfruits.tv.AppFlowTest
for test in $(grep -A1 '@Test' app/src/androidTest/java/com/crazyfruits/tv/AppFlowTest.kt | grep -oE 'fun [A-Za-z]+' | cut -d' ' -f2); do
  instrument -e class "$flow#$test"
done
instrument -e notClass "$flow"

# 像玩家一样打开、按返回键退出、再打开，两次首页都要真的显示出来。
adb shell pm grant com.crazyfruits.tv android.permission.CAMERA
reopened=yes
for n in 1 2; do
  adb shell am start -W -n com.crazyfruits.tv/.MainActivity
  sleep 20
  adb exec-out screencap -p > "$out/open$n.png"
  size=$(stat -c %s "$out/open$n.png")
  echo "第 $n 次打开：截图 $size 字节，进程 $(adb shell pidof com.crazyfruits.tv)"
  # 纯色画面压缩后只有几十 KB，首页有几百 KB。
  [ "$size" -gt 150000 ] || reopened=no
  adb shell input keyevent BACK
  sleep 4
  if [ -n "$(adb shell pidof com.crazyfruits.tv)" ]; then echo '退出后进程还在'; reopened=no; fi
done

adb pull /sdcard/Android/data/com.crazyfruits.tv/files/screenshots "$out/" || true
# 截图同时以 base64 写进日志，下载不了构建产物时也能查看。
for f in "$out"/screenshots/*.jpg; do echo "SCREENSHOT $(basename "$f") $(base64 -w 0 "$f")"; done
adb logcat -d > "$out/logcat.txt"
grep -E "PoseTiming|PoseRunner|GameRender" "$out/logcat.txt" || true
# 网页进程崩溃后应用会自己恢复，测试可能照样通过，所以每次都列出来。
grep -iE "Renderer process|Out of memory|oom-kill|lowmemorykiller|killed process" "$out/logcat.txt" | cut -c 1-300 | head -20
adb shell cat /proc/meminfo | head -3
if [ "$(grep -c '^OK (' "$out/result.txt")" -eq "$runs" ] && [ "$reopened" = yes ]; then exit 0; fi
# 同样的报错只留第一次出现的，最早的往往才是原因。
app=$(grep -oE 'Start proc [0-9]+:com.crazyfruits.tv/' "$out/logcat.txt" | grep -oE '[0-9]+' | sort -u | paste -sd '|')
grep -E "chromium|AndroidRuntime| (${app:-none}) .* [EWF] " "$out/logcat.txt" | grep -v 'E TestRunner: .at ' |
  awk '{ key = $0; sub(/^.{33}/, "", key); if (!(key in seen)) { seen[key] = 1; print } }' | cut -c 1-400 | head -150
exit 1
