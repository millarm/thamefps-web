#!/bin/bash
# Compile the game's scenery code on Linux and export the town for the browser.
# Needs Swift 6, cairo and Python 3.
# Usage: export/build.sh <clone of millarm/thamefps> <output folder>
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$1" && pwd)"
work="${THAME_EXPORT_WORK:-/tmp/thame-export}"
out="$(mkdir -p "$2" && cd "$2" && pwd)"
mkdir -p "$work/mod" "$work/obj"
python3 "$here/prepare.py" "$root" "$work/src"
cmp -s "$here/main.swift" "$work/src/main.swift" || cp "$here/main.swift" "$work/src/main.swift"

cd "$work/mod"
flags=(-I . -I "$here/shim/Ccairo" -Xcc -I/usr/include/cairo)
if [ ! -f stamp ] || [ -n "$(find "$here/shim" -newer stamp)" ]; then
    swiftc -O -wmo -parse-as-library -emit-module -emit-library -static -module-name AppleShim "${flags[@]}" "$here"/shim/*.swift -o libAppleShim.a
    printf '@_exported import Foundation\n@_exported import AppleShim\n' > umbrella.swift
    for m in simd SceneKit Cocoa AppKit Metal MetalKit CoreImage QuartzCore CoreText GameController AVFoundation CoreHaptics; do
        swiftc -parse-as-library -emit-module -module-name $m "${flags[@]}" umbrella.swift &
    done
    wait
    touch stamp
fi

# Batch mode uses every core. Whole-module builds spend minutes on one.
cd "$work/obj"
swiftc -O -j "$(nproc)" -enable-batch-mode -incremental -output-file-map "$work/files.json" -swift-version 5 -suppress-warnings -module-name thame_export \
    -Xfrontend -solver-expression-time-threshold=60 -I ../mod "${flags[@]}" "$work"/src/*.swift \
    -o "$work/thame-export" -L ../mod -lAppleShim -lcairo

# The same resources that build.sh gives the Mac app.
res="$work/resources"
mkdir -p "$res"
cd "$root"
app="$work/app"; mkdir -p "$app/Resources"
sed -n '/^cp Walk/p;/^cp Materials/p;/^for area/p' build.sh > "$work/resources.sh"
app="$app" bash -eu "$work/resources.sh"
cp Vehicles.json Vehicles.jpg Water.json Water.jpg Reflections.jpg Streetscape.json Streetscape.jpg "$app/Resources/"
"$work/thame-export" "$app/Resources" "$out"
