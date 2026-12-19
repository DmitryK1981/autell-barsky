#!/bin/bash
set -euo pipefail

project_root="$(cd "$(dirname "$0")/.." && pwd)"
auth_dir="$project_root/registry/auth"
cd "$project_root"

if [[ $# -ne 2 ]]; then
  echo "Использование: ./add-registry-user.sh <username> <password>"
  exit 2
fi

if ! command -v htpasswd >/dev/null 2>&1; then
  echo "Установите apache2-utils: sudo apt-get install -y apache2-utils"
  exit 1
fi

mkdir -p "$auth_dir"
touch "$auth_dir/htpasswd"
htpasswd -Bb "$auth_dir/htpasswd" "$1" "$2"
chmod 755 "$auth_dir"
chmod 644 "$auth_dir/htpasswd"
docker compose restart nginx
echo "Пользователь реестра '$1' добавлен."
