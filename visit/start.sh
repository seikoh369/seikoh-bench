#!/usr/bin/env bash
# Starts the bench for a visit: dev server, hidden browser, MCP bridge and the curl daemon.
# Put the room to start from in bridge/sessions/room.json first (or leave it out for an empty room).
set -e
cd "$(dirname "$0")/.."
[ -d node_modules ] || npm ci --no-audit --no-fund
mkdir -p visit/shots
nohup npx vite --port 5173 --strictPort > visit/vite.log 2>&1 &
for i in $(seq 1 30); do curl -s localhost:5173 > /dev/null && break; sleep 1; done
nohup node visit/agentd.mjs > visit/agentd.log 2>&1 &
sleep 2
nohup python3 -I visit/browser.py > visit/browser.log 2>&1 &
for i in $(seq 1 40); do out=$(curl -s -d '{"tool":"get_room"}' localhost:9900 || true); case "$out" in *notes*) echo "bench ready"; exit 0;; esac; sleep 2; done
echo "bench did not come up; see visit/*.log"; exit 1
