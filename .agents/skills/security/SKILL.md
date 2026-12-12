---
name: security
description: OWASP Top 10 2021 and performance audit rules for /security and /security fix.
---
# Security Audit Skill

- **Scope**: `server/src` and `frontend/src` (or optional scopes: `backend`, `frontend`, `performance`).
- **Report-only by default**:
  - Check global middleware before claiming "no auth".
  - Redact all secrets.
  - Every finding must include: `file:line`, the code pattern, the OWASP/performance category, status (`found` / `proposed fix` / `fixed and verified`), and a fix-risk rating (`none` / `low` / `needs-approval`) with what could break.
  - Write reports to `memory/security/reports/audit-YYYY-MM-DD.md` and update `memory/security/protection.md` (keep under 40 lines).
- **`/security fix` mode**:
  - Apply only additive, reversible, no-behavior-change fixes, one at a time, after user confirmation.
  - Run type check, lint, and tests after each fix.
  - Never make auth, password, CORS, session, rate-limit, role, schema, or dependency changes, and never touch the database.
