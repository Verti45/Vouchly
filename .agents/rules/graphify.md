---
alwaysApply: true
---
# Graphify Rule

For codebase or architecture questions, when `graphify-out/graph.json` exists:
- Use the graph MCP tools if connected; otherwise run `graphify query` / `graphify path` / `graphify explain` first.
- Read `GRAPH_REPORT.md` only for broad reviews.
- After code changes, run `graphify update .`.
- Note: `graphify` is currently not installed on this machine; install it before using these commands.
