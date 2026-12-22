#!/bin/sh
# Box side of Reverie on Jinx: Postgres role and database, the env file and the data dir.
# Shaam's Caddy block routes shaam.futile.studio/reverie to it; the app runs under Coolify
# (deploy/compose.yaml, image from GHCR). Private deck images go in
# /var/lib/private/reverie/private-cards and never in git. Re-runnable: secrets are never replaced.
set -eu
HOST=${HOST:-ssh.futile.studio}
NAME=reverie

ssh "$HOST" "NAME=$NAME sh -s" <<'BOX'
set -eu
ENV=/etc/apps/$NAME.env
if ! sudo -n test -f "$ENV"; then
  PW=$(openssl rand -hex 24)
  sudo -n -u postgres psql -v ON_ERROR_STOP=1 -q -c "create role $NAME login password '$PW'" 2>/dev/null \
    || sudo -n -u postgres psql -v ON_ERROR_STOP=1 -q -c "alter role $NAME password '$PW'"
  sudo -n -u postgres psql -q -tc "select 1 from pg_database where datname = '$NAME'" | grep -q 1 \
    || sudo -n -u postgres createdb -O "$NAME" "$NAME"
  printf 'DATABASE_URL=postgres://%s:%s@127.0.0.1:5432/%s\n' "$NAME" "$PW" "$NAME" \
    | sudo -n install -m 600 -o 1000 -g 1000 /dev/stdin "$ENV"
  echo "$NAME: database and $ENV created"
fi
sudo -n install -d -m 750 -o 1000 -g 1000 /var/lib/private/$NAME /var/lib/private/$NAME/private-cards
BOX
echo "$NAME: box side in place; deploy it from Coolify"
