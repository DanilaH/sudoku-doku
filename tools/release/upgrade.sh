#!/usr/bin/env bash
# Run only on a fresh offline emulator. Never clear data from an installed game.
set -euo pipefail
if [[ $# != 5 ]]; then
  echo "Usage: $0 PREVIOUS.apk SHA256 CANDIDATE.apk SHA256 INSTRUMENTATION.apk" >&2
  exit 2
fi
here=$(cd "$(dirname "$0")" && pwd)
out=${EVIDENCE_DIR:-artifacts/upgrade}
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export PATH="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}/build-tools/36.0.0:$PATH"
cp "$1" "$tmp/previous.apk"
cp "$3" "$tmp/candidate.apk"
cp "$5" "$tmp/tests.apk"
python3 "$here/check_apk.py" "$tmp/candidate.apk" --sha256 "$4" --previous "$tmp/previous.apk" \
  --previous-sha256 "$2" | tee "$out/verified.json"
app=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["candidate"]["package"])' "$out/verified.json")
test_id=$(aapt2 dump badging "$tmp/tests.apk" | sed -n "s/^package: name='\([^']*\)'.*/\1/p")
test_cert=$(apksigner verify --print-certs "$tmp/tests.apk" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p')
[[ "$test_id" == "$app.test" && "$test_cert" == bd1f7fc8bb2bdad5d222e9380c81f4f7e7aa2d15c01c108782f17db3d4d1afc0 ]] || {
  echo "Use the matching development-signed instrumentation APK" >&2; exit 1
}
if [[ "$app" == ru.danilah.sudokudoku ]]; then
  # Verify original production signer separately. Never sign with an owner's private key here.
  python3 "$here/check_apk.py" "$tmp/candidate.apk" --production --certificate "${PRODUCTION_CERT_SHA256:?Pass public certificate fingerprint}" > "$out/signer.json"
  base64 -d "$here/../../android/signing/preview-keystore.base64" > "$tmp/preview.jks"
  for role in previous candidate; do
    apksigner sign --ks "$tmp/preview.jks" --ks-pass pass:android --key-pass pass:android "$tmp/$role.apk"
    apksigner verify "$tmp/$role.apk"
  done
fi
(cd "$tmp" && sha256sum previous.apk candidate.apk tests.apk) > "$out/test-copies.sha256"
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]] || { echo 'Emulator only' >&2; exit 1; }
packages=$(adb shell pm list packages | tr -d '\r')
for id in "$app" "$test_id"; do
  if grep -Fxq "package:$id" <<<"$packages"; then
    echo "Use a new emulator with no installed $id" >&2
    exit 1
  fi
done
adb shell svc wifi disable
adb shell svc data disable
run_case() {
  adb shell am instrument -w -e class "ru.danilah.sudokudoku.UpgradeGameTest#$1" \
    "$test_id/androidx.test.runner.AndroidJUnitRunner" | tee "$out/$1.log"
  grep -Fq 'OK (1 test)' "$out/$1.log"
}
adb install "$tmp/previous.apk"
adb install "$tmp/tests.apk"
run_case createProgress
adb shell am force-stop "$app"
adb install -r "$tmp/candidate.apk"
run_case verifyProgress
