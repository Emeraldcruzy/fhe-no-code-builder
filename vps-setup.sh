#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

sudo apt-get update
sudo apt-get install -y nginx git build-essential

sudo mkdir -p /var/www/html/dapps
sudo chown -R "$USER":"$USER" /var/www/html/dapps

cd "$APP_DIR"
npm install
npm run build

if ! command -v pm2 >/dev/null 2>&1; then
  sudo npm install -g pm2
fi

pm2 start agent/index.js --name fhe-no-code-builder --update-env
pm2 save

sudo cp nginx.conf /etc/nginx/sites-available/fhe-no-code-builder
sudo ln -sf /etc/nginx/sites-available/fhe-no-code-builder /etc/nginx/sites-enabled/fhe-no-code-builder
sudo nginx -t
sudo systemctl reload nginx

echo "FHE No-Code Builder is running. Configure DuckDNS A record to this VPS and set PUBLIC_BASE_URL in .env."
