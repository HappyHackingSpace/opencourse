#!/bin/sh
set -eu

if [ -z "${LITESTREAM_REPLICA_URL:-}" ]; then
  echo "[backup] LITESTREAM_REPLICA_URL is not set: the database is NOT backed up." >&2
  exec node server.js
fi

# On a fresh volume, bring the database back from the backup before the app migrates or seeds it.
litestream restore -config /etc/litestream.yml -if-db-not-exists -if-replica-exists /app/data/app.db
# Litestream supervises the app: it streams every committed change and stops when the app stops.
# Next exits with 143 after a clean SIGTERM shutdown, so "exit status 143" in the log on stop is expected.
exec litestream replicate -config /etc/litestream.yml -exec "node server.js"
