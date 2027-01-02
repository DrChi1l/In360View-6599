#!/usr/bin/env bash
set -euo pipefail
: > "$QA_ROOT/ready-devices"
app=$(cat "$QA_ROOT/app-path")
while IFS='|' read -r kind udid name; do
  echo "Preflight $kind"
  xcrun simctl shutdown "$udid" >/dev/null 2>&1 || true
  if ! xcrun simctl erase "$udid" || ! xcrun simctl boot "$udid" || ! xcrun simctl bootstatus "$udid" -b; then
    echo "::warning::$kind simulator erase or boot failed."
    continue
  fi
  xcrun simctl ui "$udid" appearance light || true
  xcrun simctl status_bar "$udid" override --time '9:41' --dataNetwork wifi --wifiMode active --wifiBars 3 --batteryState discharging --batteryLevel 100 || xcrun simctl status_bar "$udid" override --time '9:41' || true
  if ! xcrun simctl install "$udid" "$app"; then
    echo "::warning::$kind app installation failed."
  elif ! launch=$(xcrun simctl launch "$udid" uk.co.in360view.app); then
    echo "::warning::$kind app launch failed."
  else
    sleep 10
    pid=$(printf '%s\n' "$launch" | awk -F ': ' '/^uk[.]co[.]in360view[.]app: [0-9]+$/{print $2}')
    if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
      printf '%s|%s|%s\n' "$kind" "$udid" "$name" >> "$QA_ROOT/ready-devices"
    else
      echo "::warning::$kind app launch did not leave a running process."
    fi
  fi
  # Fresh installation for the test. No account was entered in preflight.
  xcrun simctl terminate "$udid" uk.co.in360view.app >/dev/null 2>&1 || true
  xcrun simctl uninstall "$udid" uk.co.in360view.app >/dev/null 2>&1 || true
  # Do not cold-boot the same simulator a second time for XCTest.
done < "$QA_ROOT/devices"
test -s "$QA_ROOT/ready-devices"
