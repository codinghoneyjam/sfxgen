#!/usr/bin/env sh
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[CYBERSFX] Node.js is required. Install it from https://nodejs.org"
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "[CYBERSFX] First run: installing dependencies..."
  npm install --no-audit --no-fund
fi

echo "[CYBERSFX] Starting DEMO mode (no backend / no gcloud required)."
npm run demo --prefix frontend
