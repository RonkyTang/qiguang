#!/bin/sh
set -eu

STATE_DIR="/app/.auth-state"
SECRET_FILE="${STATE_DIR}/.session-secret"

if [ -z "${QQ_SESSION_SECRET:-}" ]; then
  if [ -f "$SECRET_FILE" ]; then
    QQ_SESSION_SECRET="$(cat "$SECRET_FILE")"
  else
    QQ_SESSION_SECRET="$(node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
    umask 077
    printf '%s' "$QQ_SESSION_SECRET" > "$SECRET_FILE"
  fi
  export QQ_SESSION_SECRET
fi

exec node /app/node_modules/@yakult-green-tea/qq-music-api/dist/src/app.js
