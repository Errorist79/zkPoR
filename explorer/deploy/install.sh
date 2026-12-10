#!/usr/bin/env bash
# Install or update the public explorer on one Linux host with nginx,
# certbot, Node 22, and git.
#
# usage: sudo bash explorer/deploy/install.sh <public-host> [git-ref]
#
# The script clones the repository into /opt/zkpor-explorer, builds the SDK
# and the explorer, and runs the explorer as the unprivileged user
# zkpor-explorer. It reads testnet through the public RPC endpoint unless
# /etc/zkpor-explorer.env names another one. It asks Let's Encrypt for a
# certificate of the public host. A DNS record of that host must point at
# this machine first.
set -euo pipefail

HOST=${1:?give the public host name}
REF=${2:-main}
REPOSITORY=${ZKPOR_EXPLORER_REPOSITORY:-https://github.com/Errorist79/zkPoR.git}
TARGET=/opt/zkpor-explorer
ENV_FILE=/etc/zkpor-explorer.env
PORT=7979
# The unit and the site come from the checked-out ref, so they always match
# the code that they run.
SOURCE="$TARGET/explorer/deploy"

id zkpor-explorer >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin zkpor-explorer

[[ -d "$TARGET/.git" ]] || git clone --quiet "$REPOSITORY" "$TARGET"
# The ref can be a branch, a tag, or a commit, so the script fetches it and
# checks out what the fetch found.
git -C "$TARGET" fetch --quiet origin "$REF"
git -C "$TARGET" checkout --quiet --detach FETCH_HEAD
(cd "$TARGET" && npm ci --no-audit --no-fund && npm run build --workspace sdk && npm run build --workspace explorer)
chown -R root:root "$TARGET"

if [[ ! -f "$ENV_FILE" ]]; then
  cat >"$ENV_FILE" <<ENVIRONMENT
ZKPOR_NETWORK=testnet
ZKPOR_RPC_URL=https://soroban-testnet.stellar.org
ZKPOR_EXPLORER_PORT=$PORT
ENVIRONMENT
fi
install -m 0644 "$SOURCE/zkpor-explorer.service" /etc/systemd/system/zkpor-explorer.service
systemctl daemon-reload
systemctl enable --quiet zkpor-explorer
systemctl restart zkpor-explorer

SITE=/etc/nginx/sites-available/zkpor-explorer
if [[ ! -f "/etc/letsencrypt/live/$HOST/fullchain.pem" ]]; then
  # The first certificate needs a plain HTTP site for the challenge.
  printf 'server { listen 80; server_name %s; location /.well-known/acme-challenge/ { root /var/www/html; } }\n' "$HOST" >"$SITE"
  ln -sf "$SITE" /etc/nginx/sites-enabled/zkpor-explorer
  nginx -t && systemctl reload nginx
  certbot certonly --webroot -w /var/www/html -d "$HOST" --non-interactive --agree-tos --register-unsafely-without-email
fi
# The certbot timer renews the certificate on disk, and nginx reads it again
# only when it reloads.
HOOK=/etc/letsencrypt/renewal-hooks/deploy/zkpor-explorer-nginx
mkdir -p "$(dirname "$HOOK")"
printf '#!/bin/sh\nsystemctl reload nginx\n' >"$HOOK"
chmod 0755 "$HOOK"
sed -e "s/EXPLORER_HOST/$HOST/g" -e "s/EXPLORER_PORT/$PORT/g" "$SOURCE/nginx.conf" >"$SITE"
ln -sf "$SITE" /etc/nginx/sites-enabled/zkpor-explorer
nginx -t && systemctl reload nginx
echo "The explorer answers at https://$HOST/"
