#!/usr/bin/env bash
# One-time setup for a fresh Ubuntu 22.04/24.04 Hostinger VPS. Run as root:  bash server-setup.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run as root"; exit 1; }
export DEBIAN_FRONTEND=noninteractive

apt-get update
apt-get install -y curl ca-certificates gnupg nginx ufw unzip certbot python3-certbot-nginx

# Node.js 22 LTS
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt-get install -y nodejs
npm install -g pm2

# PostgreSQL 18 (same major version as the PC, so the data restores cleanly)
install -d /usr/share/postgresql-common/pgdg
curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc
. /etc/os-release
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt ${VERSION_CODENAME}-pgdg main" > /etc/apt/sources.list.d/pgdg.list
apt-get update
apt-get install -y postgresql-18

# Database + user with a random password (saved for you, readable by root only)
if [ ! -f /root/auction-db-password.txt ]; then
  PW="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28)"
  echo "$PW" > /root/auction-db-password.txt
  chmod 600 /root/auction-db-password.txt
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE auction LOGIN PASSWORD '$PW';"
  sudo -u postgres createdb -O auction auction
fi

# App folders. Photos live OUTSIDE the code folder so redeploys never delete them.
id auction >/dev/null 2>&1 || useradd --system --create-home --shell /bin/bash auction
mkdir -p /var/www/auction /var/www/auction-uploads
chown -R auction:auction /var/www/auction /var/www/auction-uploads

# Firewall: SSH + web only (the database is NOT opened to the internet)
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

echo
echo "Setup finished. Database password is in /root/auction-db-password.txt"
echo "Next: follow step 4 of DEPLOY-HOSTINGER.md"
