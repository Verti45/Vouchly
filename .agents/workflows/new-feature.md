---
description: Plan and implement a multi-module feature after user approval.
---
# /new-feature

1. Read `memory/index.md` and open only the notes relevant to the task (including `memory/gotchas.md`).
2. For `where-is-X` and `what-depends-on-Y`, use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`).
3. If `.agents/skills/karpathy-guidelines/` exists, follow it: state assumptions, define a verifiable success check first, and plan only changes that trace to the request.
4. Present a plan first (affected files, assumptions, relevant notes, and verification steps) and **wait for user approval** before editing any code.
5. Implement the approved plan, following `memory/gotchas.md`.
6. End by updating affected notes, adding a `memory/log.md` entry, and running `graphify update .` (if `graphify` is missing, say so and install nothing).
