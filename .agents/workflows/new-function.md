---
description: Add a single function, endpoint, or component (use /new-feature if multi-module).
---
# /new-function

1. Read `memory/index.md` and open only the notes relevant to the task.
2. Use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`) to find where it belongs and similar code to reuse. If the change spans several modules, stop and tell the user to use `/new-feature`.
3. If `.agents/skills/karpathy-guidelines/` exists, follow it: state assumptions, define a verifiable success check first, and change only lines that trace to the request.
4. Present a short plan with assumptions and how you will verify it, then **wait for user approval**.
5. Make the smallest change and run type check, lint, and relevant tests.
6. End by updating affected notes, adding a `memory/log.md` entry, and running `graphify update .` (if `graphify` is missing, say so and install nothing).
