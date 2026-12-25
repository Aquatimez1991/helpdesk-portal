#!/bin/sh
set -eu
if [ -n "${APP_DB_PASSWORD_FILE:-}" ]; then
  APP_DB_PASSWORD=$(cat "$APP_DB_PASSWORD_FILE")
fi
: "${APP_DB_PASSWORD:?Falta la clave del rol de ejecucion}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  --set=app_password="$APP_DB_PASSWORD" --set=db_name="$POSTGRES_DB" <<'SQL'
CREATE ROLE cyberdesk_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'app_password';
REVOKE ALL ON DATABASE :"db_name" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db_name" TO cyberdesk_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SQL
