---
description: Behavior-preserving refactor, one small step at a time with invariant checks.
---
# /refactor

1. Read `memory/index.md` and open only the notes relevant to the target code.
2. For `where-is-X` and `what-depends-on-Y`, use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`).
3. If `.agents/skills/karpathy-guidelines/` exists, follow it: state assumptions, define a verifiable success check first, and change only lines that trace to the request.
4. List the behavior that must not change and the checks that prove it (propose minimal checks if none exist).
5. Apply **one small step at a time** with a diff each; stop if anything fails. No feature changes or public API renames without user approval.
6. End by updating affected notes, adding a `memory/log.md` entry, and running `graphify update .` (if `graphify` is missing, say so and install nothing).
