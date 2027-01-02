#!/usr/bin/env bash
set -euo pipefail
umask 077
mkdir -p "$QA_ROOT/approved-pngs"
xctestrun=$(cat "$QA_ROOT/xctestruns")
failures=0
while IFS='|' read -r kind udid name; do
  echo "Running $kind native UI screenshot test"
  case "$kind" in ipad|iphone) ;; *) exit 1;; esac
  # Preflight leaves the simulator booted and the app uninstalled.
  if ! xcrun simctl bootstatus "$udid" -b >/dev/null 2>&1; then
    echo "::warning::$kind simulator failed to boot for UI test."
    failures=$((failures+1)); continue
  fi
  xcrun simctl ui "$udid" appearance light >/dev/null 2>&1 || true
  xcrun simctl status_bar "$udid" override --time '9:41' --dataNetwork wifi --wifiMode active --wifiBars 3 --batteryState discharging --batteryLevel 100 >/dev/null 2>&1 || xcrun simctl status_bar "$udid" override --time '9:41' >/dev/null 2>&1 || true
  result="$QA_ROOT/$kind.xcresult"
  export_dir="$QA_ROOT/$kind-raw-attachments"
  # Never print raw XCTest activity logs; typed credentials and automatic
  # failure screenshots can be included. Never upload xcresults, manifests
  # or raw test output. Only named app screenshots are allowed.
  partial=false
  if ! python3 "$QA_SCRIPTS/bounded-command.py" 720 xcodebuild test-without-building -xctestrun "$xctestrun" \
       -destination "platform=iOS Simulator,id=$udid" -parallel-testing-enabled NO -maximum-concurrent-test-simulator-destinations 1 -destination-timeout 60 \
       -resultBundlePath "$result" -test-timeouts-enabled YES \
       -default-test-execution-time-allowance 300 -maximum-test-execution-time-allowance 360 \
       -only-testing:AppStoreScreenshotQA/StoreScreenshotTests/testCaptureStoreScreens \
       > "$QA_ROOT/$kind-private-test.log" 2>&1; then
    echo "::warning::$kind UI test did not finish; only safe partial attachments can be exported."
    failures=$((failures+1)); partial=true
  fi
  # Enforce the secret-free exporter process; the test runner alone needed
  # the fixture credentials. Add no secret arguments to any command.
  export_safe() {
    env -u TEST_RUNNER_IN360VIEW_SCREENSHOT_EMAIL -u TEST_RUNNER_IN360VIEW_SCREENSHOT_PASSWORD \
      python3 "$QA_SCRIPTS/export-screens.py" "$export_dir" "$QA_ROOT/approved-pngs" "$kind" "$@"
  }
  if [ -d "$result" ] && xcrun xcresulttool export attachments --path "$result" \
       --output-path "$export_dir" > "$QA_ROOT/$kind-private-export.log" 2>&1; then
    env -u TEST_RUNNER_IN360VIEW_SCREENSHOT_EMAIL -u TEST_RUNNER_IN360VIEW_SCREENSHOT_PASSWORD \
      python3 "$QA_SCRIPTS/export-screens.py" --checkpoints "$export_dir" || echo "::warning::No safe checkpoints available."
    if [ "$partial" = true ]; then
      export_safe --allow-partial || { echo "::warning::$kind has no safe partial screenshot."; failures=$((failures+1)); }
    else
      export_safe || { echo "::warning::$kind had no safe complete screenshot set."; failures=$((failures+1)); }
    fi
  else
    echo "::warning::$kind produced no exportable result bundle."
    failures=$((failures+1))
  fi
  # Remove raw attachments and logs after safe export and erase the disposable
  # simulator. Even if this step aborts, the final cleanup step runs.
  rm -rf "$result" "$export_dir"
  rm -f "$QA_ROOT/$kind-private-test.log" "$QA_ROOT/$kind-private-export.log"
  xcrun simctl shutdown "$udid" >/dev/null 2>&1 || true
  xcrun simctl erase "$udid" >/dev/null 2>&1 || true
done < "$QA_ROOT/ready-devices"
test "$(find "$QA_ROOT/approved-pngs" -name '*.png' | wc -l | tr -d ' ')" = 3 || failures=$((failures+1))
test "$failures" = 0
