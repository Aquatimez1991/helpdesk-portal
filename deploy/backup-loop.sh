#!/bin/sh
set -eu
umask 077
case "${BACKUP_INTERVAL_SECONDS:-86400}" in ''|*[!0-9]*) echo 'Intervalo de respaldo invalido' >&2; exit 1;; esac
interval=${BACKUP_INTERVAL_SECONDS:-86400}
[ "$interval" -ge 60 ] || { echo 'El intervalo minimo es 60 segundos' >&2; exit 1; }
export PGPASSWORD="$(cat /run/secrets/owner_password)"
backup_once() (
    set -eu
    stamp=$(date -u +%Y%m%dT%H%M%SZ)
    name="cyberdesk-$stamp-$$.dump"
    partial="/backups/.$name.partial"
    trap 'rm -f -- "$partial"' EXIT
    pg_dump --no-password --format=custom --serializable-deferrable --file="$partial" || exit 1
    pg_restore --list "$partial" >/dev/null || exit 1
    hash=$(sha256sum "$partial") || exit 1
    hash=${hash%% *}
    size=$(wc -c < "$partial" | tr -d ' ') || exit 1
    printf '%s  %s\n' "$hash" "$name" > "/backups/$name.sha256" || exit 1
    printf '{"formatVersion":1,"database":"cyberdesk","createdAtUtc":"%s","archive":"%s","sha256":"%s","bytes":%s,"verification":"archive-index-only","restoreVerified":false}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$name" "$hash" "$size" > "/backups/$name.json" || exit 1
    mv -- "$partial" "/backups/$name" || exit 1
    date +%s > /tmp/last-success || exit 1
    rm -f -- /tmp/last-failure
    printf '%s respaldo completado: %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$name"
)
trap 'exit 0' TERM INT
while :; do
    if ! backup_once; then
        date +%s > /tmp/last-failure
        printf '%s FALLO: no se completo el respaldo\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >&2
    fi
    sleep "$interval" &
    wait $! || true
done
