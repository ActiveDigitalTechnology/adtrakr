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
