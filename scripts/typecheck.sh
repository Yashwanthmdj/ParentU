#!/bin/sh
# Every TypeScript project, side by side.
R=$PWD; s=0; pids=""
for d in packages/core packages/design-tokens packages/i18n packages/api-client apps/mobile apps/web apps/admin .; do (cd "$d" && "$R/node_modules/.bin/tsc" -p . > /tmp/tsc.$$.$(echo "$d" | tr / _) 2>&1 || { echo "== $d"; cut -c1-300 /tmp/tsc.$$.$(echo "$d" | tr / _); exit 1; }) & pids="$pids $!"; done
if command -v deno > /dev/null; then (cd supabase/functions && deno check --quiet */index.ts) & pids="$pids $!"; else echo "deno not installed: server functions NOT checked"; fi
for p in $pids; do wait $p || s=1; done; rm -f /tmp/tsc.$$.*; [ $s = 0 ] && echo "types OK"; exit $s
