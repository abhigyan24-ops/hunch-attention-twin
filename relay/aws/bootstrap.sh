#!/usr/bin/env bash
# Runs as root on a fresh Ubuntu 24.04 server. Safe to run again to update the relay.
#   bash bootstrap.sh <host name> [git ref] [owner/repo]
set -euo pipefail
HOST="${1:?host name}"
REF="${2:-main}"
REPO="${3:-abhigyan24-ops/hunch-attention-twin}"
NODE_LINE=22
export DEBIAN_FRONTEND=noninteractive

# The smallest server has 512 MB of memory, so give installs some swap.
if [ ! -f /swapfile ]; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update
apt-get install -y ca-certificates curl git gnupg xz-utils unattended-upgrades

# Caddy from its own package repository: it gets and renews the TLS certificate.
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
apt-get update
apt-get install -y caddy

# Node from nodejs.org, checked against its published checksum.
tmp=$(mktemp -d)
base="https://nodejs.org/dist/latest-v$NODE_LINE.x"
curl -fsSL "$base/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
file=$(grep -o "node-v$NODE_LINE\.[0-9.]*-linux-x64\.tar\.xz" "$tmp/SHASUMS256.txt" | head -1)
curl -fsSL "$base/$file" -o "$tmp/$file"
(cd "$tmp" && grep " $file\$" SHASUMS256.txt | sha256sum -c -)
tar -xJf "$tmp/$file" -C /usr/local --strip-components=1 --no-same-owner
ln -sf /usr/local/bin/node /usr/bin/node
rm -rf "$tmp"

[ -d /opt/dhyan/.git ] || git clone --filter=blob:none "https://github.com/$REPO.git" /opt/dhyan
git -C /opt/dhyan fetch origin "$REF"
git -C /opt/dhyan checkout --force --detach FETCH_HEAD
(cd /opt/dhyan/relay && npm ci --omit=dev --ignore-scripts)

id dhyan >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin dhyan
install -m 0644 /opt/dhyan/relay/dhyan-relay.service /etc/systemd/system/dhyan-relay.service
# Limits that fit a 512 MB server used by one person and a few friends.
mkdir -p /etc/systemd/system/dhyan-relay.service.d
cat > /etc/systemd/system/dhyan-relay.service.d/limits.conf <<'UNIT'
[Service]
Environment=MAX_ROOMS=200
Environment=MAX_CONNECTIONS=400
Environment=MAX_CONNECTIONS_PER_IP=40
Restart=always
MemoryMax=300M
UNIT

printf '%s {\n    reverse_proxy 127.0.0.1:8080\n}\n' "$HOST" > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
systemctl daemon-reload
systemctl enable dhyan-relay
systemctl restart dhyan-relay
systemctl enable caddy
systemctl restart caddy
curl --fail --retry 10 --retry-connrefused --retry-delay 1 http://127.0.0.1:8080/healthz
