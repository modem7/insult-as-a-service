#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (c) 2026 Alex Lane (modem7)

# Build the image, run it read-only, and check /healthz (and an insult if EXPECT_INSULTS=1).
set -euo pipefail

IMAGE="${IMAGE:-insult-as-a-service:smoke}"
NAME="ias-smoke-$$"
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker build -t "$IMAGE" .
docker run -d --name "$NAME" --read-only --cap-drop ALL -p 127.0.0.1::3000 "$IMAGE" >/dev/null

BASE="http://$(docker port "$NAME" 3000/tcp | head -n1)"

for _ in $(seq 1 30); do
  if curl -fsS --max-time 2 "$BASE/healthz" >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS --max-time 2 "$BASE/healthz" | grep -qx ok

if [ "${EXPECT_INSULTS:-0}" = "1" ]; then
  out="$(curl -fsS --max-time 2 "$BASE/insult/text?type=build&seed=smoke")"
  [ -n "$out" ] || { echo "empty insult" >&2; exit 1; }
  echo "insult: $out"
fi

echo "smoke ok"
