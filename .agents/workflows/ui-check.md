---
description: Report-only UI, contrast, theme-token, and focus-state review across light, dark, and system modes.
---
# /ui-check

1. Read `memory/index.md` and open only the notes relevant to the named pages.
2. For `where-is-X` and `what-depends-on-Y`, use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`).
3. Report only (change no code). Review the named pages in light, dark, and system mode and in each theme preset for:
   - Color tokens instead of hardcoded hex
   - Body text contrast >= 4.5:1
   - Borders and large text contrast >= 3:1
   - Visible focus states
   - No color-only status indicators
4. If `.agents/skills/ui-ux-pro-max/` is installed, use it for its UX guidelines checklist (read-only).
5. Cite `file:line` for every finding.
