#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -f ".env" ]]; then
  echo ".env missing. Copy .env.example to .env and configure Sepolia credentials."
  exit 1
fi

npm run compile
npm run deploy:sepolia
