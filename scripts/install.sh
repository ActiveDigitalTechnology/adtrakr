#!/bin/bash
# Adtrakr — one-line installer.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/ActiveDigitalTechnology/adtrakr/main/scripts/install.sh | bash
#
# Requires: git, node (>=22), npm
set -euo pipefail

REPO="${ADTRAKR_REPO:-https://github.com/ActiveDigitalTechnology/adtrakr.git}"
DIR="${ADTRAKR_DIR:-adtrakr}"

echo "==> Adtrakr installer"
echo "    repo: $REPO"
echo "    dir:  $DIR"

command -v git >/dev/null 2>&1 || { echo "error: git is required" >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "error: node is required (>=22)" >&2; exit 1; }

if [ -d "$DIR" ]; then
  echo "==> $DIR already exists: refreshing"
  git -C "$DIR" pull --ff-only || true
else
  echo "==> Cloning $REPO"
  git clone --depth=1 "$REPO" "$DIR"
fi

cd "$DIR"

echo "==> Installing dependencies"
npm install

if [ ! -f .env ]; then
  echo "==> Creating .env from .env.example"
  cp .env.example .env
fi

echo
echo "==> Done!"
echo "    1. Edit $DIR/.env and set ADMIN_EMAIL / ADMIN_PASSWORD."
echo "    2. cd $DIR && npm run dev        # http://localhost:8080"
echo "    3. Open the landing page, then log in at /login."
echo ""
echo "    --- Connect a domain / subdomain ---"
echo "    DNS: point an A record (or CNAME) at this server's IP."
echo "    SSL: install Certbot (Let's Encrypt):"
echo "      sudo apt install certbot python3-certbot-nginx"
echo "      sudo certbot --nginx -d tracker.yourdomain.com"
echo "    Proxy: add an nginx reverse-proxy to localhost:8080:"
echo "      location / { proxy_pass http://127.0.0.1:8080; }"
echo "    Then set in .env:"
echo "      BASE_URL=https://tracker.yourdomain.com"
echo "      COOKIE_SECURE=true"
echo "      TRUST_PROXY=1"
echo "    Restart: sudo systemctl restart adtrakr (if using systemd)"
