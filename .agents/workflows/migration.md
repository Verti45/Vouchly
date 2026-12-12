---
description: Plan backward-compatible Prisma schema changes, SQL, and rollback without running any DB migration.
---
# /migration

1. Read `memory/index.md` and open only the notes relevant to the schema change.
2. For `where-is-X` and `what-depends-on-Y`, use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`).
3. Produce a backward-compatible plan (add, migrate, then remove), the migration SQL, a rollback plan, and the impact on running sessions and jobs.
4. **Never run any migration against any database**; the user runs it themselves. Stop after producing the plan and files.
