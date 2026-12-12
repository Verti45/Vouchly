---
description: Report-only diff review for traceability, secrets, auth/validation, timeouts, theme contrast, and stale notes.
---
# /review

1. Read `memory/index.md` and open only the notes relevant to the diff.
2. For `where-is-X` and `what-depends-on-Y`, use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`).
3. If no diff was provided, ask the user to run `git diff > tmp/review.patch` (and `git diff --stat`) and read `tmp/review.patch`.
4. Report only (change no code). Check for:
   - Changes that do not trace to the request
   - Secrets in the diff
   - Missing validation or auth on new routes
   - Outbound calls without timeouts
   - UI that breaks in light or dark mode
   - `memory/` notes needing updates
5. List findings with `file:line`, severity, and a suggested fix.
