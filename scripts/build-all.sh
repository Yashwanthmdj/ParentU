#!/bin/sh
# Production builds of the three apps, side by side. Fails if any build fails, and shows its log.
R=$PWD; L=$(mktemp -d)
node scripts/check-env.mjs NEXT_PUBLIC EXPO_PUBLIC || exit 1
one() { (cd "apps/$1" && shift && "$@") > "$L/$1.log" 2>&1 && echo "built $1" || { echo "FAILED $1"; tail -30 "$L/$1.log"; return 1; }; }
one mobile "$R/node_modules/.bin/expo" export -p web --output-dir dist & a=$!
one web "$R/node_modules/.bin/next" build & b=$!
one admin "$R/node_modules/.bin/next" build & c=$!
s=0; for p in $a $b $c; do wait $p || s=1; done; exit $s
