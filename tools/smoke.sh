#!/usr/bin/env bash
# Installs the release build, opens it and fails if it crashes.
set -eu
P=com.sunantongsan.networkcokcro; mkdir -p /tmp/smoke
adb install -r /tmp/universal.apk
adb logcat -c
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1
sleep 8;  adb exec-out screencap -p > /tmp/smoke/1.png
sleep 40; adb exec-out screencap -p > /tmp/smoke/2.png
adb logcat -d > /tmp/smoke/log.txt
adb shell pidof $P
! grep -E "FATAL EXCEPTION" /tmp/smoke/log.txt
grep -iE "chromium.*console|Ads *:" /tmp/smoke/log.txt | tail -20 || true
