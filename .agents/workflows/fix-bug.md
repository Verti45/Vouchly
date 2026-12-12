---
description: Diagnose a bug, report root cause before editing, and apply the smallest fix.
---
# /fix-bug

1. Read `memory/index.md`, `memory/gotchas.md`, and only the notes relevant to the bug.
2. For `where-is-X` and `what-depends-on-Y`, use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`).
3. If `.agents/skills/karpathy-guidelines/` exists, follow it: state assumptions, define a verifiable success check first, and change only lines that trace to the request.
4. Find the root cause and **tell the user before changing anything**.
5. Apply the smallest possible fix.
6. If a missing or wrong note caused or prolonged the bug, add it to `memory/gotchas.md`.
7. End by updating affected notes, adding a `memory/log.md` entry, and running `graphify update .` (if `graphify` is missing, say so and install nothing).
