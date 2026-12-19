# Docker Compose

1. Скопируйте `.env.example` в `.env` и задайте уникальные значения.
2. Укажите DNS-домен сервера в `REGISTRY_HOST`.
3. Запустите `./setup.sh`.
4. Для внешнего домена замените `certs/fullchain.pem` и `certs/privkey.pem`
   сертификатом от доверенного CA; для локальной проверки установлен самоподписанный сертификат.
5. Запустите `docker compose up -d`.

## Проверка реестра

```bash
source .env
docker login "$REGISTRY_HOST"
docker tag hello-world:latest "$REGISTRY_HOST/test/hello-world:latest"
docker push "$REGISTRY_HOST/test/hello-world:latest"
docker pull "$REGISTRY_HOST/test/hello-world:latest"
```

## Доступ извне

Registry публикуется через порты 80 и 443 Nginx. Ничего не публикуется напрямую
через порт реестра 5000. На локальной машине команды выполняются через домен сервера:

```bash
docker login <domain>
docker tag backend:latest <domain>/backend:latest
docker push <domain>/backend:latest
docker pull <domain>/backend:latest
```

Для добавления ещё одного пользователя реестра:

```bash
./registry/create-user.sh <username>
```

Docker Login проверяет учётную запись именно локального Registry. Учётная запись
Docker Hub не проверяется локальным Registry автоматически. Для использования
пароля Docker Hub нужен отдельный механизм интеграции с Docker Hub или OIDC,
а для данного Registry достаточно локальных пользователей htpasswd.

Учётные данные реестра берутся из `REGISTRY_USERNAME` и `REGISTRY_PASSWORD`.
Это локальные учётные данные Registry, а не автоматически связанные данные Docker Hub.
Для входа под Docker Hub-аккаунтом нужен Docker Hub или OIDC-интеграция, а не обычный
локальный Registry.

## Доступы

- Сайт: `https://<SERVER_HOST>/`
- pgAdmin: `https://<SERVER_HOST>/pgadmin/`
- Учётные данные pgAdmin: `PGADMIN_EMAIL` и `PGADMIN_PASSWORD`
- PostgreSQL не публикуется наружу и доступен только сервисам в Docker-сети `backend`.
- Backend (FastAPI) также не публикует порты на хост: он доступен только внутри
  внутренней Docker-сети `backend`, а наружу проксируется Nginx по пути `/api/`.
- Административные методы backend требуют заголовок `X-Admin-Token` со значением
  `ADMIN_API_TOKEN` из `.env` (генерируется в `setup.sh`). Публичные методы:
  `POST /api/leads/submissions` (заявка вместе с метриками) и `GET /api/admin/config`
  (настройки интерфейса для фронтенда).
- Таблицы `lead_applications`, `lead_metrics` и `admin_data` создаются автоматически
  при старте backend.
