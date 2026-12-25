#!/usr/bin/env bash
# Runs the account server's store tests on Postgres too. Without a test database they only use SQLite.
set -euo pipefail

if [ $# -gt 0 ]; then
  cat <<'HELP'
Usage: run-the-store-tests-on-a-throwaway-postgres.sh

Starts an empty Postgres in a temporary folder, runs the tests of server/internal/store on it and on SQLite, and
removes it again. It has no network port, so it does not get in the way of a Postgres that already runs.
Needs Go and the Postgres server programs (initdb and pg_ctl). As root it uses the account "postgres".
HELP
  [ "$1" = -h ] || [ "$1" = --help ] || exit 2
  exit 0
fi

bin=$(dirname "$(command -v initdb || ls -d /usr/lib/postgresql/*/bin/initdb 2>/dev/null | sort -V | tail -n 1)")
if [ ! -x "$bin/initdb" ]; then
  echo "Cannot find initdb. Install the Postgres server first (Debian and Ubuntu: apt-get install postgresql)." >&2
  exit 2
fi

# Postgres refuses to run as root.
as_owner() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "cd / && $1"; else bash -c "$1"; fi; }

folder=$(as_owner 'mktemp -d "${TMPDIR:-/tmp}/lifeos-postgres.XXXXXX"')
trap 'as_owner "$bin/pg_ctl -D $folder/data -m immediate stop >/dev/null 2>&1; rm -rf $folder"' EXIT
if ! as_owner "$bin/initdb -D $folder/data -U postgres -A trust --no-sync >$folder/log 2>&1 &&
  $bin/pg_ctl -D $folder/data -w -l $folder/log -o \"-c listen_addresses= -k $folder\" start >/dev/null"; then
  cat "$folder/log" >&2
  exit 1
fi

cd "$(dirname "$0")/../../server"
LIFEOS_TEST_PG_DSN="postgres://postgres@/postgres?host=$folder" go test -count=1 ./internal/store
