#!/usr/bin/env bash
# Smoke-test a deployed instance. Usage: scripts/smoke-live.sh https://iaas.modem7.com
# Retries the first request so a fresh custom domain has time to get DNS and a certificate.
set -euo pipefail

base="${1:?usage: smoke-live.sh BASE_URL}"
base="${base%/}"

fail() { echo "smoke FAIL: $*" >&2; exit 1; }

for i in $(seq 1 30); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' "$base/healthz" || true)" = "200" ]; then break; fi
  [ "$i" = 30 ] && fail "$base/healthz never returned 200"
  sleep 10
done

json=$(curl -fsS "$base/insult?type=build")
echo "$json" | grep -q '"insult":"' || fail "/insult has no insult field: $json"
echo "$json" | grep -q '"type":"build"' || fail "/insult did not return type build: $json"

[ -n "$(curl -fsS "$base/insult/text?type=test")" ] || fail "/insult/text is empty"
curl -fsS "$base/insult/markdown?type=lint" | grep -q . || fail "/insult/markdown is empty"
curl -fsS "$base/count" | grep -q '[0-9]' || fail "/count has no numbers"

a=$(curl -fsS "$base/insult/text?seed=ci-smoke&type=deploy")
b=$(curl -fsS "$base/insult/text?seed=ci-smoke&type=deploy")
[ "$a" = "$b" ] || fail "seeded requests differ: '$a' vs '$b'"

[ "$(curl -s -o /dev/null -w '%{http_code}' -X POST "$base/insult")" = "405" ] || fail "POST should be 405"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$base/nope")" = "404" ] || fail "unknown path should be 404"

echo "smoke ok: $base"
