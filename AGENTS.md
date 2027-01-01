---
description: Mandatory engineering standards, execution path, and priority order for all Redivio ERP updates across Architecture, Security, Scalability, Integration, Testing, and Maintenance.
---

# Redivio ERP — Engineering Standards & Update Execution Path

Every feature, bug fix, UI change, or refactor in `redivio_core` MUST follow the 6 engineering pillars below in strict priority order. Do not skip gates when shipping updates.

---

## Priority Order & Execution Lifecycle

Every update must pass through these gates in order:

1. **Design Gate (Architecture + Security + Scalability)** — Define data flow, multi-tenant (`opco`) boundaries, accounting/stock invariants, permissions, and query cost before writing code.
2. **Build Gate (Integration + Clean Code)** — Keep cross-module contracts (Inventory ↔ Sales ↔ Procurement ↔ POS ↔ Finance ↔ E-Commerce ↔ Contracting) consistent and idempotent.
3. **Verification Gate (Testing)** — Validate syntax, CSS build, migrations, and automated regression tests (`apps.core.tests_critical_paths`) before deployment.
4. **Release Gate (Maintenance)** — Keep version bumps, clean commits, zero dead code, and clear rollback/server commands.

---

## 1. Architecture (Priority 1)

- **Multi-Tenant (`OpCo`) Isolation**: Every domain model, queryset, ViewSet, report, and number sequence MUST be scoped to the active `opco` via `apps/core/mixins.py` (`get_active_opco` / `_get_opco_id`). Never leak records or document sequences across companies.
- **Modular Boundaries & Single Source of Truth**:
  - Business logic and accounting/inventory posting rules belong in backend services/serializers/views — never trust client-calculated totals, prices, discounts, or statuses.
  - Double-entry GL integrity: every posted journal entry MUST balance (`Sum(debit) == Sum(credit)`) and link cleanly to its source document; cancellations/deletions must reverse or clean up GL entries cleanly.
  - Stock integrity: deliveries, receipts, transfers, returns, scraps, and POS sales/refunds must update stock atomically (`transaction.atomic()`) and respect quantity bounds.
- **One UI (the Classic UI was removed)**:
  - All Calmer Design System styles MUST stay strictly scoped under `html.ui-brand` (`redivio_project/static/css/redivio_cozy.css`).
  - Soft green, yellow and red mean health only and always sit beside a word. Icons are one blue, without a box. Every page opens with its overview figures.
  - Keep transaction forms (SO, PO, Invoices, Stock Moves) visually consistent in layout, tabs, numeric inputs, and color tokens (`--rv-*`).
- **Safe Migrations**: Never edit already-applied migrations destructively; for SQLite/PostgreSQL schema changes, verify column preservation and write idempotent data backfills when needed.

---

## 2. Security (Priority 2)

- **Zero Trust on Client Payloads**: Always validate quantities (`> 0`), prices (`>= 0`), VAT bounds, dates, state transitions (e.g., block receiving Draft PO, block cancelling Delivered SO, block paying closed POS shifts), and approval thresholds (e.g., POS manual discount > 15% requires manager approval) on the server.
- **Authentication, Authorization & RBAC**: Enforce DRF authentication and OpCo/role permissions on every API endpoint. Validate email/password strength on user creation and prevent browser autofill leaks on sensitive modals.
- **XSS & Injection Prevention**:
  - Never inject untrusted strings via `innerHTML` (use `textContent` or Vue escaped bindings `{{ }}`).
  - Always use Django ORM parameterized queries; never concatenate user input into raw SQL.
- **Secrets & Error Hygiene**: Never hardcode API keys, OAuth secrets, or credentials in code or git commits (use `.env` / environment variables). Never expose raw tracebacks or internal keys in user-facing API responses.

---

## 3. Scalability (Priority 3)

- **Query Efficiency (Prevent N+1)**: Use `select_related()` and `prefetch_related()` on list views, reports, and serializers. Use database-level `annotate()` / `aggregate()` instead of Python loops over large querysets.
- **Database Readiness**: Write ORM queries and migrations compatible with both SQLite (dev/PythonAnywhere) and PostgreSQL (production VPS). Add database indexes on frequently filtered foreign keys and status/date/opco fields (`opco`, `status`, `created_at`, `sku`).
- **Pagination & Payload Size**: Paginate large lists and avoid returning unbounded nested payloads in list endpoints.
- **Frontend & Asset Performance**: Compile Tailwind via `npm run build:css` (`--minify`) and use cache-busting query params (`?v=...`) on static assets in `templates/base.html` and `templates/index.html`. Support offline-resilient queues (e.g., POS offline queue) where network interruptions affect operations.

---

## 4. Integration (Priority 4)

- **Cross-Module Contracts**:
  - **Sales / Procurement ↔ Inventory ↔ Finance**: Confirming/delivering/receiving/invoicing/returning must keep document status, stock levels, AR/AP balances, VAT accounts, and COGS synchronized.
  - **POS ↔ Inventory & Finance**: Shift opening/cash-in/cash-out/split payments/refunds/closing must reconcile drawer expected cash against GL till/bank/receivable accounts.
  - **External APIs (ETA E-Invoice v1.0, E-Commerce Channels, WhatsApp, CSV Bank Statements)**: Keep external payloads versioned, validate schema before submission, log sync results, and handle network/auth failures gracefully without corrupting local ERP state.
- **API Consistency**: Preserve backward-compatible DRF JSON field names and HTTP status codes (`400` for validation/in-use delete blocks, `403` for permission denials, `404` for cross-OpCo/missing objects).

---

## 5. Testing (Priority 5)

- **Mandatory Regression Coverage**: Every bug fix or new feature MUST add or update a test in `apps/core/tests_critical_paths.py` (or the relevant app test module) covering both the happy path and edge/invalid cases.
- **Pre-Push Verification Checklist**:
  1. JS syntax check: `node --check` on every modified `.js` file.
  2. CSS build: `npm run build:css` whenever templates or CSS change.
  3. Django checks & tests (on server/Python environment): `python manage.py check`, `python manage.py migrate`, and `python manage.py test apps.core.tests_critical_paths --verbosity=2`.
- **No Unverified Claims**: Never declare a fix complete without verifying syntax/build locally and providing the exact server verification command when Python runs remotely.

---

## 6. Maintenance (Priority 6)

- **Clean Version Control**:
  - Stage explicit file paths only (`git add <files>`); NEVER run `git add -A` or commit `node_modules/`, `.env`, or temporary scratch files.
  - Use clear, scoped Conventional Commits (`fix(pos): ...`, `feat(accounting): ...`, `refactor(ui): ...`).
- **Observability & Diagnostics**: Use structured logging/audit trails for critical financial, stock, and external integration actions; return clear, actionable bilingual-friendly error messages.
- **Documentation & Hygiene**: Keep `DEVELOPER_GUIDE.md` / `DEVELOPER_GUIDE.html`, breadcrumbs (`router.js`), and cache versions (`?v=...`) up to date; remove dead code and temporary workarounds promptly.
