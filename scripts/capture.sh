#!/usr/bin/env bash
# Render the current SwiftUI prototype in OS 27 simulators.
# Usage: capture.sh <iPhone UDID> <11-inch iPad UDID> <13-inch iPad UDID>
# Boot the three simulators before running this script.
# Set LANDSCAPE_ONLY=1 with the iPhone already rotated for the landscape pair.
set -euo pipefail

if [[ $# != 3 ]]; then
    echo "usage: $0 <iPhone UDID> <11-inch iPad UDID> <13-inch iPad UDID>" >&2
    exit 2
fi

phone=$1
ipad=$2
large_ipad=$3
root=$(cd "$(dirname "$0")/.." && pwd)
scratch=$(mktemp -d "${TMPDIR:-/tmp}/neocloud-todos.XXXXXX")
app="$scratch/TodosPrototype.app"
out="$root/requirements/designs/images"
bundle=com.flyingdice.neocloud.todos.prototype
devices=("$phone" "$ipad" "$large_ipad")
if [[ ${LANDSCAPE_ONLY:-0} == 1 ]]; then devices=("$phone"); fi

mkdir -p "$app" "$out"
capture_pid=
cleanup() {
    if [[ -n "$capture_pid" ]]; then kill "$capture_pid" 2>/dev/null || true; fi
    for device in "${devices[@]}"; do
        if [[ -f "$scratch/$device.appearance" ]]; then
            xcrun simctl ui "$device" appearance "$(cat "$scratch/$device.appearance")" >/dev/null 2>&1 || true
        fi
        if [[ -f "$scratch/$device.content_size" ]]; then
            xcrun simctl ui "$device" content_size "$(cat "$scratch/$device.content_size")" >/dev/null 2>&1 || true
        fi
        xcrun simctl status_bar "$device" clear >/dev/null 2>&1 || true
    done
    rm -rf "$scratch"
}
trap cleanup EXIT

cat > "$app/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleIdentifier</key><string>com.flyingdice.neocloud.todos.prototype</string>
    <key>CFBundleExecutable</key><string>TodosPrototype</string>
    <key>CFBundleName</key><string>Todos</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleVersion</key><string>1</string>
    <key>CFBundleShortVersionString</key><string>0.1</string>
    <key>MinimumOSVersion</key><string>27.0</string>
    <key>UIDeviceFamily</key><array><integer>1</integer><integer>2</integer></array>
    <key>UILaunchScreen</key><dict/>
    <key>UISupportedInterfaceOrientations</key>
    <array>
        <string>UIInterfaceOrientationPortrait</string>
        <string>UIInterfaceOrientationLandscapeLeft</string>
        <string>UIInterfaceOrientationLandscapeRight</string>
    </array>
    <key>UISupportedInterfaceOrientations~ipad</key>
    <array>
        <string>UIInterfaceOrientationPortrait</string>
        <string>UIInterfaceOrientationPortraitUpsideDown</string>
        <string>UIInterfaceOrientationLandscapeLeft</string>
        <string>UIInterfaceOrientationLandscapeRight</string>
    </array>
</dict>
</plist>
PLIST

sdk=$(xcrun --sdk iphonesimulator --show-sdk-path)
xcrun --sdk iphonesimulator swiftc -parse-as-library -target "$(uname -m)-apple-ios27.0-simulator" \
    -sdk "$sdk" "$root/requirements/prototype/TodosOS27.swift" -o "$app/TodosPrototype"
codesign --force --sign - "$app"

for device in "${devices[@]}"; do
    xcrun simctl bootstatus "$device" -b >/dev/null
    xcrun simctl install "$device" "$app"
    xcrun simctl ui "$device" appearance > "$scratch/$device.appearance"
    xcrun simctl ui "$device" content_size > "$scratch/$device.content_size"
    xcrun simctl ui "$device" content_size large
    xcrun simctl status_bar "$device" override --time '9:41' --dataNetwork wifi \
        --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 \
        --batteryState discharging --batteryLevel 100
done

xcrun simctl launch --console --terminate-running-process "$phone" "$bundle" --selftest | tee "$scratch/selftest.log"
grep -qx 'PASS: Todos prototype board checks' "$scratch/selftest.log"

capture() {
    local device=$1 label=$2 state=$3 appearance=$4
    local log="$scratch/$label-$state-$appearance.log"
    shift 4
    xcrun simctl ui "$device" appearance "$appearance"
    xcrun simctl launch --console --terminate-running-process \
        "$device" "$bundle" --capture --state "$state" "$@" >"$log" 2>&1 &
    capture_pid=$!
    for ((attempt = 0; attempt < 80; attempt++)); do
        if [[ -s "$log" ]] && grep -qx capture-ready "$log"; then break; fi
        sleep 0.25
    done
    if [[ ! -s "$log" ]] || ! grep -qx capture-ready "$log"; then
        echo "Prototype did not reach $state on $label" >&2
        exit 1
    fi
    sleep 1.5
    xcrun simctl io "$device" screenshot "$out/todos-os27-$label-$state-$appearance.png"
    xcrun simctl terminate "$device" "$bundle"
    wait "$capture_pid" || true
    capture_pid=
}

if [[ ${LANDSCAPE_ONLY:-0} == 1 ]]; then
    for appearance in light dark; do
        capture "$phone" iphone-landscape detail "$appearance"
    done
    exit 0
fi

for appearance in light dark; do
    for state in inbox lists detail empty no-lists save-failure load-failure; do
        capture "$phone" iphone "$state" "$appearance"
    done
    capture "$ipad" ipad-11 detail "$appearance"
    capture "$ipad" ipad-11 empty "$appearance"
    capture "$ipad" ipad-11 save-failure "$appearance"
    capture "$large_ipad" ipad-13 detail "$appearance"
done

capture "$phone" iphone-minimum inbox light --viewport 360x420
capture "$phone" iphone-below-minimum inbox light --viewport 340x400
xcrun simctl ui "$phone" content_size accessibility-medium
capture "$phone" iphone-accessibility inbox light
