---
description: Urgent production fix with root cause first, minimal scope, and rollback/risk statement.
---
# /hotfix

1. Read `memory/index.md` and open only the notes relevant to the incident.
2. For `where-is-X` and `what-depends-on-Y`, use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`).
3. If `.agents/skills/karpathy-guidelines/` exists, follow it: state assumptions, define a verifiable success check first, and change only lines that trace to the request.
4. Identify the root cause and **tell the user before changing anything**.
5. Apply the smallest possible fix—**no schema, migration, dependency, or refactor changes**.
6. State the rollback step and the risk to logged-in users, realtime sockets, Redis, and background jobs.
7. End by updating affected notes, adding a `memory/log.md` entry marked `HOTFIX` with follow-ups for the proper fix, and running `graphify update .` (if `graphify` is missing, say so and install nothing).
