#!/bin/bash
# Starts the app and opens it in the browser. Another port: PORT=5000 ./start.sh
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1

if ! command -v node >/dev/null; then
  echo "Node.js 20 or newer is required: https://nodejs.org"
  exit 1
fi

# Use the first free port, starting at 4173.
PORT="${PORT:-4173}"
while (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; do PORT=$((PORT + 1)); done
export PORT

node server.mjs &
server=$!
trap 'kill "$server" 2>/dev/null' EXIT
trap 'exit 0' INT TERM

for _ in {1..50}; do
  kill -0 "$server" 2>/dev/null || exit 1
  if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
    [ -n "$NO_OPEN" ] || { open "http://localhost:$PORT" || xdg-open "http://localhost:$PORT"; } >/dev/null 2>&1 || true
    break
  fi
  sleep 0.1
done
echo "Press Ctrl+C to stop."
wait "$server"
