#!/usr/bin/env bash
set -euo pipefail
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]] || exit 1
original=$(adb shell settings get system font_scale | tr -d '\r')
restore() {
  if [[ "$original" == null ]]; then
    adb shell settings delete system font_scale
  else
    adb shell settings put system font_scale "$original"
  fi
}
trap restore EXIT
for scale in 1.0 1.5 2.0; do
  adb shell am force-stop ru.danilah.sudokudoku.debug
  adb shell settings put system font_scale "$scale"
  # Allow the new Android configuration to propagate before creating the activity.
  sleep 1
  adb shell am instrument -w -e scale "$scale" -e class ru.danilah.sudokudoku.OfflineGameTest#systemFontActions \
    ru.danilah.sudokudoku.debug.test/androidx.test.runner.AndroidJUnitRunner | tee "artifacts/font-$scale.log"
  grep -Fq 'OK (1 test)' "artifacts/font-$scale.log"
done
