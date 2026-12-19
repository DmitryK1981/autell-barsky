#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

mkdir -p certs registry/auth postgres/init frontend/dist

if [[ ! -f .env ]]; then
  cp .env.example .env
  postgres_password="$(openssl rand -base64 24 | tr -d '\n' | tr '/+' '_-')"
  pgadmin_password="$(openssl rand -base64 24 | tr -d '\n' | tr '/+' '_-')"
  registry_password="$(openssl rand -base64 24 | tr -d '\n' | tr '/+' '_-')"
  admin_api_token="$(openssl rand -hex 32)"
  jwt_secret="$(openssl rand -hex 32)"
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=${postgres_password}/" .env
  sed -i "s/^PGADMIN_PASSWORD=.*/PGADMIN_PASSWORD=${pgadmin_password}/" .env
  sed -i "s/^REGISTRY_PASSWORD=.*/REGISTRY_PASSWORD=${registry_password}/" .env
  sed -i "s/^ADMIN_API_TOKEN=.*/ADMIN_API_TOKEN=${admin_api_token}/" .env
  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=${jwt_secret}/" .env
fi

if ! grep -q '^ADMIN_API_TOKEN=.\+' .env; then
  printf '\nADMIN_API_TOKEN=%s\n' "$(openssl rand -hex 32)" >> .env
fi

if ! grep -q '^JWT_SECRET=.\+' .env; then
  printf '\nJWT_SECRET=%s\n' "$(openssl rand -hex 32)" >> .env
fi

if ! grep -q '^JWT_EXPIRE_MINUTES=.\+' .env; then
  printf '\nJWT_EXPIRE_MINUTES=720\n' >> .env
fi

set -a
source .env
set +a

if [[ ! -f certs/fullchain.pem || ! -f certs/privkey.pem ]]; then
  openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -keyout certs/privkey.pem \
    -out certs/fullchain.pem \
    -subj "/CN=${REGISTRY_HOST:-localhost}" \
    -addext "subjectAltName=DNS:${REGISTRY_HOST:-localhost},IP:127.0.0.1"
fi

if [[ ! -f registry/auth/htpasswd ]]; then
  if ! command -v htpasswd >/dev/null 2>&1; then
    echo "Установите apache2-utils: sudo apt-get install -y apache2-utils" >&2
    exit 1
  fi
  htpasswd -Bbc registry/auth/htpasswd "$REGISTRY_USERNAME" "$REGISTRY_PASSWORD"
fi

chmod 600 .env certs/privkey.pem
chmod 644 registry/auth/htpasswd
