---
name: test-the-account-server
description: Jobs that test the Go account server in server/ beyond `go test ./...`, such as running the store tests on Postgres. Use after you changed a migration or SQL in server/.
---

Open a job file only when you do that job.

| When | Job |
|---|---|
| You changed a migration or a query in `server/internal/store/` | [`jobs/run-the-store-tests-on-a-throwaway-postgres.md`](jobs/run-the-store-tests-on-a-throwaway-postgres.md) |
