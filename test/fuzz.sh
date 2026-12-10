#!/usr/bin/env bash
# Alle Städte und ein paar Zufallskarten durch die Engine jagen.
#   ENGINE_DIR=.build/debug-out test/fuzz.sh [jahre]
cd "$(dirname "$0")/.."
years=${1:-10}
fail=0
run() {
  out=$(timeout 900 node test/stress.mjs "$@" 2>&1)
  if grep -q ': OK ' <<<"$out"; then
    grep ': OK ' <<<"$out"
  else
    echo "FEHLER bei: $* TOOLS=${TOOLS:-}"
    grep -v '^$' <<<"$out" | grep -v '^ *0x\|^=>' | cut -c1-220 | head -15
    fail=1
  fi
}
# Zuerst die fremden Daten: absichtlich verfälschte Stadt-Dateien.
node test/import-fuzz.mjs 150 2>&1 | grep -v '^ *0x\|^=>' | cut -c1-220 | tail -15
[ "${PIPESTATUS[0]}" = 0 ] || fail=1
for file in vendor/micropolis/content/micropolis/cities/*.cty; do
  run "$(basename "$file" .cty)" "$years" 1 1
done
for seed in 1 2 3 4 5 6; do
  TOOLS=1 run "gen:$seed" "$years" 1 "$seed"
  TOOLS=1 run deadwood "$years" 1 "$seed"
done
for id in DULLSVILLE SAN_FRANCISCO HAMBURG BERN TOKYO DETROIT BOSTON RIO; do
  TOOLS=1 run "SC_$id" "$years" 1 1
done
exit $fail
