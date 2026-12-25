#!/bin/sh
set -eu
[ ! -e /tmp/last-failure ] || exit 1
[ -s /tmp/last-success ] || exit 1
last=$(cat /tmp/last-success)
age=$(( $(date +%s) - last ))
[ "$age" -le "$(( ${BACKUP_INTERVAL_SECONDS:-86400} + 600 ))" ]
