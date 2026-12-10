#!/usr/bin/env bash
# Runs every database rule check in supabase/tests against a database.
#
#   bash scripts/run-sql-tests.sh            # the LOCAL database (pnpm exec supabase start)
#   DB_URL=postgresql://… bash scripts/run-sql-tests.sh
#
# Each file makes its own test rows inside a transaction and rolls it back, so
# it is safe on a database that holds data. Any failed check fails the run.
set -uo pipefail

DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:55422/postgres}"
# The tool's "today" is El Gouna's (schedule_today); the checks write
# current_date. On a UTC clock the two differ between El Gouna's midnight and
# UTC's, and checks failed for those two hours. Run them on El Gouna's clock.
export PGTZ="${PGTZ:-Africa/Cairo}"
total=0
failed=0
for file in supabase/tests/*.test.sql; do
  out=$(psql "$DB_URL" -v ON_ERROR_STOP=1 -f "$file" 2>&1)
  ok=$(printf '%s\n' "$out" | grep -c 'NOTICE:  ok ')
  total=$((total + ok))
  if printf '%s\n' "$out" | grep -qE 'FAILED|ERROR'; then
    failed=$((failed + 1))
    echo "FAILED  $(basename "$file")"
    printf '%s\n' "$out" | grep -E 'FAILED|ERROR' | head -5
  else
    echo "ok      $(basename "$file")  ($ok checks)"
  fi
done
echo "$total checks passed; $failed file(s) failed."
[ "$failed" -eq 0 ]
