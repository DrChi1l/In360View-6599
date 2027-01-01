#!/usr/bin/env bash
set -euo pipefail
[[ "$(uname -s)" == Darwin ]] || { echo "Requires a macOS Apple Xcode simulator; no test purchase performed."; exit 2; }
command -v xcodebuild >/dev/null
command -v xcrun >/dev/null
ruby -e 'require "xcodeproj"'
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT="$(mktemp -d "${TMPDIR:-/tmp}/in360-storekit-qa.XXXXXXXX")"
# Create a brand-new simulator; no existing device or Apple ID is touched.
read -r RUNTIME DEVICE_TYPE < <(xcrun simctl list -j | python3 -c '
import json,sys
x=json.load(sys.stdin)
r=[i for i in x["runtimes"] if i.get("isAvailable") and "iOS" in i.get("name","") and int(i["version"].split(".")[0])>=17]
assert r, "No compatible iOS simulator runtime"
runtime=max(r,key=lambda z:tuple(map(int,z["version"].split("."))))
d=[i for i in x["devicetypes"] if i["name"].startswith("iPhone") and "Pro" in i["name"]]
assert d, "No compatible iPhone simulator type"
print(runtime["identifier"],d[0]["identifier"])
')
DEVICE_TYPE="${IN360_QA_DEVICE_TYPE:-$DEVICE_TYPE}"
UDID="$(xcrun simctl create "In360 StoreKit Local QA" "$DEVICE_TYPE" "$RUNTIME")"
cleanup(){
 xcrun simctl shutdown "$UDID" >/dev/null 2>&1 || true
 xcrun simctl delete "$UDID" >/dev/null 2>&1 || true
}
trap cleanup EXIT
ruby "$ROOT/create-project.rb" "$OUT/project"
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b
RESULT="${IN360_QA_RESULTS:-$OUT/StoreKitQA.xcresult}"
test ! -e "$RESULT"
xcodebuild -project "$OUT/project/StoreKitQA.xcodeproj" -scheme StoreKitQA \
 -configuration Debug -destination "platform=iOS Simulator,id=$UDID" \
 -parallel-testing-enabled NO -maximum-concurrent-test-simulator-destinations 1 \
 -resultBundlePath "$RESULT" -derivedDataPath "$OUT/derived" CODE_SIGNING_ALLOWED=NO test
printf 'Local StoreKit QA result: %s\n' "$RESULT"
