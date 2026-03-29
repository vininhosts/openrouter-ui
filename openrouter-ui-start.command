#!/bin/zsh
set -euo pipefail

APP_DIR="$HOME/openrouter-ui"
LOG_DIR="$HOME/Library/Logs"
LOG_FILE="$LOG_DIR/openrouter-ui.log"

mkdir -p "$LOG_DIR"

if lsof -nP -iTCP:8788 -sTCP:LISTEN >/dev/null 2>&1; then
  open "http://127.0.0.1:8788"
  exit 0
fi

source "$HOME/.zshrc"
cd "$APP_DIR"
nohup node server.mjs >>"$LOG_FILE" 2>&1 &

for _ in {1..20}; do
  if curl -fsS "http://127.0.0.1:8788" >/dev/null 2>&1; then
    open "http://127.0.0.1:8788"
    exit 0
  fi
  sleep 0.25
done

echo "OpenRouter UI did not start. Check $LOG_FILE"
exit 1

