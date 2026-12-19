#!/bin/bash
set -euo pipefail

project_root="$(cd "$(dirname "$0")/.." && pwd)"
auth_dir="$project_root/registry/auth"
cd "$project_root"

if [[ $# -gt 1 ]]; then
  echo "Использование: ./create-user.sh [имя-пользователя]"
  exit 2
fi

if ! command -v htpasswd >/dev/null 2>&1; then
  echo "Установите apache2-utils: sudo apt-get install -y apache2-utils"
  exit 1
fi

if [[ $# -eq 1 ]]; then
  username="$1"
else
  read -r -p "Имя пользователя Registry: " username
fi

if [[ -z "${username// }" || "$username" =~ [[:space:]] ]]; then
  echo "Имя пользователя не должно быть пустым или содержать пробелы."
  exit 2
fi

read -r -s -p "Пароль: " password
echo
read -r -s -p "Повторите пароль: " password_confirmation
echo

if [[ -z "$password" ]]; then
  echo "Пароль не должен быть пустым."
  exit 2
fi

if [[ "$password" != "$password_confirmation" ]]; then
  echo "Пароли не совпадают."
  exit 1
fi

mkdir -p "$auth_dir"
touch "$auth_dir/htpasswd"
printf '%s\n' "$password" | htpasswd -Bbi "$auth_dir/htpasswd" "$username" >/dev/null
unset password password_confirmation
chmod 644 "$auth_dir/htpasswd"

docker compose restart nginx >/dev/null
echo "Пользователь '$username' создан для Docker Registry."
