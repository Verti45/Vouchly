---
description: OWASP Top 10 2021 + performance audit (report-only by default; /security fix for safe additive fixes).
---
# /security

1. Read `memory/index.md` and open only relevant notes (including `memory/security/protection.md` if it exists).
2. For `where-is-X` and `what-depends-on-Y`, use `graphify` (graph MCP tools if connected, otherwise `graphify query / path / explain`).
3. Audit `server/src` and `frontend/src` (or the requested scope: `backend`, `frontend`, `performance`) for OWASP Top 10 2021 and performance issues.
4. Check global middleware before claiming "no auth". Redact all secrets.
5. Every finding must include: `file:line`, the code pattern, the OWASP/performance category, status (`found` / `proposed fix` / `fixed and verified`), and a fix-risk rating (`none` / `low` / `needs-approval`) with what could break.
6. Write the report to `memory/security/reports/audit-YYYY-MM-DD.md` and update `memory/security/protection.md` (keep under 40 lines).
7. **For `/security fix`**: apply only additive, reversible, no-behavior-change fixes, one at a time, after user confirmation, running type check, lint, and tests after each. Never make auth, password, CORS, session, rate-limit, role, schema, or dependency changes, and never touch the database. End with updating affected notes, adding a `memory/log.md` entry, and running `graphify update .`.
