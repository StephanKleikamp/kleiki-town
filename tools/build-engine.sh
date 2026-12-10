#!/usr/bin/env bash
# Baut die Simulations-Engine aus dem C++-Quellcode in vendor/micropolis.
#   tools/build-engine.sh          -> src/engine/wasm (wird eingecheckt)
#   tools/build-engine.sh debug    -> .build/debug-out, mit AddressSanitizer
# Braucht nur Docker. Gedrosselt, weil auf demselben Server Live-Seiten laufen.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
mode=${1:-release}
image=emscripten/emsdk:7.0.4
work="$root/.build/$mode"

# DYNAMIC_EXECUTION=0: kein eval/new Function, damit die CSP streng bleiben kann.
link='-sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node -sALLOW_MEMORY_GROWTH=1 -sEXPORTED_RUNTIME_METHODS=HEAPU16,wasmMemory,FS -sDYNAMIC_EXECUTION=0 -lembind'

case "$mode" in
  release) cxx='-std=c++17 -O2'; link="$link -O2"; out="$root/src/engine/wasm" ;;
  debug)   cxx='-std=c++17 -O1 -g -fsanitize=address,bounds'; link="$link -g -fsanitize=address,bounds -sINITIAL_MEMORY=256MB"; out="$root/.build/debug-out" ;;
  *) echo "Unbekannter Modus: $mode" >&2; exit 1 ;;
esac

rm -rf "$work"
mkdir -p "$work/obj" "$work/out" "$out"
cp -r "$root/vendor/micropolis/packages" "$root/vendor/micropolis/content" "$work/"

docker run --rm --cpus 1.5 --memory 3g -v "$work:/src" -w /src/packages/micropolis-engine "$image" bash -ec "
  for f in src/*.cpp; do
    em++ $cxx -c \"\$f\" -o \"/src/obj/\$(basename \"\${f%.cpp}\").o\"
  done
  em++ /src/obj/*.o $link --preload-file ../../content/micropolis/cities@cities/ -o /src/out/micropolisengine.js
"

cp "$work"/out/micropolisengine.{js,wasm,data} "$out/"
echo "Fertig: $out"
