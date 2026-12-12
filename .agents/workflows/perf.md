---
description: Evidence-based performance trace and optimization plan before any approved fix.
---
# /perf

1. Read `memory/index.md` and open only the notes relevant to the hot path.
2. Trace the hot path with `graphify path` / `graphify explain` (or graph MCP tools if connected).
3. Check for:
   - Prisma `include`s and N+1 queries
   - Unbounded list queries
   - Missing indexes
   - `invalidateCache` fan-out
   - Blocking calls on request paths
   - Missing `fetch` timeouts
   - Re-render hotspots
4. Present evidence over guesses and a before-and-after plan. **Change code only after the user approves a specific fix.**
5. If a fix is approved and applied, end by updating affected notes, adding a `memory/log.md` entry, and running `graphify update .` (if `graphify` is missing, say so and install nothing).
