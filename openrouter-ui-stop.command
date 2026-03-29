#!/bin/zsh
set -euo pipefail

PIDS="$(lsof -tiTCP:8788 -sTCP:LISTEN || true)"

if [[ -z "$PIDS" ]]; then
  echo "OpenRouter UI is not running."
  exit 0
fi

kill $PIDS
echo "OpenRouter UI stopped."

