#!/usr/bin/env bash
# One-time import of the Replit app's data into this server.
#
#   script/import-replit.sh --db-url 'postgresql://...'   # copy Replit production DB directly
#   script/import-replit.sh --db-dump backup.dump          # or restore a pg_dump -Fc file
#   script/import-replit.sh --objects knock-objects.tar.gz # restore uploaded files
#
# The local database is backed up first, then fully REPLACED by the Replit data.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a

DATA_DIR="$HOME/srv/knock-social-calendar-data"
BACKUPS="$DATA_DIR/backups"
mkdir -p "$BACKUPS"
TS=$(date +%Y%m%d-%H%M%S)
DB_URL="" DB_DUMP="" OBJECTS=""

while [ $# -gt 0 ]; do
  case "$1" in
    --db-url) DB_URL="$2"; shift 2 ;;
    --db-dump) DB_DUMP="$2"; shift 2 ;;
    --objects) OBJECTS="$2"; shift 2 ;;
    *) echo "unknown arg: $1" >&2; exit 2 ;;
  esac
done

if [ -n "$DB_URL" ]; then
  DB_DUMP="$BACKUPS/replit-prod-$TS.dump"
  echo "==> Dumping Replit database -> $DB_DUMP"
  pg_dump -Fc --no-owner --no-privileges -n public "$DB_URL" -f "$DB_DUMP"
fi

if [ -n "$DB_DUMP" ]; then
  echo "==> Backing up current local database"
  pg_dump -Fc "$DATABASE_URL" -f "$BACKUPS/local-before-import-$TS.dump"

  echo "==> Replacing local public schema with the Replit data"
  # Skip objects a non-superuser can't (or needn't) create; the schema itself is recreated below.
  LIST=$(mktemp)
  pg_restore -l "$DB_DUMP" | grep -vE ' SCHEMA - public | EXTENSION | PUBLICATION | EVENT TRIGGER | DEFAULT ACL ' > "$LIST"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
  pg_restore --no-owner --no-privileges --single-transaction --exit-on-error -L "$LIST" -d "$DATABASE_URL" "$DB_DUMP"
  rm -f "$LIST"

  echo "==> Row counts"
  for t in $(psql "$DATABASE_URL" -At -c "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1"); do
    echo "  $t: $(psql "$DATABASE_URL" -At -c "SELECT count(*) FROM \"$t\"")"
  done
fi

if [ -n "$OBJECTS" ]; then
  echo "==> Restoring uploaded files from $OBJECTS"
  TMP=$(mktemp -d)
  tar xzf "$OBJECTS" -C "$TMP"
  node script/import-replit-objects.mjs "$TMP/knock-objects"
  rm -rf "$TMP"
fi

echo "==> Done"
