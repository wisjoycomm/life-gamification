# Run the store tests on a throwaway Postgres

The server runs on SQLite or Postgres, and each has its own migrations. `go test ./...` only uses SQLite, so an
error in the Postgres ones stays hidden.

1. Run this from the repo root. It takes about two seconds and needs no running Postgres, only its programs.
   ```bash
   .tools/test-the-account-server/run-the-store-tests-on-a-throwaway-postgres.sh
   ```
   It ends with `ok`, or prints the failed test. The name of a test ends in the database: `TestRaids/postgres`.
2. `initdb` missing: install the package `postgresql`.
3. "Permission denied" as root: the account `postgres` cannot reach the temporary folder. Name one it can reach in `TMPDIR`.
