# NeoFragrances — Project Backlog

## 1. Project overview

Master backlog for the rebuild. Covers both repositories:

- `neofragrances-frontend` — static storefront + admin portal (Netlify).
- `neofragrances-server` — Express 5 API + MariaDB/TiDB (Render, TiDB Cloud). This file lives here.

**Last updated: 2026-11-21.** Built from the read-only project audit of 14 November 2026 and updated since
as work landed (most recently the storefront roadmap R9–R11 entries on 2026-11-15, and R3 / P1.19 review integrity with migration 010 on 2026-11-16). Every status
below cites its evidence (commit, file:line, test name and result, or database query). Where the
evidence was not sufficient, the task says **NEEDS VERIFICATION** rather than guessing. The previous version
of this file (last edited 2026-10-02, commit `4cc0ef6`) is summarised in the archive at the end.

---

## 2. Current deployment position

| | Frontend | Backend |
|---|---|---|
| **Rebuild (all work below)** | `rebuild` remote, branch `feature/neofragrances-project-baseline` @ `8234289` (2026-11-14) | `rebuild` remote, branch `feature/neofragrances-project-baseline` @ `660176a` (2026-11-14) |
| **Production (what Netlify / Render deploy)** | `origin/main` @ `d673a6c` (2026-09-30) | `origin/main` @ `ec3f18b` (2026-09-30) |
| Rebuild commits not on `origin/main` | 8 | 15 |
| Remotes | `origin` = github.com/Ambitiousn9/neofragrances-frontend · `rebuild` = github.com/Ambitiousn9/NeoFragrances-frontend-rebuild- | `origin` = github.com/Ambitiousn9/neofragrances-server · `rebuild` = github.com/Ambitiousn9/Neofragrances-Backend- |

- **Production has none of the rebuild work** and only **migration 001** (see the ledger, section 5).
- There is **no staging environment**.
- There is no `netlify.toml` or `render.yaml` in either repository, so hosting settings live only in the
  Netlify and Render dashboards.
- Local development runs against MariaDB on `127.0.0.1:3308`. The old XAMPP datadir on 3306 is frozen and must never be started.
  Procedure: `C:\Users\Ambitous\NeoFragrances-DB-Validation\RUNBOOK-LOCAL-DEV-3308.md` (outside both repos).
- **Local email:** email verification works locally, but **no real email is delivered**.
  - `.env` has `DEV_EMAIL_LOG=true` and SendGrid is not configured locally, so verification and reset links
    are printed to the API console (`mailer.js:34–66`; the API logs "DEV_EMAIL_LOG is ON: verification/reset
    links are printed to this console, not emailed.").
  - `DEV_EMAIL_LOG` is ignored in production, which needs SendGrid configured (P7.2). Owner-confirmed 2026-11-14.

---

## 3. Status and environment definitions

**Task status** (exactly one per task):

| Status | Meaning |
|---|---|
| **COMPLETE** | Implemented and supported by verification evidence. |
| **PARTIALLY COMPLETE** | Some work exists, but requirements remain. |
| **IN PROGRESS** | Actively being worked on now. |
| **NOT STARTED** | No implementation evidence. |
| **BLOCKED** | Cannot proceed because of a named dependency. |
| **NEEDS VERIFICATION** | Implementation may exist, but the evidence is insufficient. |

**Environment** (where the work exists — always stated next to COMPLETE):

| Environment | Meaning |
|---|---|
| **Local** | Implemented and verified on the development machine; pushed to the `rebuild` remotes at most. |
| **Staging** | Deployed to and verified on a staging environment. *(None exists yet.)* |
| **Production** | Deployed to and verified on the live Netlify / Render / TiDB services. |

A task marked **COMPLETE (Local)** is **not** production-ready. Nothing in this backlog is COMPLETE
(Staging) or COMPLETE (Production) except migration 001 and the original pre-rebuild site.

---

## 4. Roadmap — the original nine phases

Task format: **ID — Title** · *Status (Environment)*, then Required / Exists / Remains / Evidence /
Dependencies & risks / Next action.

### Phase 0 — Preserve and stabilise
*Objective: make sure no work or data can be lost, and that the local environment is safe to use.*

**P0.1 — Commit and push all rebuild work** · *COMPLETE (Local → `rebuild` remotes)*
- Required: every change committed and on GitHub, without touching `origin`.
- Exists: both working trees clean; both `rebuild` remotes at the commits in section 2.
- Remains: nothing for preservation. Getting this work to production is P6.6.
- Evidence: frontend `8234289`, backend `660176a`; `origin/main` unchanged (`d673a6c`, `ec3f18b`).
- Dependencies & risks: none.
- Next action: none.

**P0.2 — Preservation copies, git bundles and database backups** · *COMPLETE (Local — same disk)*
- Required: verified copies of both repositories and of the 3306 and 3308 datadirs, plus logical dumps that
  restore correctly.
- Exists:
  - working-tree copies (0B-1) and full-history git bundles (0B-1B), in `C:\Users\Ambitous\NeoFragrances-Repo-Preservation\`;
  - cold copies of the 3308 and 3306 datadirs (0B-4, 0B-5), plus 3308 logical dumps (0B-8) that were
    restore-tested into a scratch instance (0B-8b), all in `C:\Users\Ambitous\NeoFragrances-DB-Backups\`.
- Remains: nothing for the copies themselves. **All of them are on the single C: drive** (see P0.3).
- Evidence: manifests and SHA-256 files in each folder, all hashes verified; restore-test re-dumps identical.
- Dependencies & risks: a single-disk failure loses every copy.
- Next action: P0.3.

**P0.3 — Off-machine copy of the database backups** · *NOT STARTED*
- Required: a copy of the database backup folders somewhere other than this PC's only disk, verified by hash
  at the destination.
- Exists:
  - code is off-machine (GitHub). Database backups are not;
  - **the set to copy is current and verified (2026-11-14):**
    - **fresh logical dump** `C:\Users\Ambitous\NeoFragrances-DB-Backups\dump-3308-20261114-131835\`, taken
      read-only against the running 3308 with the same method as 0B-8 (one `mysqldump --single-transaction`
      per database, Gate A options). 8 databases; each exit code 0, empty stderr, completion trailer present,
      `CREATE TABLE` count equal to the live table count. `MANIFEST-sha256.txt` and `CHECKSUMS.txt` verify.
      Compared with the 2026-11-13 dump: `neofragrances` changed only in users, email_verifications, addresses,
      orders, order_items and products (the day's activity, including order #527); `nf_test_phase1_20261029`
      changed only in 13 auto-increment counters; the other 6 databases are identical;
    - **restore test: PASS** (13:58–14:03), into a fresh scratch MariaDB 10.4.32 on 127.0.0.1:3307 (new
      `mysql_install_db` datadir, pinned launcher, identity gate first). 8/8 databases restored with their
      original character sets (exit code 0, empty stderr). Re-dumps are **identical** to the dump files.
      21 foreign keys per NeoFragrances database. Catalogue 169 / 166 active / stock 2611 / 32 scent families;
      order #527 present. All `neofragrances` tables match live 3308 in row count and checksum. Clean shutdown;
      dump set unchanged; frozen 3306 untouched. `RESTORE-TEST-RESULT.txt` is in the dump folder;
  - **scope chosen by the owner:** backups only, about 246 MB plus the fresh dump: `NeoFragrances-DB-Backups`,
    `NeoFragrances-Repo-Preservation`, `NeoFragrances-Server-Backups`, `NeoFragrances-Frontend-Backups`
    (not the 1.4 GB `NeoFragrances-DB-Validation` evidence folder).
- Remains: choose a destination; copy; verify every file's SHA-256 at the destination.
- Evidence:
  - drive check (2026-11-14): the only disk is the internal TOSHIBA MQ04ABF100 (`C:`, 931 GB, 201 GB free);
    no removable or network drive attached. A OneDrive folder exists, but copying there uploads to a cloud service;
    the owner chose to **wait** rather than use it;
  - dump: `dump-3308-20261114-131835\DUMP-INFO.txt`, `MANIFEST-sha256.txt`;
  - restore test: `C:\Users\Ambitous\NeoFragrances-DB-Validation\rt3307-20261114-135810\evidence\`
    (run log, restore log, re-dump comparison, FK counts, scratch log; `EVIDENCE-SHA256.txt` verifies).
    A first attempt (`rt3307-20261114-135346`) stopped at the empty default `test` database of the fresh
    datadir and was shut down cleanly; it is kept and marked as superseded.
- Dependencies & risks: owner chooses the destination (decision D7, section 7). The backups include personal
  data and password hashes, so the destination must be private. Until copied, a single-disk failure loses every
  backup (B2).
- Next action: owner connects a private destination (e.g. a USB drive) and gives its drive letter; then copy the
  chosen scope and verify every file by SHA-256 there.

**P0.4 — Protect the frozen 3306 database** · *COMPLETE (Local)*
- Required: the damaged XAMPP datadir on 3306 must never be started again.
- Exists:
  - the XAMPP Control Panel's MySQL module is disabled (0B-10, `xampp-control.ini` hash `fd2f3877…`);
  - the runbook forbids starting 3306, `mysql_start.bat`, aria repair and `innodb_force_recovery`.
- Remains: discipline. On 2026-11-14 the XAMPP panel was opened (MySQL not started), and a guarded test
  run correctly refused to start until it was quit from the tray.
- Evidence: 0B-10; every guarded run since reports "frozen 3306 datadir files written: 0 of 273".
- Dependencies & risks: the panel minimises to the tray when closed, so it must be **quit**.
- Next action: keep the runbook rule.

**P0.5 — Local database on 3308 and the start/stop runbook** · *COMPLETE (Local)*
- Required: one documented, safe way to start, verify and stop the local database and API.
- Exists:
  - backend `.env` has `DB_PORT=3308` (0B-9);
  - `RUNBOOK-LOCAL-DEV-3308.md` (pinned launcher hashes, identity checks, clean shutdown).
- Remains: move or copy the runbook into the backend repo (P6.4).
- Evidence: 0B-9, 0B-11; every guarded run on 2026-11-14 started and stopped 3308 cleanly.
- Dependencies & risks: the runbook lives outside the repos.
- Next action: P6.4.

**P0.6 — Local LAN / iPhone development access** · *PARTIALLY COMPLETE (Local)*
- Required: the site, opened from another device on the same network (e.g. `http://172.20.10.3:5500`),
  loads products and offers.
- Exists:
  - the frontend routes private-LAN hosts to `http://<LAN-IP>:5000` (`js/main.js:29–40`, commit `b583c9c`);
  - runbook §2.7 documents starting the API with `CORS_ORIGINS='http://<LAN-IP>:5500'`;
  - **the API is currently running with the LAN origin allowed** (restarted 2026-11-14 09:19, after the diagnosis).
- Remains:
  - confirm in a browser, on the laptop and on the iPhone, that products and offers display (the API side is
    verified; the page-level check has not been recorded);
  - the API must be restarted with `CORS_ORIGINS` in each new session, and the LAN IP changes with the network;
  - verification and password-reset email links still use `FRONTEND_URL` (127.0.0.1), so on a phone they open
    the wrong address. (Paystack checkout on a phone now returns to the LAN address: QA-001 fixed in `77c3e8b`
    and verified with order #527; see P2.6.)
- Evidence:
  - diagnosis (2026-11-14 morning): the CORS allowlist (`server.js:58–74`) is `CORS_ORIGINS` + `FRONTEND_URL`
    + `http://127.0.0.1:5500` and `http://localhost:5500` outside production. The API then running answered
    `Origin: http://172.20.10.3:5500` with 200 but no `Access-Control-Allow-Origin`.
  - **latest confirmed check (2026-11-14 11:43, read-only):**
    - the API process started at 09:19:21;
    - `GET /api/health` → 200 `{"status":"ok","database":"ok"}` on both `127.0.0.1:5000` and `172.20.10.3:5000`;
    - `Origin: http://172.20.10.3:5500` and `http://127.0.0.1:5500` both receive `Access-Control-Allow-Origin`;
      `http://evil.example` does not;
    - the API holds 6 connections to 3308 and none to 3306.
- Dependencies & risks: never widen CORS to `*`; the setting is per session unless added to `.env`.
- Next action: browser check on laptop and iPhone. Optionally add a `CORS_ORIGINS` line to `.env` (owner decision).

### Phase 1 — Backend security and reliability
*Objective: close the security and correctness gaps found by the audits before anything is deployed.*

**P1.1 — G-1: password change/reset ends existing sessions** · *COMPLETE (Local)*
- Required: changing or resetting a password invalidates every other token for that account.
- Exists:
  - `/api/me/password` and `/api/reset-password` bump `token_version` in a locked transaction and seed the account cache;
  - a reset link is single-use;
  - the account page keeps its own session by adopting the new token.
- Remains: production needs migration 005 (`users.token_version`).
- Evidence: backend `77f01b4`, frontend `03262ee`. Tests: password-session-tests 33/33 (2026-11-13), account-api-tests
  50/50 and account-e2e 61/61 (guarded, 2026-11-13).
- Dependencies & risks: migration 005 in production.
- Next action: Phase 5.

**P1.2 — G-6 / G-7: startup configuration checks and JSON error responses** · *COMPLETE (Local)*
- Required:
  - refuse to start with an unsafe configuration;
  - never send HTML stack traces.
- Exists:
  - `config-check.js`:
    - `JWT_SECRET` is always required;
    - in production, `JWT_SECRET` must be 32+ characters, and `PAYMENT_SIGNING_SECRET` must be set, 32+ characters and different from it;
    - on Render, `NODE_ENV` must be `production`;
  - a final JSON error handler in `server.js`.
- Remains: the Render environment must satisfy these rules (P7.2).
- Evidence: `2751520`. Tests: startup-config-tests 46/46, platform-tests 19/19 (guarded, 2026-11-14),
  security-headers-tests 43/43.
- Dependencies & risks: a Render deploy without these variables will refuse to start (by design).
- Next action: P7.2.

**P1.3 — G-2: storefront security headers and CSP** · *PARTIALLY COMPLETE (Local)*
- Required: a strict CSP (hashed inline scripts, no `unsafe-inline` scripts) and security headers on every
  storefront page, without breaking the admin rule.
- Exists:
  - `_headers` has 50 exact storefront path rules plus asset rules; the `/admin/*` rule is unchanged;
  - inline handlers have been replaced by listeners;
  - the maintenance-page hash was updated for R4.
- Remains: **verification on Netlify** (it has only been verified locally).
- Evidence: frontend `bac4433`, `8234289`. Headless Edge: 50/50 paths, 0 CSP violations (local). Tests:
  storefront-security-headers-tests 34/34, admin-security-headers-tests 29/29.
- Dependencies & risks: Netlify deploy preview (P7.1). Any edit to an inline `<script>` changes its hash; the
  storefront test prints the new hash.
- Next action: P7.1.

**P1.4 — T08: two-decimal price and coupon validation** · *COMPLETE (Local)*
- Required: valid prices such as 289.15 are accepted (floating-point bug, audit E5).
- Exists: the shared `hasAtMost2dp` in `pricing.js`, used by the product, coupon and offer validators.
- Remains: nothing.
- Evidence: `e45479b`. Tests: money-validation-tests 11/11; admin-api-tests 112/112 (guarded, 2026-11-14).
- Dependencies & risks: none.
- Next action: none.

**P1.5 — CORS restriction (old backlog #3)** · *COMPLETE (Local)*
- Required: an explicit origin allowlist, never `*`.
- Exists: `server.js:53–74` (`CORS_ORIGINS`, `FRONTEND_URL`, dev origins only outside production).
- Remains: production must set `CORS_ORIGINS` and/or `FRONTEND_URL` to the Netlify origin (P7.2).
- Evidence: code; security-headers-tests I5/I6/I21 (CORS kept on success, refusal, 429).
- Dependencies & risks: a wrong production origin would block the whole storefront.
- Next action: P7.2.

**P1.6 — Rate limiting and API security headers (old backlog #4)** · *COMPLETE (Local)*
- Required: login and registration rate limits, plus API security headers.
- Exists: `rate-limit.js` (login Tier A/B, registration 10 per IP per hour, track-order, password change);
  `security-headers.js`.
- Remains: behaviour behind Render's proxy is unverified (P1.13).
- Evidence: `622ed9a`, `b5623b5`. Tests: auth-rate-limit-tests 51/51 (README date 2026-10-17; re-run 51/51
  on 2026-11-14), security-headers-tests 43/43.
- Dependencies & risks: limits are in memory per process (P1.13).
- Next action: P1.13 at staging.

**P1.7 — Payment hardening, webhook and payment-issue register** · *COMPLETE (Local)*
- Required:
  - server-side pricing;
  - verified amount, currency and reference;
  - one settlement path;
  - idempotency;
  - a durable record of payments that could not be settled.
- Exists:
  - `pricing.js` (integer pesewas);
  - HMAC-signed order snapshot;
  - `settlePayment()` shared by callback and webhook;
  - `GET_LOCK` plus the unique `payment_reference` (001);
  - `POST /api/payments/webhook` (HMAC-SHA512 over the raw body);
  - `payment-issues.js` plus admin page `admin/payment-issues.html`.
- Remains:
  - **the webhook is not registered with Paystack** (P7.3);
  - TiDB support for `GET_LOCK` is unverified (P5.2);
  - migration 009 is needed in production.
- Evidence: `c0240e9`, `4db3db6`. Tests: payment-reliability-tests 71/71 (2026-11-14), payment-issues-tests
  84/84.
- Dependencies & risks: P5.2, P7.3.
- Next action: Phase 5 and Phase 7.

**P1.8 — Delivery address required to start payment** · *COMPLETE (Local)*
- Required: `/api/payments/initialize` refuses a missing or invalid address before pricing or Paystack.
- Exists: 400 `ADDRESS_REQUIRED` / `INVALID_ADDRESS` (2026-10-30).
- Remains: `tests/README.md` still shows payment-tests at 68/68 (P2.4).
- Evidence: session notes record payment-tests 74/74 (guarded, 2026-10-30), and the DB-free suites
  passing after the change. The README row has not been updated.
- Dependencies & risks: none.
- Next action: P2.4.

**P1.9 — Maintenance mode (guard, admin configuration, public page)** · *COMPLETE (Local)*
- Required:
  - admin ON/OFF, progress 0–100 and a message, saved atomically;
  - a safe public status endpoint;
  - fail-open behaviour;
  - admin bypass, plus login, payment-verification and webhook exceptions.
- Exists:
  - `settings.js`, `POST /api/admin/maintenance`, `admin/maintenance.html`, `maintenance.html`;
  - Phase 2 fixes:
    - a mixed-case `/API/…` path no longer bypasses the guard;
    - `HEAD /api/health` is now bypassed (R3);
    - the maintenance page returns a redirected customer to their page when maintenance ends (R4).
- Remains: production needs migration 003; the new maintenance-page CSP hash must be verified on Netlify.
- Evidence: backend `1143177`, `afbbe8a`, `660176a`; frontend `8234289`. Tests:
  - maintenance-tests 85/85 (guarded, 2026-11-14);
  - maintenance-guard-tests 22/22;
  - frontend maintenance-page-tests 22/22;
  - admin-maintenance-tests 30/30;
  - R4 real-browser check under the real CSP 8/8 (scratch tool, local).
- Dependencies & risks: migration 003 (P5.1); P7.1.
- Next action: Phase 5.

**P1.10 — Token revocation and admin session controls (old backlog #5 item)** · *COMPLETE (Local)*
- Required: role changes and logouts take effect without waiting for token expiry.
- Exists:
  - `users.token_version` (migration 005), checked on every request;
  - admin tokens last 12 hours;
  - `POST /api/admin/logout` revokes the account's tokens;
  - `requireAdmin` re-reads the role from the database.
- Remains: migration 005 in production.
- Evidence: admin-session-tests 23/23; account-controls-tests 87/87 (guarded, 2026-11-13).
- Dependencies & risks: P5.1.
- Next action: Phase 5.

**P1.11 — G-8: normalise email at registration and login** · *COMPLETE (Local)*
- Required: emails trimmed and lower-cased consistently on every path.
- Exists:
  - `normalizeEmail()` (trim + lower-case) in register (new accounts are stored normalised), login, Google
    sign-in, resend verification and forgot password;
  - every users-by-email lookup uses `LOWER(email) = ?`, so accounts stored with capitals by older code still
    match whatever the column collation (production TiDB's is unverified);
  - a different capitalisation can no longer dodge the resend-verification or forgot-password cooldowns.
    No database rows were changed.
- Remains: nothing for P1.11.
- Evidence:
  - read-only duplicate check first (2026-11-14): `users.email` is UNIQUE, utf8mb4_general_ci; the working
    database has 3 accounts (2 stored with capitals) and 0 case or space duplicates; the test database has 0;
  - backend commits `43e3427` (the fix) and `406d9a1` (account-controls render waits), pushed to `rebuild`
    `feature/neofragrances-project-baseline` (2026-11-14);
  - new DB-free `tests/email-normalisation-tests.js` 18/18; mutation runs (no lower-casing, the old login SQL,
    storing the raw input) each fail it;
  - guarded on `nf_test_phase1_20261029` at 127.0.0.1:3308: auth-e2e 28/28, account-api 50/50, account-e2e 61/61,
    account-controls 87/87. The first account-controls run was 77/87: A68 read the admin customer page while it
    still showed its loading skeleton, and A69–A77 cascaded. An unchanged re-run passed 87/87, and `406d9a1` added
    render waits, after which it passed 87/87 again. The working database was identical before and after every run.
- Dependencies & risks: if production holds two accounts differing only in case, LOWER() lookups would match both;
  repeat the read-only duplicate check on production before release (part of P5.2).
- Next action: none locally; the production duplicate check with P5.2.

**P1.12 — G-9: raise the minimum password length** · *COMPLETE (Local)*
- Required: a minimum of 8 or more characters, applied the same way at registration, reset and change, on frontend and backend.
- Exists:
  - owner confirmed **8** (2026-11-14);
  - backend: one `MIN_PASSWORD_LENGTH = 8` used by register, reset and change. Registration also refuses a
    password that is not text (a number used to reach bcrypt and return 500);
  - frontend: register (`js/validation.js` + hint), reset (`js/password-reset.js`, `minlength` + hint) and
    change (`js/account.js`) all say and check 8;
  - login applies no minimum, so accounts whose passwords were set under the old 6-character rule still sign in.
    The new rule applies only when a password is set or changed.
- Remains: nothing for P1.12.
- Evidence:
  - backend `dfc6ccd` and frontend `d60f0ef`, pushed to `rebuild` `feature/neofragrances-project-baseline`
    (2026-11-14);
  - new DB-free backend `tests/password-minimum-tests.js` 17/17. It covers 7 refused and 8 accepted on all three
    routes, non-text refused before any query, and an old 6-character password still logging in. Three mutations
    each fail it;
  - new frontend `tests/password-minimum-tests.js` 14/14. It runs the real validation code in a vm, and four
    mutations each fail it;
  - guarded on `nf_test_phase1_20261029` at 127.0.0.1:3308: auth-e2e 30/30 (new 7-character checks 14c/14d in the form and the API),
    account-api 50/50, account-e2e 61/61 and account-controls 87/87. The first account-e2e run was 59/61 under
    load: checks 2/2b read the overview while it was still loading. An unchanged re-run passed 61/61. The working
    database was identical before and after;
  - all DB-free and frontend suites green; `_headers` CSP hashes unaffected (inline scripts unchanged).
- Dependencies & risks: none known. Existing short passwords are not forced to change; that would be a separate
  decision.
- Next action: none locally. Included in the P2.2 guarded pass of 2026-11-15 (auth-e2e 30/30, account-api 50/50,
  account-e2e 61/61, account-controls 87/87).

**P1.13 — G-4: rate limits and `trust proxy` behind Render** · *NEEDS VERIFICATION*
- Required: client IPs are read correctly behind Render's proxy; limits behave on the real host.
- Exists: `app.set("trust proxy", 1)` (`server.js:45`); in-memory limiters.
- Remains: verify the hop count on Render. Limits are not shared across instances.
- Evidence: none on Render (no staging).
- Dependencies & risks: P7.
- Next action: test on staging.

**P1.14 — G-5: account-status cache fails open when the database is down** · *NOT STARTED*
- Required: a deliberate, documented choice.
- Exists: `accounts.js` fails open (a revoked token may pass briefly during an outage).
- Remains: decide whether to accept and document, or fail closed for some routes.
- Evidence: audit G-5.
- Dependencies & risks: failing closed turns a database blip into an outage.
- Next action: owner decision.

**P1.15 — G-10: registration reveals whether an email has an account** · *NOT STARTED*
- Required: a deliberate choice about account enumeration.
- Exists: `/api/register` returns 409 "An account with this email already exists." (`server.js:340`).
- Remains: accept it, or make the response generic.
- Evidence: code reading, 2026-11-14.
- Dependencies & risks: a generic response worsens the experience for real users.
- Next action: owner decision.

**P1.16 — Offer expiry is evaluated by three different clocks** · *NOT STARTED*
- Required: one authority for whether an offer is live.
- Exists:
  - SQL `NOW()` in `/api/offers/active` (database clock);
  - `computeOfferStatus()` (`server.js:2877`, Node clock);
  - a browser re-filter in `js/main.js:148` (the customer's device clock).
- Remains: decide whether to remove the browser filter and trust the server's response.
- Evidence: found 2026-10-03; re-confirmed in code 2026-11-14.
- Dependencies & risks: a customer device with a wrong date sees stale or missing sale prices.
- Next action: owner decision, then a small fix.

**P1.17 — Production database reliability (old backlog #1)** · *NEEDS VERIFICATION*
- Required: understand the HTTP 500s that production database endpoints returned on 2026-10-01.
- Exists: they recovered without any change; the root cause is unconfirmed. `GET /api/health` (`SELECT 1`) exists.
- Remains: check Render logs and TiDB events, connection limits and spending limits; consider pool keep-alive and an uptime monitor.
- Evidence: old backlog #1.
- Dependencies & risks: access to the Render and TiDB consoles.
- Next action: inspect at staging or production readiness (P8.4).

**P1.18 — Order breakdown and delivery-address snapshot** · *NOT STARTED*
- Required: store subtotal, discount and shipping per order; snapshot the delivery address on the order.
- Exists: orders store only the total paid and reference live address rows (addresses used by orders are locked).
- Remains: decide whether it is needed for launch; then migrations.
- Evidence: old backlog #2 and 16c.
- Dependencies & risks: new migrations (010+); production data backfill.
- Next action: owner decision.

**P1.19 — Duplicate-review prevention and verified-purchase marking (storefront roadmap R3)** · *COMPLETE (Local)*
- Required: one review per customer per product; verified-purchase reviews marked; valid input only.
- Owner decisions (2026-11-16): a second review is refused and the customer edits theirs instead;
  comments at most 1,000 characters; migration 010 applied to the test and local working databases;
  cancelled orders do not make a verified purchase.
- Exists:
  - **migration 010** (`010_reviews_one_per_customer.sql`): UNIQUE (product_id, user_id) on `reviews`;
  - `POST /api/products/:id/reviews`: only a JSON whole number 1–5 is a rating (backend `81e8ab8`, found by the
    R8 suite); a second review by the same customer → 409 `REVIEW_EXISTS`, hidden reviews included (the index
    turns a simultaneous duplicate into `ER_DUP_ENTRY` → 409); comments are text, trimmed, ≤ 1,000 characters;
    unknown, malformed or archived products → 404 `PRODUCT_NOT_FOUND` (was a 500);
  - verified purchase ignores `Cancelled` orders;
  - `GET` / `PUT /api/products/:id/reviews/mine`: a customer reads and edits their own review (verified
    re-checked, `hidden` never changed, totals recalculated);
  - the public list orders by `created_at DESC, id DESC` (stable for same-second reviews);
  - product page (`js/reviews.js`): the customer's own review with Edit instead of a blank form, a 1,000-character
    counter, the moderation note, a plain network-error message.
- Remains: production (migration 010 with 002–009, P5.1; its pre-check must pass on production data first).
  Existing reviews keep the verified flag they were given; only new or edited reviews use the cancelled-order rule.
- Evidence: backend `81e8ab8`, `b496d1d`, `ab409ab`; frontend `a13ddff`. Tests (guarded, `nf_test_phase1_20261029`
  with 010, 2026-11-16): review-api-tests 39/39 twice; admin-api-tests 112/112, admin-e2e 98/98,
  account-controls-tests 87/87. Frontend reviews-ui-tests 37/37, all frontend suites 327/327; real-browser check of
  the product page under the real CSP 18/18 twice. Backup dumps before 010:
  `NeoFragrances-DB-Backups\pre-010-reviews-20261116-165517`. Working database data unchanged by the migration and
  by every test run.
- Dependencies & risks: production duplicate check before 010 (P5.1, P5.3).
- Next action: Phase 5.

**P1.20 — Email change with re-verification** · *NOT STARTED*
- Required: customers can change their email, with the new address verified.
- Exists: `PATCH /api/me` rejects `email` (out of scope since Milestone 4).
- Remains: design and implementation, if wanted for launch.
- Evidence: old backlog #5.
- Dependencies & risks: SendGrid in production (P7.2).
- Next action: owner decision (likely post-launch).

### Phase 2 — Testing and regression
*Objective: a trustworthy, isolated regression suite, run in full before every release.*

**P2.1 — Isolated test-database guard (T04)** · *COMPLETE (Local)*
- Required: no database-backed suite can touch the working database.
- Exists:
  - all 17 database-backed suites refuse to run without the guard (`NF_TEST_MODE=isolated`, `nf_test_*`, 127.0.0.1:3308);
  - a plain run refuses before loading `.env` or `db.js`.
- Remains: nothing.
- Evidence: `0d3d706`, `98bbaa5`. Full guarded pass 817/817 on `nf_test_phase1_20261029` (2026-11-13);
  isolated-db-guard-tests 29/29.
- Dependencies & risks: none.
- Next action: none.

**P2.2 — Full regression after the 2026-11-13 → 11-14 changes** · *COMPLETE (Local)*
- Required: every suite run once against the current code.
- Exists:
  - **last full guarded regression: 2026-11-13** (817/817);
  - since then, T08, G-2, the maintenance fixes, R3, R4, QA-001, P3.4, G-8, G-9 and P3.1 landed;
  - **2026-11-15 guarded pass, all 17 database-backed suites green** (the 17th, `e2e-checkout.js`, 29/29 under
    P2.3), one at a time on
    `nf_test_phase1_20261029` at 127.0.0.1:3308 (backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1):
    - eleven browser suites: 762/767 in the first pass. auth-e2e 28/30 → 30/30 on an unchanged re-run (15c/15d read
      the reset result after a fixed 2.5 s, before it had finished). offers-behaviour 41/44 twice → **44/44 twice**
      after the test fix `3aa2803` (A19–A21 now wait for the special-offers render instead of a fixed 2 s; the page
      renders only after the whole catalogue loads, up to ~11 s here; assertions unchanged; not a storefront defect);
    - five API suites: 332/332 (payment 74, account-api 50, admin-api 112, platform 19, scent-family 77);
    - the working `neofragrances` database identical before and after (counts, `CHECKSUM TABLE`, auto-increments);
      the test database changed only in auto-increments and in `updated_at` on the products payment-tests borrows
      (#14, #20, #21; stock unchanged).
- Remains: nothing locally.
- Evidence: `tests/README.md` rows and its "Results 2026-11-15" note; section 8 of this file.
- Dependencies & risks: the machine has little free RAM; run suites one at a time per the runbook. Browser checks
  that read a page after a fixed delay can fail under load (auth-e2e 15c/15d still does).
- Next action: none locally; repeat the full guarded pass before any release (Phase 8).

**P2.3 — `e2e-checkout.js` positive run** · *COMPLETE (Local)*
- Required: a full browser checkout end to end against the current harness.
- Exists:
  - the harness and refusal checks (Group 1, all passing 2026-10-24);
  - **positive run 2026-11-15: 29/29, exit 0**, guarded on `nf_test_phase1_20261029` at 127.0.0.1:3308 (backend
    `3975861`, frontend `a88a2b6`), Paystack mocked on 127.0.0.1:5099 with a fake `sk_test_mock` key (no real
    Paystack calls); 36 expected stylesheet blocks, 0 unexpected;
  - the callback page now shows the confirmed order, clears the bag and stays idempotent on reload — the three
    checks that failed on 2026-10-30 (26/29), before the QA-001 fix (`77c3e8b`);
  - the first 2026-11-15 run also passed 29/29 but exited 1: 12 blocked requests for the Google Fonts URL that
    `css/style.css:16` loads with `@import` (in the frontend since 2026-08-23) were not on the expected list.
    Nothing left the machine. Test-only fix `3975861` adds that exact URL; the storefront is unchanged.
- Remains: nothing locally.
- Evidence: `tests/README.md` (e2e-checkout row and harness section);
  `NeoFragrances-DB-Validation\p23-e2e-checkout-rerun-20261115-102437\` (log, before/after snapshots). The working
  `neofragrances` database was identical before and after; the test database changed only in auto-increments and
  in `updated_at` on the borrowed fixture products #14 and #20 (stock restored, test order removed).
- Dependencies & risks: the run is functional only (fonts and icons blocked); visual checks are separate.
- Next action: none locally.

**P2.4 — Stale rows in `tests/README.md`** · *COMPLETE (Local)*
- Required: every suite row shows its latest result.
- Exists:
  - **all 29 suite rows lead with a 2026-11-15 result**: the 17 database-backed suites from P2.2/P2.3, and the
    12 database-free suites and guard self-test re-run for P2.4 on backend `c331501` (456/456, all exit 0:
    auth-rate-limit 51, security-headers 43, payment-reliability 79, payment-issues 84, admin-session 23,
    password-session 33, startup-config 46, money-validation 11, maintenance-guard 22, email-normalisation 18,
    password-minimum 17, isolated-db-guard 29);
  - the items this entry listed were resolved: payment-tests 74/74 (P2.2); payment-reliability-tests and
    auth-rate-limit-tests already showed 79/79 and 51/51 (2026-11-14) and now show the 2026-11-15 re-run;
  - the README's opening list now gives 29 files and says all 17 database-backed suites are guarded (it said 23
    files, with 14 suites on the working database).
  - the README's status paragraphs were rewritten (2026-11-15): "Run the whole set" (29 files, both groups),
    "Aggregate status (2026-11-15)" (all 29 files passed: 1,128 database-backed checks + 456 database-free, as
    same-day group results, not one combined run) and "Earlier record (history)" (817/817 on 2026-11-13, 925/925
    on 2026-10-09). "Status against the current code" (October) was removed.
- Remains: nothing.
- Evidence: `tests/README.md` rows and opening sections; P2.2, P2.3.
- Dependencies & risks: nine of the database-free suites loaded `.env` on 2026-11-15 (run with nothing set, as
  documented); their own values (`DB_PORT=1`, fake keys) take precedence, so no database or outside service was
  reachable.
- Next action: none for the rows.

**P2.5 — Staging and Netlify tests** · *BLOCKED*
- Required: header, CORS, OAuth, webhook and time-zone checks on a real deployment.
- Exists: nothing.
- Remains: everything.
- Evidence: there is no staging environment.
- Dependencies & risks: P7.
- Next action: after P7.1/P7.2.

**P2.6 — QA-001: Paystack test checkout completed, but the callback page did not appear** · *COMPLETE (Local)*
- Required: after a Paystack test payment, the customer returns to `payment-callback.html` and sees the result
  of their order — including when the checkout is started from another device on the LAN (e.g. an iPhone).
- Exists:
  - **cause (confirmed):** Paystack's return address was always `FRONTEND_URL` + `/payment-callback.html`,
    and `FRONTEND_URL` is `http://127.0.0.1:5500` locally. A checkout started on the iPhone at
    `http://172.20.10.3:5500` was sent back to `127.0.0.1`, which on the phone is the phone itself, so the
    callback page never loaded and that payment was never settled;
  - **fix:** `paymentCallbackUrl(req)` (`server.js:76–87`, used by `/api/payments/initialize`) returns the
    customer to the request's `Origin` only when it exactly matches an allowed origin (the same set CORS uses);
    anything else, including no `Origin`, falls back to `FRONTEND_URL`. `Host`, `Referer` and `X-Forwarded-*`
    are never read. Verification and password-reset email links are unchanged;
  - **end-to-end retest on the iPhone (2026-11-14):** the checkout started at `http://172.20.10.3:5500`
    returned to the callback page, which showed "Thank you — your order is confirmed".
- Remains: nothing for QA-001 itself. Separate outstanding observation (**not** a QA-001 failure): an earlier,
  separate test transaction (about 10:30 on 2026-11-14, account #597, before the fix) remains unsettled in
  Paystack's test mode and has no local order. It is deliberately not being settled or recovered.
- Evidence:
  - fix commit `77c3e8b`, pushed to `rebuild` `feature/neofragrances-project-baseline`;
  - tests: payment-reliability-tests 79/79, including CB1–CB8 (laptop, iPhone-LAN and production-style
    origins return to themselves; unapproved or look-alike origins, no `Origin` and forwarded headers fall back;
    the path stays `/payment-callback.html`). Mutation runs (old line, any `Origin`, `X-Forwarded-Host`) each fail;
  - **read-only verification of the resulting order** against `neofragrances` on 127.0.0.1:3308. Identity
    confirmed: port 3308, data directory `C:\NeoFragrances-MariaDB\data\`, hostname AMBITIOUS. Findings:
    - order **#527**, created 2026-11-14 12:54:05, status **Processing**, total **GH¢968.00**;
    - payment reference `NF-1794660829325-597-da03b032`; exactly one order carries it (no duplicate);
    - customer account **#597**; delivery address #384, owned by #597;
    - two order items: product **#60002** ×1 and product **#90015** ×1, each at **GH¢480.00**
      (items GH¢960.00 + shipping **GH¢8.00** = GH¢968.00; no coupon);
    - stock of both products **20 → 19** (2026-11-13 verified dump vs now), matching the quantities ordered.
      They are the only products updated that day, both at 12:54:05;
    - no `payment_issues` entry for this reference or order, and the `payment_issues` table is empty;
    - **no `order_status_history` row for #527 — expected:** settlement does not create a status-history
      entry; only admin status changes (and migration 006's one-off baseline) do.
- Dependencies & risks:
  - locally the Paystack webhook is not registered (P7.3), so the browser callback remains the only local path
    that settles a payment;
  - each LAN session still needs the API started with that origin in `CORS_ORIGINS` (P0.6);
  - on staging and production the return address must still be checked with the real Netlify origin (P7.5, P8.5).
- Next action: none for QA-001. Owner decision only if the earlier unsettled test transaction should ever be
  addressed (not planned).

### Phase 3 — Storefront improvements
*Objective: a complete, honest, accessible storefront and admin experience.*

**P3.1 — Fragrance Education: integrate `learn.html` into the storefront** · *COMPLETE (Local)*
- Required: customers can find and use the Fragrance Guide from the storefront; product pages link to
  relevant guide terms; the guide covers maceration.
- Exists:
  - `learn.html` (559 lines, approved British-English copy, sections: notes, concentrations, families,
    wear-care, glossary);
  - `css/learn.css` (322 lines);
  - licensed images in `images/guide/` with `CREDITS.md`;
  - committed since `4632f0d` (also `18403c2`);
  - **integration committed in frontend `a88a2b6` (2026-11-15), pushed to `rebuild`:**
    - **links:** "Fragrance Guide" (owner-approved label and placement, D5) in the main nav after Offers
      (highlighted on `learn.html`), the footer Customer Care list after FAQ and the mobile drawer's Shop section
      (`js/layout.js`, `js/mobile-drawer.js`); nav labels stay on one line down to the 960px drawer breakpoint
      (`css/layout.css`);
    - **product-page glossary links:** the Concentration value (EDP/EDT/EDC) and the Top/Heart/Base Notes headings
      link to `learn.html#term-…` (`product-details.html`, `.pd-guide-link` in `css/style.css`); new product-page
      CSP hash in all 50 `_headers` rules, no other policy change;
    - **maceration section:** the owner-approved copy (`#maceration` in Wear & care) with the owner's original
      maceration card (`images/guide/guide-maceration.jpg`, 818 × 1024, shown whole at 4:5, at most 440px; two words
      corrected to British spelling, original kept outside the repo) and a Maceration glossary entry before Musk;
      `CREDITS.md` records the card as the owner's original artwork.
- Remains: nothing in the requirements above. Not verified on Netlify or on a phone (P0.6 LAN/iPhone check,
  P2.5 staging).
- Evidence:
  - frontend suites 186/186 (storefront CSP 34/34);
  - real-browser checks under the real `_headers` CSP: nav, footer, drawer and product-page links 17/17;
    the maceration section at 1366px and 390px 22/22 (image whole and undistorted, glossary and direct anchors land
    below the sticky header, no overflow, CSP violations or console errors);
  - P2.2 guarded pass 2026-11-15 with `a88a2b6` served: all eleven browser suites green (see P2.2).
- Dependencies & risks: any later edit to an inline script (product page, `learn.html`) needs a new CSP hash.
- Next action: none locally. Production needs the frontend release (P6.6, Phase 7).
- Marked COMPLETE (Local) on 2026-11-15 at the owner's instruction: linked, checked and the maceration section
  added.

**P3.2 — Fragrance Education CMS (old backlog 15a)** · *NOT STARTED (deferred, not cancelled)*
- Required: admin-managed, database-driven articles (draft/publish, categories, featured, sanitised
  content); public API returning published content only.
- Exists: nothing in the backend (no routes, no table). The static page (P3.1) was the approved first release (2026-10-09).
- Remains: everything:
  - proposed table `learn_articles` (id, slug UNIQUE, title ≤150, excerpt ≤300, content MEDIUMTEXT,
    category, cover_image, featured, status draft/published, published_at, created_by/updated_by,
    timestamps; indexes on (status, category) and (featured));
  - endpoints `GET /api/learn`, `GET /api/learn/:slug`, and admin `/api/admin/learn` CRUD plus status.
- Evidence: `server.js` has no learn routes; there is no migration for it.
- Dependencies & risks: a new migration; content sanitising; the image-storage decision.
- Next action: post-launch unless the owner decides otherwise.

**P3.3 — R10: customer-facing light and dark mode (storefront and account area)** · *COMPLETE (Local)*
- **2026-11-21 status:** built and committed locally in frontend `82fa472` (2026-11-19) through `12b4542`
  (2026-11-20): the dark-mode plan's Phases 1–3 (foundation, storefront literals, storefront dark theme and
  toggle) and Phase 5 (sort arrow, print stylesheet `d195c53`, light-theme contrast `12b4542`), each tested by
  the owner on an iPhone before its commit. Not pushed to `rebuild` or deployed. The requirements below are
  kept as written.
- **Owner-approved planned feature** (storefront roadmap **R10**, recorded 2026-11-15). Not an optional suggestion.
  On 2026-11-15 the owner split the admin dashboard out of this task: it gets the same theme capability as the
  separate task **P3.16**.
- Required:
  - a light/dark theme across the **public storefront and the customer account area** (My Account and its pages);
  - a **visible** theme toggle;
  - the customer's choice is **remembered**;
  - with no saved choice, the theme **follows the operating system** (`prefers-color-scheme`);
  - **no flash of the wrong theme** while a page loads;
  - accessible colour contrast (WCAG AA) and readable components in both themes;
  - **every relevant page and interactive element** (forms, buttons, drawers, dialogs, toasts, skeletons,
    product cards, the cart and checkout, the account sections) works in both themes.
- Acceptance criteria:
  - the toggle is reachable by keyboard, has an accessible name and reports its state;
  - a saved choice survives navigation and reload; clearing it falls back to the OS setting;
  - no wrong-theme flash on any storefront or account page (checked with throttled loading);
  - contrast checked in both themes for text, links, buttons, focus rings and form fields;
  - 320, 390 and 1366px checks of every storefront and account page in both themes, with no overflow,
    CSP violations or console errors;
  - the storefront CSP suite and the guarded browser suites pass; any new inline-script hash recorded.
- Exists: **no theme implementation anywhere**: no `prefers-color-scheme`, no `data-theme`, no toggle, no
  stored preference. Foundation:
  - one shared `css/tokens.css` (77 custom properties) loaded by all 38 real pages, storefront and admin
    (the 2 others are redirect stubs).
- Remains:
  - **colours outside tokens:** about 128 hex and 163 `rgba` values bypass the tokens, mostly in `style.css`,
    `admin.css`, `home.css`, `layout.css` and `maintenance.css`. Convert them to tokens.
  - **theme mechanism:** define dark values; add the toggle (storefront header, reachable from the account
    area; the admin shell is P3.16); persist the choice and respect the system preference.
  - **assets and accessibility:** handle images, the bottle-SVG fallback, focus rings and charts; check contrast.
  - **CSP:** a no-flash theme script in `<head>` would need a new CSP hash on every page, or must load as a
    file before CSS.
- Evidence: 2026-11-14 grep of all CSS, HTML and JS; per-file colour counts.
- Dependencies & risks:
  - **sequencing: planned for after T04** (P2.1, the isolated test-database guard). **This dependency is
    satisfied:** P2.1 is COMPLETE (Local) since 2026-11-13, and all 17 database-backed suites ran green through
    the guard on 2026-11-15 (P2.2, P2.3), so the guarded suites can check the themed pages;
  - design decision D4 (palette, toggle placement, default);
  - G-2 CSP (P1.3);
  - large surface for visual regressions;
  - the admin counterpart P3.16 should reuse the same tokens and stored preference, but is built separately.
- Next action: owner design decision D4, then a token-mapping plan for the storefront and account area.

**P3.4 — Product-details page shows `???` notes** · *COMPLETE (Local)*
- Required: placeholder notes are never shown as if they were real.
- Exists:
  - **cause:** the notes check excluded only `—`, so the 15 products with `???` notes rendered "built around ???"
    copy and `???` note cards;
  - **fix:** `pdRealNote()` in `product-details.html` counts a note as real only if it contains a letter or digit
    and no `??` run; `notesComplete` requires it for all three notes. Products without real notes now show
    "Fragrance notes haven't been added for this product yet." Products with real notes are unchanged;
  - `_headers`: new CSP hash for the product page's inline script (`sha256-7zwMNHoK…`) in all 50 storefront rules.
- Remains: nothing for P3.4. The generic generated description these products now fall back to is the separate
  decision P3.5.
- Evidence:
  - frontend commit `670d75b`, pushed to `rebuild` `feature/neofragrances-project-baseline` (2026-11-14);
  - tests: new `tests/product-details-notes-tests.js` 13/13 (the page's real lines in a vm sandbox: 16 placeholder,
    empty or non-text values rejected, 10 real note texts accepted, whole-product cases, dependent markup). Mutation
    runs (old dash-only check, dropping the `??` rule, accepting any text) each fail it;
  - real-browser check under the real `_headers` CSP (scratch tool, canned API data, no database), 6/6: `???` and
    `—` products show no note cards, no `???` and the "not added yet" message; a real-notes product shows its three
    notes; no CSP violations or errors;
  - other frontend suites green: storefront-security-headers 34/34, admin-security-headers 29/29,
    maintenance-page 22/22, admin-maintenance 30/30, admin-logout 14/14, admin-payment-issues 30/30;
  - read-only `SELECT` (2026-11-14): 15 active products have `???` notes, 145 `—`.
- Dependencies & risks: any later edit to the product page's inline script needs a new CSP hash. The guarded
  backend browser suites that open product pages were re-run in the P2.2 pass of 2026-11-15
  (`restore-app-verify` 34/34, `scent-family-storefront-e2e` 62/62).
- Next action: none for P3.4.

**P3.5 — Generated product descriptions are not verified information** · *NOT STARTED*
- Required: no invented product claims on the product page.
- Exists: when a product has no description (164 of 166 active), the page generates one
  (`product-details.html:118–122`). It says "A distinctive … fragrance from …, crafted for lasting impact and
  everyday sophistication." or, from notes, "… Long-lasting and instantly recognizable.". **This generated text is not verified product information.**
- Remains: decide what to show instead (nothing, a neutral line, or owner-written copy).
- Evidence: code; `SELECT`: 2 of 166 active products have descriptions.
- Dependencies & risks: conflicts with the project's no-fabrication rule.
- Next action: owner decision.

**P3.6 — Missing product images** · *BLOCKED (owner photos)*
- Required: every active product has a real, licensed image.
- Exists:
  - **25 active products point at image files that do not exist**: 20 use `images/perfumes/placeholder.jpg`
    (120003, 120004, 120036–120039, 180002–180004, 210002–210011, 240003); the others are 120011
    `Ish Al Shuyukh Silver.png`, 120013 `Atheeri` (no extension), 120016 `Art of universe.png`,
    120020 `Fire on Ice.png`, 120024 `Haya.png`;
  - **#270038 has no image path**;
  - all 26 fall back to the bottle SVG;
  - `product_images` has 0 rows;
  - case-only renames (`Ameer Al Oud Intense.png`, `Love In Paris.png`, `mawah.JPG`) are correct in git and on disk.
- Remains:
  - owner-supplied photos;
  - two proposed database path fixes awaiting review (#120013 → `images/perfumes/Atheeri.png`,
    #240003 → `images/perfumes/Tropical Vibe.png`);
  - admin "Add Product" defaulting a missing image to the non-existent `placeholder.jpg` (old backlog #7)
    still needs verification.
- Evidence: read-only `SELECT` plus a file-existence check (2026-11-14).
- **2026-11-22 re-verification (content/data quality; read-only image review for design Stage 3.2):** still **26**
  active products without a usable image, exactly the set above. Source: the local API's product list (166 active
  products) plus a file-existence check against the frontend `images/` folder; no database read or write. By category:
  - **20 reference the non-existent `images/perfumes/placeholder.jpg`:** 120003 Oud De Arabia, 120004 Oud Madness,
    120036 Caramel me crazy, 120037 Serpent Fury, 120038 Royal Night, 120039 Serpent Sage, 180002 Smoky,
    180003 Jean Lowe Noir, 180004 Athena, 210002 Marshmallow Blush, 210003 Khair Fusion, 210004 Molten Caramel,
    210005 Minya, 210006 Emir Cherry Cola, 210007 Emir Super Crush, 210008 Emir Vanilla Roses, 210009 Taskeen,
    210010 Taskeen Marina, 210011 Qissa Delicious, 240003 Rayhaan Tropical Vibes;
  - **4 reference named files that are not in the folder:** 120011 `images/perfumes/Ish Al Shuyukh Silver.png`,
    120016 `images/perfumes/Art of universe.png`, 120020 `images/perfumes/Fire on Ice.png`,
    120024 `images/perfumes/Haya.png` (no file in the folder starts with the same name; no replacement file name is assumed);
  - **1 path without an extension:** 120013 Atheeri → `images/perfumes/Atheeri`, while `images/perfumes/Atheeri.png`
    exists (see also P4.7);
  - **1 with no image reference at all:** 270038 afro leather (the local-only product).
  All 26 show the bottle illustration, which since Stage 3.2 sits inside the same matted frame as the photos.
  (The Stage 3.2 image-review summary first gave this split as "18 + 6"; that was a counting error, corrected here
  from the per-product data. The 2026-11-14 figures above were right.)
- **Required future action:** verify the original source and licence of every image (P3.7), obtain suitable
  licensed photos, then correct the references through an approved data-maintenance task (admin or approved data
  change; never by hand in production). **Database and image corrections are DEFERRED**: nothing was changed on
  2026-11-22.
- Dependencies & risks: owner photos and licensing (P3.7).
- **2026-11-28: visual audit of all 145 photos and five owner-approved fixes, applied to the LOCAL working database
  only** (verified full backup first: `NeoFragrances-Server-Backups/image-mapping-pre-apply-20261128-034117/`, with
  the apply script `02-apply-five-image-changes.sql` and `03-UNDO-five-image-changes.sql`):
  #120022 Khamrah Qawa → `khamrah-qahwa.png`; #120013 Atheeri → `Atheeri.png` (path was missing ".png");
  #240003 Rayhaan Tropical Vibes → `Tropical Vibe.png`; #120024 Haya → `Mayar.png` (that photo shows "HAYA" on the
  box and the bottle); #120019 Mayar → `placeholder.jpg` (bottle drawing) until the owner supplies its photo.
  Result: 142 live products with a working photo, 20 on the bottle drawing, 4 waiting (Ish Al Shuyukh Silver, Art of
  universe, Fire on Ice, afro leather #270038). No image files were added, renamed or deleted.
- Read-only check: `node scripts/check-product-images.js` (exact letter case, duplicates, allowed waiting list).
- **Staging and production:** these are database changes; they must be applied there separately, with approval.
- Next action: owner supplies the missing photos (including Mayar).

**P3.7 — Photo licensing** · *NEEDS VERIFICATION*
- Required: every image used is licensed for this site.
- Exists: guide images have Unsplash-licence evidence (`images/guide/CREDITS.md`).
  `images/hero/hero-banner.jpg` is owner-supplied, shows other brands' bottles and has no licence record.
  **Four editorial photographs** added in frontend commit `04d988c` (2026-11-18): `images/about/about-cinnamon.jpg`,
  `images/about/about-saffron.jpg` (`about.html`), `images/guide/guide-vanilla.jpg` and
  `images/guide/guide-lavender.jpg` (`learn.html`). Recorded 2026-11-20 as source unknown, licence unverified.
  **2026-11-27: the owner states they hold a licence for them** and instructed that they be committed and
  published (D17 resolved by the owner). The licence documents are held by the owner and are not in the
  repository; `CREDITS.md` records the owner's statement. The login photograph (`images/login/`, `c933edc`):
  the owner states they hold a licence from the photographer (2026-11-27).
- Remains: owner confirmation for the hero image (`hero-banner.jpg`) and the product photos.
- Evidence: 2026-10-13 notes; `CREDITS.md`; final readiness audit 2026-11-20; owner's statements 2026-11-27.
- Dependencies & risks: the four photographs and the login photograph rely on the owner's licence statements;
  the licence documents should be kept by the owner.
- Next action: owner confirmation for the hero image and product photos.

**P3.8 — Shop by Scent Family** · *COMPLETE (Local)*
- Required: four primary families (floral, amber, fresh, woody), admin-controlled classification, an honest
  empty state, and no mechanical auto-classification.
- Exists:
  - `products.scent_family` (migration 008);
  - admin page `admin/scent-families.html` and bulk endpoint;
  - storefront family cards and filters;
  - 32 products classified: amber 10, woody 9, fresh 7, floral 6, which meets the launch rule of 5 or more per family.
- Remains: migration 008 plus the classification data in production (P5.5); classification of the remaining
  products (P4.4).
- Evidence: scent-family-tests 77/77, scent-family-admin-e2e 47/47, scent-family-storefront-e2e 62/62
  (guarded, 2026-11-13); `SELECT` counts 2026-11-14.
- Dependencies & risks: P5.1, P5.5.
- Next action: Phase 5.

**P3.9 — Homepage, About, Contact, account pages, storefront polish** · *COMPLETE (Local)*
- Required: the Milestone 1, 3 and 4 storefront work, plus footer, toast and cart-reliability polish.
- Exists: the redesigned homepage (owner rule: enhance, never redesign or add sections without asking), About,
  Contact, My Account (overview, profile, orders, addresses, wishlist, security), `order.html`, track order,
  footer, toast and add-to-cart reliability.
- Remains: nothing known.
- Evidence: `4632f0d`, `18403c2`, `b583c9c`. Tests: account-e2e 61/61, restore-app-verify 34/34, offers-behaviour
  44/44 (guarded, 2026-11-13).
- Dependencies & risks: none.
- Next action: none.

**P3.10 — Product discovery (Milestone 2)** · *NEEDS VERIFICATION*
- Required: search, sorting, price, availability and category filters, URL-persisted filters, search
  suggestions, mobile filtering, pagination.
- Exists: `js/catalog.js`, `js/search.js`, `js/search-suggest.js`.
- Remains: verify each listed feature; this was not done in the 2026-11-14 audit.
- Evidence: insufficient.
- Dependencies & risks: none.
- Next action: feature-by-feature check.

**P3.11 — Every page downloads the full catalogue** · *NOT STARTED*
- Required: only pages that need the product list fetch it.
- Exists: admin pages opt out (`data-catalog="off"`). **23 storefront pages** load `js/main.js` without
  opting out, including about, contact, FAQ, privacy, terms, shipping, returns and auth pages.
- Remains: apply the opt-out where the catalogue is not used.
- Evidence: 2026-11-14 grep.
- Dependencies & risks: pages that use the cart or wishlist may still need product data.
- Next action: include in P8.2.

**P3.12 — Currency shown as GH₵ everywhere** · *COMPLETE (Local)*
- Required: no `$` prices.
- Exists: GH₵ across storefront, admin and the order email (Milestone 3, admin `money()`).
- Remains: a visual spot-check in P8.3.
- Evidence: the 2026-11-14 grep found no `$`-price strings in frontend code.
- Dependencies & risks: none.
- Next action: P8.3.

**P3.13 — Admin portal (Milestones 5–6)** · *PARTIALLY COMPLETE (Local)*
- Required: a working admin portal for the catalogue, stock, orders, customers, reviews, offers, coupons,
  scent families, maintenance and payment issues; plus image upload, bulk operations and an audit log
  (old backlog #15).
- Exists:
  - 15 admin pages: dashboard, reports, products, inventory, orders/order, customers/customer, reviews,
    special offers, coupons, scent families, maintenance, payment issues, login;
  - admin API groups: products, offers, coupons, orders, customers, reviews, payment issues, maintenance,
    system, reports, summary, logout.
- Evidence: admin-e2e 98/98, admin-api-tests 112/112, offers-multi-product-tests 127/127,
  order-status-history-tests 92/92, account-controls-tests 87/87.
- Remains: (each NOT STARTED)
  - image upload (needs a package and external storage; Render's disk is ephemeral);
  - other bulk operations;
  - an admin audit log.
- Dependencies & risks: migrations 002, 004, 005, 006, 007 and 009 in production.
- Next action: Phase 5; owner decision on the remaining items.

**P3.14 — R11 / SF-REV-01: continuously scrolling customer reviews (right to left)** · *COMPLETE (Local)*
- **Owner-approved planned feature** (storefront roadmap **R11**, recorded 2026-11-15). Not an optional suggestion.
- Required:
  - a premium-looking, continuously moving review display;
  - **genuine eligible customer reviews from the database only**;
  - customer reviews scroll continuously from right to left;
  - **every eligible genuine review can appear** in the moving display (it draws on all of them), rather than
    permanently showing a small fixed selection;
  - review text, star rating and appropriate customer attribution stay readable;
  - responsive at all widths, mobile and desktop, with no clipping and no horizontal page overflow;
  - smooth, restrained movement (no excessive speed or motion);
  - reduced-motion support (no automatic movement when the visitor asks for reduced motion);
  - a **visible pause/resume control**, as well as pause on hover and keyboard focus, and duplicated copies
    hidden from assistive technology;
  - insufficient or empty review data handled gracefully (the section stays hidden, as today);
  - **genuine reviews only**, taken from the existing review data; no fabricated or placeholder reviews.
- Acceptance criteria:
  - every eligible review appears in the rotation over time (checked against the database for the test data);
  - the pause/resume control works by mouse, touch and keyboard, has an accessible name and reports its state;
  - hover and focus pause the movement; reduced motion shows a static, scrollable list;
  - screen readers hear each review once;
  - below the owner's minimum count the display does not animate (or stays hidden, as the owner decides);
  - 320, 390 and 1366px checks: no clipping, overflow, CSP violations or console errors; guarded suite coverage
    for the new endpoint.
- **Owner decisions D15 (2026-11-16):** minimum 3 eligible reviews; 0 → section hidden; 1–2 → static, no
  animation; 3+ → continuous right-to-left scrolling at about 30 px/s; placement unchanged (homepage, between the
  notes section and the "Shopping with NeoFragrances" service strip); every eligible visible review with text,
  any star rating (the old 4–5 star filter removed); a visible Pause/Play control; short reviewer names built
  on the server; hidden reviews and reviews of archived products excluded; R3's integrity rules apply.
- Exists (2026-11-16, LOCAL, uncommitted until owner approval):
  - **`GET /api/reviews/highlights`** (`server.js`): public; visible reviews (hidden = 0) with comment text, of
    active products, any rating; returns `{ total, reviews: [{ id, rating, comment, verified, reviewer,
    product { id, name }, created_at }] }` — the reviewer as a short name ("Ama B.", same format the homepage
    always used), never the full name, user id or account data; at most 24, newest first, a random set per
    request when more are eligible. No new table, column or migration;
  - **homepage** (`index.html`, `js/home.js`, `css/home.css`): reviews load from that endpoint as soon as the page
    is ready (no longer from the stored per-product review totals); 0 → hidden, 1–2 → static grid (role=list),
    3+ → a strip reusing the brand marquee technique (two identical groups, translateX(−50%); the copy and its
    gap-filling extras are aria-hidden with untabbable links) at 30 px/s; pauses on hover, on keyboard focus and
    with a visible Pause/Play `<button>` (accessible name changes with its state); reduced motion → no animation,
    no button, one swipeable row; long comments clamped to 5 lines on the card;
  - genuine data only: nothing creates, edits or filters reviews by rating.
- **Guarded regression with the new homepage — all green (2026-11-16/17):**
  - first run (2026-11-16 17:51, stopped by Claude Code for low memory): scent-family-storefront-e2e 62/62,
    restore-app-verify 34/34, offers-multi-product-tests 127/127, maintenance-tests 85/85;
  - second run (2026-11-16 23:27–23:45, one suite at a time, evidence
    `NeoFragrances-DB-Validation\r11-verify-20261116-232747`): account-e2e 61/61, admin-e2e 98/98,
    scent-family-admin-e2e 47/47; e2e-checkout 25/29 then **29/29** on a single targeted re-run (the 4 failures were
    the callback page still "Confirming your payment…" after the harness's 10 s wait while settlement finished
    later on a loaded machine; the order itself was created correctly); account-controls-tests 86/87 (A87) and
    order-status-history-tests 91/92 (M4), both caused by fixtures left in the test database by the stopped run;
  - **owner-approved fixture cleanup 2026-11-17 00:27** (test database only): verified backup
    `NeoFragrances-DB-Backups\pre-fixture-cleanup-20261117-002653` (sha256 31e08c6d…), then one transaction with an
    identity check, re-confirmation of every fixture and its relationships, and checked deletes — order_items 4,
    orders 3, addresses 3, password_resets 1, users 3 (#812–814, stamp `1794852474661`); baseline afterwards 1 user,
    0 orders, 0 password resets, stock 2613, 1 review; the `users` checksum returned to its pre-incident value and no
    other table changed;
  - **re-runs 2026-11-17 (evidence `NeoFragrances-DB-Validation\r11-final-20261117-002810`): account-controls-tests
    87/87 and order-status-history-tests 92/92**, no assertion changed;
  - the working database was identical before and after every step (all 16 tables, every product's ratings, stock
    and `updated_at`).
- Remains:
  - locally the working database has 1 eligible review, so the homepage shows it statically (as before); the
    moving strip has been exercised with test data only;
  - commit (with owner approval); production needs the server and frontend release (Phase 7).
- Evidence: frontend `tests/home-reviews-tests.js` 23/23 (6/6 mutations caught), all frontend suites 15 files 350/350;
  backend `tests/review-api-tests.js` H1–H8 for the endpoint, 47/47 twice (guarded, working database and its one
  review unchanged), security-headers-tests 43/43; real-browser check under the real `_headers` CSP (canned API,
  Netlify-like server) 42/42: thresholds 0/2/6, movement right-to-left at ≈30 px/s, two identical halves at least
  as wide as the strip (no gap), one copy for screen readers, Pause/Play, hover and focus pause, reduced motion,
  320/390/1366px with no overflow, CSP violations or errors.
- Dependencies & risks:
  - the owner's rule that the homepage is enhanced, never redesigned;
  - no invented or placeholder reviews;
  - the CSP (styles in CSS files, no inline scripts);
  - P3.3 dark mode (R10);
  - **review data must be genuine and reliable**: the storefront roadmap's R3 review-integrity work is
    **COMPLETE (Local)** (P1.19, 2026-11-16: one review per customer per product, 1,000-character comments,
    valid ratings only), so the moving display can draw on one review per customer;
  - owner decisions D15 — **resolved 2026-11-16** (above).
- Next action: commit with owner approval; then the release path (P6.6, Phase 7).
- Marked COMPLETE (Local) on 2026-11-17 after every required regression check passed (owner instruction).

**P3.15 — R9 / ACCT-AV-01: customer profile-picture management** · *COMPLETE (Local)*
- **Status update 2026-11-27:** committed locally after the owner's iPhone tests — backend `f6bc525`
  (2026-11-23, API, migration 011, `sharp` 0.35.5) and `e48cb07` (2026-11-24, opt-in "show my picture on my
  reviews", migration 012); frontend `4a97dce` (2026-11-23) and `78bca9d` (2026-11-24, review cards with reviewer
  pictures). Not pushed. Migrations 011 and 012 are LOCAL ONLY (section 5, P5.1). `sharp` 0.35.5 needs
  **Node 20.9 or newer**, so `package.json` `engines` is `>=20.9.0` (2026-11-27) and Render must run Node ≥ 20.9
  (P7.2).
- **Owner-approved planned feature** (storefront roadmap **R9**, recorded 2026-11-15). Not an optional suggestion.
- Required:
  - customers can upload a profile picture, preview it before saving, change or replace it, and remove it, from
    My Account;
  - a sensible fallback (a default avatar or the customer's initials) when no picture is set;
  - **secure validation**: allowed image types checked by content, not just extension; file-size and dimension
    limits; re-encoding or metadata stripping where appropriate;
  - **owner-only access**: a customer can manage only their own picture;
  - images stored and served safely (no user-controlled file names or paths, correct content type);
  - responsive display throughout the customer account area;
  - **durable storage**.
- Acceptance criteria:
  - tests for upload, preview-then-save, replacement (the old image is no longer served) and removal (the
    fallback returns);
  - invalid-file tests: wrong type, a renamed non-image, oversize file, oversize dimensions, empty file;
  - ownership tests: another customer's token cannot replace, remove or address a picture it does not own;
    signed-out requests are refused;
  - stored images carry no EXIF/GPS metadata;
  - 320, 390 and 1366px checks of every account view that shows the picture, with no CSP violations.
- Exists:
  - nothing for uploads: the `users` table has no picture column (columns: id, full_name, email, google_id,
    auth_provider, phone, password_hash, role, created_at, updated_at, email_verified_at, disabled_at,
    disabled_reason, token_version);
  - there is no upload package among the backend dependencies;
  - Google sign-in returns the Google `picture` to the browser (`server.js:453`, `:537`) but it is not stored;
  - there is no avatar code in `js/account.js` / `my-account.html`.
- Remains: everything:
  - the storage decision;
  - a migration (010+), if approved;
  - upload, replace and delete endpoints;
  - the account-page UI;
  - CSP `img-src` changes if images are served from an external host;
  - a privacy-policy update (P4.2).
- Evidence: read-only `information_schema` query and code search (2026-11-14).
- Dependencies & risks:
  - **owner decision D14 on persistent image storage**, shared with admin image upload (P3.13): Render's disk is
    ephemeral;
  - the required database migration, if approved;
  - the relevant privacy-policy updates (P4.2);
  - any necessary CSP changes (P1.3);
  - upload endpoints are a new attack surface;
  - personal data.
- Next action: owner decision D14, then a design for review.
- **2026-11-23 Stage A2 BUILT (Local, uncommitted).** Owner decisions: D14 = a separate `user_avatars` table; server-side decoding and re-encoding with **sharp**; privacy wording drafted for approval (`privacy.html` not edited); migration 011 local only; guarded suites authorised.
  - **sharp 0.35.5** (exact). 0.34.x carries libvips/libheif/librsvg advisories (GHSA-f88m-g3jw-g9cj, GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w), fixed only in 0.35.5, which needs **Node ≥ 20.9**. Render's Node version is unverified (check the build log); `engines` left at `>=18`; `avatar.js` loads sharp lazily, so if it cannot load only the picture routes answer 503.
  - **Migration 011** (`user_avatars`: user_id PK/FK ON DELETE CASCADE, mime, MEDIUMBLOB, width, height, byte_size, updated_at) applied to `nf_test_phase1_20261029` and the local working database after dumps `NeoFragrances-DB-Backups\pre-011-avatars-20261123-132838`. **Not in production.**
  - API: `GET` / `PUT` / `DELETE /api/me/avatar` (requireAuth; the account is always the token's id; per-customer rate limit 20/hour checked before the body is read; `express.raw` capped at 5 MB; content sniffed JPEG/PNG/WebP; decoded with a 24-megapixel limit; stored as a 512 x 512 WebP with no EXIF/GPS/ICC/XMP; one atomic upsert; returned only to the owner as a `data:` URL; `/api/me/*` is no-store). No CSP or `_headers` change.
  - Frontend: My Account Profile editor (upload, local preview, save / cancel, change, remove with confirmation), Overview picture, mobile-menu picture; initials fallback.
  - Tests: backend `avatar-unit-tests.js` 27/27 (DB-free), `avatar-api-tests.js` 27/27 and `avatar-e2e.js` (browser) on the isolated test database; frontend `avatar-ui-tests.js` 33/33. Remaining: owner review, iPhone test, privacy wording, production migration with 002–010.

**P3.16 — Admin dashboard light and dark mode** · *COMPLETE (Local)*
- **2026-11-21 status:** built and committed locally in frontend `f0dbd77` (admin colour roles) and `000ff1a`
  (admin dark theme and topbar toggle), both 2026-11-20, after the owner's iPhone test. Not pushed or deployed.
- **Owner-approved planned feature** (recorded 2026-11-15), split out of P3.3 at the owner's instruction: the
  admin dashboard receives the same theme capability as the customer-facing task (R10), as a **separate
  implementation task**.
- Required: the same toggle, remembered preference, OS default, no wrong-theme flash and WCAG AA contrast as
  P3.3, across every admin page (the 15 pages listed in P3.13), including tables, charts, dialogs and forms.
- Exists: nothing (see P3.3); `admin.css` holds many of the colours that bypass `css/tokens.css`.
- Remains: everything.
- Acceptance criteria: as P3.3, for every admin page; admin-security-headers suite and the guarded admin
  browser suites (admin-e2e, account-controls, scent-family-admin-e2e) pass.
- Dependencies & risks: P3.3's tokens and design decision D4; the `/admin/*` CSP rule; T04 satisfied (see P3.3).
- Next action: after P3.3, or alongside it once D4 is decided.

**P3.17 — R7: order status emails** · *COMPLETE (Local)*
- **Storefront roadmap R7** (the revised roadmap adopted 2026-11-15); the owner said "proceed with R7" on 2026-11-21.
- Required: tell customers by email when an admin changes their order's status.
- Exists (2026-11-21, local, uncommitted):
  - `mailer.js`: `orderStatusEmailContent` (pure builder) and `sendOrderStatusEmail`. Emails for **Processing,
    Shipped, Delivered and Cancelled** only; Pending (the starting state) never sends one. Each gives the order
    number, the new status, links to My Orders and Track Order (from `FRONTEND_URL`) and the support contacts
    Neofragrances001@gmail.com / 0505731824. The wording makes no delivery-time, refund or remedy promise; the
    Delivered email repeats the No Refund Policy's 24-hour rule; the Cancelled email says only that the order was
    cancelled and to contact us. `DEV_EMAIL_LOG` prints the email locally instead of sending it.
  - `server.js`: `notifyOrderStatusChange` runs after `PATCH /api/admin/orders/:id/status` has committed and
    answered. It is not awaited and never throws, so a slow or failing email cannot delay, fail or undo the
    status change. The admin's note is never included. No email for a repeated, rejected or rolled-back change.
  - `privacy.html` section 4 lists the new email.
  - `tests/order-status-email-tests.js` (database-free, port 5094): 33/33; 8/8 mutation runs caught.
- Defaults: the four statuses above; no per-change "notify customer" switch in admin.
- Verified 2026-11-21:
  - owner iPhone test on the running API (`DEV_EMAIL_LOG`): #528 Processing → Delivered and #527 Processing → Shipped
    each printed exactly one email with the right wording and links; #528 Delivered → Pending printed none;
  - guarded suites on `nf_test_phase1_20261029@AMBITIOUS:3308`, one at a time: `admin-api-tests.js` 112/112,
    `order-status-history-tests.js` 92/92, `admin-e2e.js` 98/98 (all exit 0; working database unchanged; test
    database left with 0 orders); evidence in `NeoFragrances-DB-Validation
7-guarded-*`.
- Remains: real delivery through SendGrid can only be checked on staging (P7) or production.
- Dependencies & risks: SendGrid configuration in production (P7.2); P4.2 legal review covers the Privacy Policy text.
- Next action: none locally; release with the rest of the rebuild (P6.6).

**P3.18 — Design Stage 2: Stardom display typography** · *COMPLETE (Local)*
- Part of the owner's design programme (2026-11-21): Fontshare Stardom for display headings only; Fraunces and
  Inter keep their roles.
- Exists: frontend `49ee912` (2026-11-21, after the owner's iPhone test). `css/tokens.css` adds
  `--nf-font-headline` and one `@font-face` for the original `Stardom-Regular.woff2`; `css/layout.css` applies it to
  seven display-heading selectors (23 headings on 9 pages) at weight 400 with `font-synthesis: none`, keeping the
  italic phrases in Fraunces; the 9 pages preload the font; `'self'` was added to `font-src` in all 53 `_headers`
  rules and the `404.html` meta tag (owner-approved). `fonts/README.md` and `fonts/ITF-FFL-2.0.txt` (licence text)
  are in the repository. Tests: `tests/typography-stardom-tests.js` 17/17 (8/8 mutations); O4 in both
  security-header suites expects `'self'`.
- **2026-11-27: D18 resolved by the owner.** The owner states they hold a licence for this use and instructed that
  the font be committed. `fonts/stardom/Stardom-Regular.woff2` (official file, unmodified, SHA-256 `ba5dd10a…`) is
  now tracked; the local junction and the `.git/info/exclude` entry were removed. `typography-stardom-tests.js` L1
  now requires that this is the only font file and that it matches the official SHA-256; `fonts/README.md`
  records the owner's statement.
- Next action: none (deployment will serve the font from the site itself).

**P3.19 — Design Stage 3.1: accessible product cards** · *COMPLETE (Local)*
- Exists: frontend `a2b88b8` (2026-11-21, after the owner's iPhone test). Product cards no longer carry
  `role="link"`, `tabindex="0"` or an overriding `aria-label`, so screen readers read the name, price and stock as
  content; the whole-card click is unchanged and "View details" is the keyboard route (3 tab stops per card instead
  of 4). `.product-card:has(:focus-visible)` mirrors the hover lift for keyboard users (reduced motion keeps only the
  shadow), and the wishlist heart carries `aria-pressed`, kept in sync by `refreshWishlistIcons()`.
- Verified 2026-11-21: `tests/product-card-a11y-tests.js` 18/18 (8/8 mutations); frontend 32 suites 819/819;
  headless-browser check of tab order, accessible names, wishlist state, offer cards, 390 px and 1366 px, light,
  dark and reduced motion; guarded `offers-behaviour` 44/44, `restore-app-verify` 34/34, `e2e-checkout` 36/36.
- Remains: keyboard parity needs `:has()` (Safari 15.4+, Chrome 105+); older browsers keep the normal focus rings.
- Next action: none locally; release with the rest of the rebuild (P6.6).

**P3.20 — Admin portal redesign (Phases 1A–10, G1, toast fix)** · *COMPLETE (Local)*
- Owner brief 2026-11-24: "Luxury x Modern SaaS hybrid", balanced density. Each phase was a read-only audit, an
  owner-approved plan, a build with tests, the owner's iPhone check, then a local commit. Nothing pushed.
- Exists (frontend / backend commits):
  - **1A** shell: grouped navigation, collapsible icon rail, account menu, Lucide icons — `47456ca` / `89ed16f`;
    login refinement `d81fead`; **1B** shared components — `4cb4f23`; chart-defect fix — `f73312c`.
  - **2A** previous-period comparisons on Ghana calendar days (`periods.js`, `?days` on summary/reports) —
    backend `9bfec18`; **2B** comparison UI on Dashboard and Reports — `b16d56f` / `d6f88fb`.
  - **3** Reports polish (stale-response guard, partial months, clearer revenue labels) — `04134d9`.
  - **4** Orders and order detail (honest delivery-fee and email wording; 4C counts follow filters, Ghana-day
    date filter) — `ab1beae` / `d20e3d8`.
  - **5** Products / Inventory / Scent families (stock edits as adjustments, offer-price warning) — `6a583fb`;
    **G1** ask before leaving Inventory with unsaved stock changes — `20bdaf5`.
  - **6** Customers (admin accounts open read-only on the customer page: `GET /api/admin/customers/:id` answers
    for role `admin` with `role`) — `7e16292` / `a1889d9`.
  - **7** Reviews ("Changed" dates: the list sends `updated_at`) — `8d99306` / `79e5996`.
  - **8** Special offers (Ghana time, overlap warnings, phone "More" menu) — `213cc31`.
  - **9** Coupons (Ghana time, used-coupon and 100% notes, confirmations) — `bb4ba32`.
  - **10** Payment issues (Ghana-day date filter in `payment-issues.js`, list `needs_review`) — `c82e2f1` / `0cf6e9b`.
  - **Toast fix**: admin toasts announced to screen readers, errors 6 s, taps pass through, clear of an open
    drawer's footer — `fe5d191`.
- Conventions now in the admin: every offer, coupon and payment-issue time is shown and entered in Ghana time
  (`Africa/Accra`, GMT) whatever the device's zone; server date filters use Ghana calendar days as epoch bounds
  with `FROM_UNIXTIME(?)` (no session-time-zone dependence); no page-wide live regions on `#page-root`.
- Tests: each phase added a frontend suite (`admin-*-polish-tests.js`, `admin-toast-tests.js`, …; frontend
  68 suites 1701/1701 on 2026-11-27) and mutation checks; backend added `admin-comparisons-tests.js`,
  `admin-orders-filters-tests.js`, `admin-payment-issues-filters-tests.js` (guarded) and extended
  `admin-api-tests.js` / `payment-issues-tests.js`. Details in both `tests/README.md` files.
- No migration: none of the admin phases changed the schema.
- Remains: release with the rest of the rebuild (P6.6). (The full guarded regression on the final code passed on
  2026-11-27; section 8.)

**P3.21 — Store-wide percentage sale (Feature 1)** · *BUILT (Local), awaiting the owner's iPhone check*
- Owner decisions (2026-11-27): one whole-number percentage (1–90) off every live product, manual on/off switch
  only, no exclusions, no new order column (no migration 013), existing offers stay, the best single price wins and
  discounts never stack, coupons cannot be used while the sale is on (A2), original prices are kept.
- Built 2026-11-28 (uncommitted): settings in `app_settings` (`storewide_discount_active`,
  `storewide_discount_percent`; no migration); `pricing.js` prices each line at the lowest of regular / live offer /
  sale (`discountSource`), refuses coupons with `COUPON_NOT_WITH_SALE`; `/api/products` and `/api/wishlist` add
  `storewide_price` / `storewide_percent`; `/api/offers/active` shows the sale price when it beats an offer;
  `GET /api/promotions/storewide`; admin `GET/PUT /api/admin/promotions/storewide` (with a preview). Frontend:
  cards, product page, wishlist and cart show the server's figures; admin card on the Special offers page.
- Tests: backend `storewide-unit-tests.js` 30/30 (8/8 mutations), guarded `storewide-sale-tests.js` 23/23;
  frontend `storewide-sale-tests.js` 31/31, 70 suites 1741/1741; browser harness 21/21.
- Payment snapshots already carry the unit price, so orders record the sale price (`price_at_purchase`); a payment
  started during the sale keeps its signed price if the sale is switched off before verification.
- Next action: owner-approved API restart (the local API still runs the old code), iPhone check, local commit.

**P3.22 — Email provider: Brevo replaces SendGrid** · *BUILT (Local), uncommitted, awaiting the owner's review*
- Why: SendGrid never delivered an email for this project (free account with 0 credits, 2026-11-30 investigation).
  Brevo confirmed in writing that the account is validated and that Free-plan transactional email through the HTTP
  API is allowed for account verification and password-reset emails. The owner added `BREVO_API_KEY` on Render.
- Built 2026-11-30: `mailer.js` sends all four emails (verification, password reset, order confirmation, order
  status) through `POST https://api.brevo.com/v3/smtp/email` (`api-key` header, 10 s timeout, provider errors
  logged server-side only with the key and addresses removed). New settings `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`
  (required, must be a verified Brevo sender) and `BREVO_SANDBOX` (local only). SendGrid code removed, no fallback.
  `config-check.js` warns in production when Brevo is incomplete, when `BREVO_SANDBOX` is set, or while the retired
  `SENDGRID_*` / `EMAIL_USER` / `EMAIL_APP_PASSWORD` variables remain. Templates, tokens (random 32 bytes,
  SHA-256 hashed, 24 h / 1 h), rate limits, generic answers and the resend ticket are unchanged.
- Test safety: the isolation guard and the no-database preload refuse a non-empty `BREVO_API_KEY`; the suites blank
  the Brevo variables instead of the SendGrid ones.
- Tests: new `brevo-mailer-tests.js` 30/30 (8/8 mutations); `registration-email-failure-tests.js` 32/32;
  `order-status-email-tests.js` 33/33; `startup-config-tests.js` 53/53; `isolated-db-guard-tests.js` 30/30.
  Guarded database suites not re-run (local database down; only their email variable names changed).
- Owner actions: add `BREVO_SENDER_EMAIL` on Render (a sender verified in Brevo); later remove the retired
  variables. Optional clean-up: remove the unused `nodemailer` dependency.
- Next action: owner review → optional key check (read-only Brevo account call) and one sandbox send → local commit
  → push + PR → Render deploy → one real verification email to the owner's own address.

### Phase 4 — Content completion
*Objective: every customer-facing page carries real, owner-approved information.*

**P4.1 — Shipping, Returns and FAQ pages (storefront roadmap R1)** · *COMPLETE (Local)* (heading corrected 2026-11-27; committed in frontend `a079244`, later page polish `49ee912` / `fdf9e65`; not pushed) — FAQ and No Refund Policy built 2026-11-17; Shipping & Delivery page with the Lapaz, Accra location map built 2026-11-17 from owner content; awaiting owner review
- **2026-11-21 status: COMPLETE (Local).** The FAQ, No Refund Policy and Shipping & Delivery pages were committed
  locally in frontend `a079244` (2026-11-18). Not pushed or deployed. The heading's "uncommitted" status above is
  historical.
- Required: real shipping, delivery, returns and FAQ information.
- Owner content and decisions:
  - FAQ and No Refund Policy received 2026-11-16, kept verbatim outside the repositories in
    `owner-content/2026-11-16-faq.txt` and `owner-content/2026-11-16-no-refund-policy.txt`; review in
    `owner-content/2026-11-17-R1-content-review.md`;
  - rules: separate pages; every FAQ returns answer matches the policy (all sales final, no refunds; exchange or
    replacement only for damaged or incorrect items reported within 24 hours of delivery, with photo/video evidence,
    unused and in the original packaging); the old 7-day refund promise is dropped; nothing missing is invented;
  - **approved 2026-11-17:** the implementation scope; the three FAQ rewordings ("Can I return a perfume?", "What if
    my order arrives damaged, leaking or wrong?", "How do I get a refund?"); the fragrance-notes answer gains "Where
    notes have been added …" and an offer to describe the scent (only 5 of 166 active products have real notes);
    "a bank card or mobile money" is kept as written (owner confirms both Paystack channels); the footer and
    mobile-menu link is named "Refund Policy";
  - support contacts for the policy and related support content only: Neofragrances001@gmail.com and 0505731824;
    the footer and Contact page keep Ambitiousn9@icloud.com (owner decision 2026-11-17).
- Exists (2026-11-17, LOCAL, uncommitted):
  - `FAQ.html`: all 27 owner questions in 7 groups as an accessible `<details>` accordion (works without JavaScript);
    the owner's text verbatim except the approved changes (95 of 100 owner sentences unchanged; the other five are
    the four replaced returns sentences and the document title, shown as the page heading); indexable, canonical,
    in `sitemap.xml`;
  - `returns.html` is now the **No Refund Policy** (same address, so existing links keep working): the owner's text
    verbatim (31 of 33 sentences; the other two are the placeholders, now the support email, phone and a WhatsApp
    link); indexable, canonical, in `sitemap.xml`;
  - footer (`js/layout.js`) and mobile menu (`js/mobile-drawer.js`): "Returns & Refunds" → "Refund Policy";
  - Contact page: its "shipping and returns information" answer now points to the No Refund Policy and the FAQ
    (it said the returns page was being prepared); the Contact page email is unchanged;
  - product page Shipping & Returns tab: "All sales are final: please read our No Refund Policy …"; new inline-script
    hash in all 52 storefront `_headers` rules;
  - `css/pages.css`: FAQ group headings and policy headings/lists.
- Remains:
  - **Shipping & Delivery page**: still "Coming soon" (noindex, not in the sitemap) — needs owner-approved content;
  - commit with owner approval; production needs the frontend release (Phase 7).
- Evidence: frontend `tests/faq-refund-policy-tests.js` 16/16 (27 questions, no refund promise, approved answers
  exact, policy conditions verbatim, no placeholder, support contacts, "Refund Policy" label, Contact keeps
  Ambitiousn9@icloud.com, product-page tab, sitemap); all 16 frontend suites green (storefront CSP 34/34); sentence-
  by-sentence comparison with the owner documents (above); real-browser check under the real `_headers` CSP at
  1366/390/320px 24/24 (accordion by mouse and keyboard, footer and mobile-menu labels, policy contacts, footer and
  Contact still Ambitiousn9@icloud.com, product-page tab, no overflow, CSP violations or errors).
- Dependencies & risks: owner-supplied facts only (section 7); P4.2 (privacy, terms) is separate.
- Next action: owner reviews and approves committing; owner supplies Shipping & Delivery content.

**P4.2 — Privacy Policy and Terms of Service** · *BUILT (Local) — legal review required*
- **2026-11-21 status:** full Privacy Policy and Terms & Conditions pages committed locally in frontend `4efb091`
  (2026-11-20), after the owner's iPhone test. Every statement was checked against the application code; the
  footer and the sign-in / register links now say "Terms & Conditions". At the owner's instruction they state no
  business registration, Data Protection Commission status, retention periods or hosting regions. Still
  required before launch: legal review, in particular whether the No Refund Policy is consistent with the
  Electronic Transactions Act, 2008 (Act 772) and the Sale of Goods Act, and which business-identity and address
  disclosures are needed. 2026-11-21: section 4 of the Privacy Policy lists the R7 order status emails (P3.17).
  The older notes below are historical.
- Required: complete policies covering what the site actually does.
- Exists: one short paragraph each (`privacy.html` 69 words, `terms.html` 61 words), mostly about Google Sign-In.
- Remains: cover payments (Paystack), email delivery, browser storage (`localStorage`/`sessionStorage`),
  order and account data, retention, the customer's rights and contact.
- Evidence: page text check (2026-11-14).
- Dependencies & risks: owner or legal review.
- Next action: owner supplies or approves policy text.

**P4.3 — Product descriptions and fragrance notes** · *BLOCKED (owner / research)*
- Required: real descriptions and notes for the catalogue.
- Exists: (read-only `SELECT`, 2026-11-14, 166 active products)
  - 2 have descriptions;
  - notes: 5 real, 145 `—`, 15 `???`, 1 empty;
  - 1 product name contains `??` ("Mancera Cedrat Bois??").
- Remains: owner-written or verified content. **Generated text is not a substitute** (P3.5).
- Evidence: the `SELECT` above.
- Dependencies & risks: owner time; research sources (Fragrantica, Parfumo and Basenotes block automated access).
- Next action: owner prioritises the products to complete first.

**P4.4 — Scent-family classification of the remaining products** · *PARTIALLY COMPLETE (Local)*
- Required: classify products only on verified evidence, under the owner's rules (gourmand/vanilla-led
  products stay unclassified; search summaries never count as verified).
- Exists: 32 of 166 classified.
- Remains: 134 products; batch 2 proposal awaiting approval.
- Evidence: `SELECT` counts; the Phase B/C decisions recorded 2026-10-09/10.
- Dependencies & risks: owner browser checks of reference sites.
- Next action: owner approves the next batch.

**P4.5 — Fragrance Guide maceration section** · *COMPLETE (Local)*
- Required: an owner-approved maceration section in `learn.html`.
- Exists: the owner-approved copy (`#maceration` in Wear & care, "Maceration: The art of letting a fragrance
  rest"), the owner's original maceration card and a Maceration glossary entry; committed in frontend `a88a2b6`
  (2026-11-15) as part of P3.1.
- Remains: nothing locally.
- Evidence: P3.1 (maceration browser check 22/22 at 1366px and 390px; frontend suites 186/186).
- Dependencies & risks: none; the inline script was not changed, so no new `learn.html` CSP hash was needed.
- Next action: none locally.

**P4.6 — Brand-name normalisation** · *NOT STARTED*
- Required: one spelling per brand.
- Exists: both "Dior" and "Christian Dior" are in use.
- Remains: choose one; change it through the admin (never by hand in production).
- Evidence: `SELECT` (2026-11-14).
- Dependencies & risks: brand filter and marquee counts change.
- Next action: owner decision.

**P4.7 — Catalogue data artefacts from the old damaged import** · *NEEDS VERIFICATION*
- Required: no artefacts such as badge text `"NULL"`, or an image path without an extension.
- Exists: the local catalogue was restored on 2026-10-02 from a faithful production dump, which carries
  production's own artefacts (e.g. #120013 `images/perfumes/Atheeri`).
- Remains: re-check which artefacts remain; fix via admin or approved data change.
- Evidence: old backlog #15; P3.6.
- Dependencies & risks: never hand-repair production.
- Next action: read-only inventory.

### Phase 5 — Database release preparation
*Objective: production TiDB can receive the rebuild safely and reversibly.*

**P5.1 — Apply migrations 002–012 to production** · *BLOCKED (P5.2, P5.3, P6.6)* — NOT STARTED
- **Update 2026-11-27:** migrations 011 (`user_avatars`, P3.15) and 012 (`user_avatars.show_on_reviews`) were
  added on 2026-11-23/24 and are applied LOCAL ONLY; they join 002–010 in this task (the code that uses them is in
  the unpushed backend commits `f6bc525` and `e48cb07`).
- Required: the rebuild's schema in production, in order, each verified.
- Exists: all nine applied and verified **locally only**; each file carries pre-checks, verification and rollback.
  (010, added 2026-11-16 for P1.19, has a duplicate pre-check that must pass on production review data.)
- Remains: everything in production. See the ledger (section 5).
- Evidence: each file's `Status:` header; local `information_schema` check (2026-11-14) found 002–009 present;
  010 verified with `SHOW INDEX` on both local databases (2026-11-16).
- Dependencies & risks: TiDB compatibility (P5.2); production backup (P5.3); the release path (P6.6).
  Features from P1.1, P1.7, P1.9, P1.10, P1.19, P3.8 and P3.13 depend on these.
- Next action: P5.2.

**P5.2 — Production TiDB capability check** · *NEEDS VERIFICATION*
- Required: confirm the production TiDB version supports what the migrations and code rely on:
  - foreign-key enforcement (TiDB enforces it only from v6.6; used by 006, 008, 009);
  - `GET_LOCK`/`RELEASE_LOCK` (payment idempotency);
  - `CHECK`-constraint behaviour (deliberately not used);
  - time zone for offer windows (P5.6).
- Exists: release checklists inside the migration files.
- Remains: a read-only version query against production.
- Evidence: none yet.
- Dependencies & risks: needs explicit approval to contact production.
- Next action: owner approval for a read-only check.

**P5.3 — Production backup before any production change** · *NOT STARTED*
- Required: a verified production backup taken immediately before migrations.
- Exists: nothing.
- Remains: everything.
- Evidence: —
- Dependencies & risks: TiDB Cloud access.
- Next action: plan as part of P7/P8.

**P5.4 — Migration tracking** · *NOT STARTED*
- Required: a reliable record of which migrations are applied where.
- Exists: status is recorded only in each file's header comments; there is no tracking table. 001's header has no status line.
- Remains: decide on a ledger table or documented procedure.
- Evidence: 2026-11-14 audit.
- Dependencies & risks: a ledger table would itself be a migration.
- Next action: owner decision.

**P5.5 — Production data release** · *NOT STARTED*
- Required: a plan for data that exists only locally.
- Exists:
  - 32 local scent-family classifications;
  - local-only product #270038 (the local catalogue has 166 active products; production had 165 on 2026-10-01).
- Remains: decide what goes to production and how (admin, or a reviewed script), never by hand.
- Evidence: `SELECT`; 2026-10-15 audit notes.
- Dependencies & risks: P5.1.
- Next action: owner decision.

**P5.6 — Offer time zone** · *NEEDS VERIFICATION*
- Required: offer start/end times mean the same thing on Render, TiDB and in the browser.
- Exists: offer dates are stored as entered and compared with the database's `NOW()`.
- Remains: confirm the production time zones, or store UTC.
- Evidence: old backlog #15.
- Dependencies & risks: P1.16; staging.
- Next action: check at staging.

### Phase 6 — Documentation and GitHub
*Objective: the repositories explain themselves and have one clear path to production.*

**P6.1 — Project backlog** · *COMPLETE (this document, 2026-11-14)*
- Required: one accurate source of truth.
- Exists: this rewrite, from the 2026-11-14 audit.
- Remains: keep it current after each task.
- Evidence: this file.
- Dependencies & risks: drifts quickly if not updated.
- Next action: update after every completed task.

**P6.2 — Repository READMEs** · *NOT STARTED*
- Required: a top-level README in each repository (purpose, setup, scripts, tests, deployment).
- Exists: neither repository has one; only `tests/README.md` (backend).
- Remains: both READMEs.
- Evidence: directory listing (2026-11-14).
- Dependencies & risks: none.
- Next action: write both.

**P6.3 — `tests/README.md` accuracy** · *PARTIALLY COMPLETE*
- Required: the test documentation matches the latest results (same requirement as P2.4).
- Exists: per-suite rows, isolation and launch instructions; most rows were updated on 2026-11-13 and 11-14.
- Remains: the stale rows listed in P2.4 (payment-tests, payment-reliability-tests, auth-rate-limit-tests).
- Evidence: 2026-11-14 audit of the README's last-result column.
- Dependencies & risks: none; tracked once, under P2.4.
- Next action: as P2.4.

**P6.4 — Runbook in the repository** · *PARTIALLY COMPLETE*
- Required: the local start/stop procedure versioned with the code.
- Exists: `RUNBOOK-LOCAL-DEV-3308.md` outside both repos.
- Remains: copy it into the backend repo (minus any machine-only paths, if preferred).
- Evidence: runbook location.
- Dependencies & risks: none.
- Next action: owner approval.

**P6.5 — Environment-variable documentation** · *PARTIALLY COMPLETE*
- **2026-11-27:** `docs/DEPLOYMENT-ENVIRONMENT.md` documents every Render and Netlify setting for staging and
  production (names and rules only, never values), the third-party settings and the order of work. Remains:
  check it against the real dashboards when the staging services are created.
- Required: every Render and Netlify setting documented with its rules (never values).
- Exists:
  - `.env.example` lists 18 keys (DB_*, PORT, NODE_ENV, FRONTEND_URL, GOOGLE_CLIENT_ID, JWT_SECRET,
    PAYSTACK_SECRET_KEY, SENDGRID_API_KEY, SENDGRID_FROM_EMAIL, CORS_ORIGINS, PAYMENT_SIGNING_SECRET,
    PAYSTACK_API_BASE, DEV_EMAIL_LOG);
  - `config-check.js` enforces the production rules.
- Remains: a deployment document for Render and Netlify (the known Render rules are listed in P7.2).
- Evidence: `.env.example`, `config-check.js`.
- Dependencies & risks: none.
- Next action: write it.

**P6.6 — Release path from `rebuild` to production** · *DECIDED (2026-11-27, route A) — not yet carried out*
- **Owner decision D1 (2026-11-27): route A.** Build staging from the `rebuild` repositories first; production
  stays on `origin`, untouched; once staging passes, release through a pull request from the `rebuild` branch into
  `origin` `main`, so the live Netlify and Render services keep their settings. Rejected: re-pointing the live
  hosts at `rebuild` (no rehearsal). Details: `docs/DEPLOYMENT-ENVIRONMENT.md`; way back: `docs/ROLLBACK-PLAN.md`.
- Required: a decided, reviewed way for the rebuild to become what Netlify and Render deploy.
- Exists:
  - Netlify and Render deploy from `origin`;
  - the rebuild lives on separate `rebuild` repositories;
  - older branches `feature/neofragrances-storefront-pr` (frontend) and `feature/payment-reliability-stage-b`
    (both repos) are still open.
- Remains: decide the route (e.g. a pull request into `origin`, or re-pointing the hosts); clean up the old branches.
- Evidence: `git branch -a` (2026-11-14).
- Dependencies & risks: blocks all of Phase 7.
- Next action: owner decision.

**P6.7 — Stale code comments** · *COMPLETE (Local)*
- Required: comments match reality.
- Exists: three comments described migration 009 (`payment_issues`) as "PROPOSED, not applied anywhere"
  or "proposed". They now state its real status: **applied LOCAL ONLY on 2026-10-17; NOT applied to production;
  there is no staging yet; not verified on TiDB**, and they point to the Status header in
  `migrations/009_payment_issues.sql`:
  - `server.js`, the payment-issues admin routes header (now lines 3394–3397; the audit cited 3369 before later
    edits moved it). It keeps the accurate warning that, wherever 009 is not applied, these routes answer 500 and
    settlement is unaffected; the code confirms this, since every route catches errors and answers 500, and
    `settleAndRecord` catches failed issue writes;
  - `payment-issues.js`, the file header (lines 2–4);
  - `tests/payment-tests.js`, the payment_issues cleanup step (line 532): "proposed" became "applied LOCAL ONLY;
    not in production".
  - Kept unchanged because they are conditional and still true for production: `server.js:858` (admin badge),
    `server.js:2720` (best-effort issue write) and the frontend's `js/admin-core.js:111`, plus the test
    comments that deliberately simulate a missing 009 table.
- Remains: nothing for P6.7. Migration 009 itself is still outstanding in production (section 5; TiDB check P5.2).
- Evidence:
  - backend commit `ff5a9f4`, pushed to `rebuild` `feature/neofragrances-project-baseline` (2026-11-14);
  - comment-only: every changed line is a `//` comment, and each file's code is identical to the previous
    commit once comment lines are ignored. No executable code, SQL, migration, configuration, `.env` or
    database content changed;
  - `node --check` passes on `server.js`, `payment-issues.js` and `tests/payment-tests.js`;
    payment-issues-tests 84/84 and payment-reliability-tests 79/79; a plain `payment-tests.js` run is still
    refused by the isolated-database guard. No database was started;
  - the status wording matches the migration's own Status header, the section 5 ledger and `tests/README.md`.
- Dependencies & risks: none.
- Next action: none. Update these comments again when 009 is applied to staging or production.

### Phase 7 — Staging deployment
*Objective: the rebuild runs on real hosting, against a real (non-production) database, before launch.*

**P7.1 — Staging environment and Netlify deploy preview** · *NOT STARTED*
- Required: a staging frontend and API; `_headers` (G-2, G-3, the maintenance hash) verified on Netlify.
- Exists: nothing; no `netlify.toml` or `render.yaml`. Settings to use: `docs/DEPLOYMENT-ENVIRONMENT.md` (2026-11-27).
- Remains: everything. **Blocking code change found 2026-11-27:** the frontend calls the production API on every
  non-local hostname (`js/main.js` `API_BASE`, `maintenance.html`, `404.html`) and `_headers` allows `connect-src`
  only to that API, so a staging site would talk to the live API and database. Before the first staging deploy it
  needs a staging hostname → staging API mapping and the staging origin in `connect-src` (owner approval, with
  tests). Also decide whether `tests/` and the Markdown files should be published (the publish directory is the
  repository root).
- Evidence: `js/main.js` lines 35–39; 53 `_headers` rules with the production `connect-src`.
- Dependencies & risks: P6.6 (decided: route A).
- **2026-11-27: staging API-origin change BUILT (Local, frontend, uncommitted at the time of writing),** on the
  owner's instruction with the planned names: the exact hostname `neofragrances-staging.netlify.app` →
  `https://neofragrances-server-staging.onrender.com` in `js/main.js` and `maintenance.html`; both APIs in every
  `connect-src` (`_headers` 53 rules, `404.html`); maintenance script hash refreshed. Frontend
  `tests/staging-api-tests.js` 8/8 (8 mutations caught), 69 suites 1710/1710. If the services get other
  addresses, change the three constants in both files and the `connect-src` entries.
- Next action: the owner creates the staging services (ideally with the planned names) and confirms the exact
  addresses.

**P7.2 — Render and Netlify environment configuration** · *NOT STARTED*
- Required: on Render —
  - `NODE_ENV=production`;
  - `JWT_SECRET` (32+ characters), and a different `PAYMENT_SIGNING_SECRET` (32+);
  - `CORS_ORIGINS` and/or `FRONTEND_URL` set to the Netlify origin;
  - `SENDGRID_API_KEY` / `SENDGRID_FROM_EMAIL`, `GOOGLE_CLIENT_ID`, `PAYSTACK_SECRET_KEY`;
  - `PAYSTACK_API_BASE` left unset;
  - **Node 20.9 or newer** (added 2026-11-27): `sharp` 0.35.5 (profile pictures, P3.15) requires it, and
    `package.json` `engines` says `>=20.9.0`; a host on Node 18 would fail to install the server.
- Exists:
  - the rules are enforced by `config-check.js` (P1.2);
  - locally, email runs with `DEV_EMAIL_LOG=true` and no SendGrid: verification works, but links are printed
    to the API console and no email is delivered (section 2).
- Remains: set and verify them on staging, then production, including a real verification email delivered
  through SendGrid.
- Evidence: `config-check.js`, `.env.example`, `mailer.js:34–66`.
- Dependencies & risks: a missing or weak secret stops the server starting (by design); without SendGrid,
  production customers cannot verify their email.
- Next action: at staging.

**P7.3 — Paystack webhook registration** · *NOT STARTED*
- Required: the webhook URL registered in the Paystack dashboard (test mode on staging first).
- Exists: the endpoint (P1.7).
- Remains: registration and a signed test event.
- Evidence: old backlog #2.
- Dependencies & risks: P7.1.
- Next action: at staging.

**P7.4 — Google Sign-In authorised origins** · *NEEDS VERIFICATION*
- Required: OAuth origins configured per environment.
- Exists: Google Sign-In is hidden unless `GOOGLE_CLIENT_ID` is set (locally it is not).
- Remains: configure and test on staging.
- Evidence: old backlog #5, #16b.
- Dependencies & risks: P7.1.
- Next action: at staging.

**P7.5 — Staging verification pass** · *BLOCKED (P7.1–P7.4)*
- Required: P1.13, P1.17, P5.6, the CORS origins and the security headers verified on staging.
- Exists: nothing; there is no staging environment.
- Remains: the whole pass.
- Evidence: —
- Dependencies & risks: P7.1–P7.4; findings may send work back to Phases 1, 3 or 5.
- Next action: after P7.1–P7.4.

### Phase 8 — Final QA and launch
*Objective: launch only after the site is verified end to end on staging, with a rollback plan.*

**P8.1 — Accessibility audit (old backlog #17)** · *NOT STARTED*
- Required: keyboard use, focus visibility, colour contrast (both themes once P3.3 exists), labels and
  landmarks, reduced motion, on storefront and admin.
- Exists: some checks done during individual tasks (e.g. maintenance progress bar ARIA, reduced motion in
  maintenance-tests M73/M76/M77; guide-page contrast choices). No site-wide audit.
- Remains: the full audit and fixes.
- Evidence: no site-wide audit record exists.
- Dependencies & risks: P3.3 changes every colour, so audit contrast after it.
- Next action: schedule after P3.3.

**P8.2 — Performance audit (old backlog #18)** · *NOT STARTED*
- Required: acceptable load times on mobile networks.
- Exists: admin pages skip the catalogue download (`data-catalog="off"`).
- Remains: the audit; P3.11 (23 storefront pages fetch the full catalogue); image sizes (product images
  200–800 px lifestyle shots, old backlog #9).
- Evidence: 2026-11-14 grep (P3.11).
- Dependencies & risks: P3.6 (new photos change image weight).
- Next action: after P3.11 and P3.6.

**P8.3 — Full browser / console / API / link audit (old backlog #19)** · *NOT STARTED*
- Required: every page loads without console errors, broken links or failed API calls, across browsers and phone widths.
- Exists: per-task checks only (e.g. the G-2 run: 50 storefront paths, 0 CSP violations, local).
- Remains: the full audit on staging.
- Evidence: no full audit record exists.
- Dependencies & risks: P7.1.
- Next action: on staging.

**P8.4 — Deployment-readiness audit (old backlog #20)** · *NOT STARTED*
- Required: Netlify, Render, TiDB, Paystack, Google, SendGrid, environment variables and migrations all
  confirmed ready.
- Exists: the pieces are tracked in P5.x, P6.5 and P7.x.
- Remains: a final read-through and sign-off.
- Evidence: —
- Dependencies & risks: everything in Phases 5–7.
- Next action: after P7.5.

**P8.5 — Real end-to-end payment on staging** · *NOT STARTED*
- Required: a full checkout with Paystack (test mode) on staging, settling through both callback and webhook.
- Exists: a full local test payment completed on 2026-10-02 (before the address-validation change).
- Remains: the staging run.
- Evidence: old backlog #16b; no staging evidence.
- Dependencies & risks: P7.3, P2.3. The QA-001 return-address fix (P2.6, complete locally) must be rechecked
  with the real staging origin.
- Next action: after P7.3.

**P8.6 — Rollback plan** · *DRAFTED (2026-11-27) — review and rehearse on staging*
- **2026-11-27:** `docs/ROLLBACK-PLAN.md` — prerequisites (P5.3 backup, last good `origin` commits), code
  rollback first (Netlify / Render previous deploy, a revert on `origin` `main`), migration rollbacks newest
  first with the data each one discards (011, 009, 008, 006 lose data: export first), a full restore as the last
  resort, and a staging rehearsal. Known exception to check on staging: 010's one-review rule may refuse a second
  review that the old code would allow.
- Required: a written way back for code and database.
- Exists: previous `origin` commits; each migration file has a ROLLBACK section.
- Remains: the written plan, including the P5.3 backup and the order to reverse migrations.
- Evidence: migration files.
- Dependencies & risks: P5.3.
- Next action: write before launch.

**P8.7 — Launch** · *BLOCKED*
- Required: production deployment of the verified rebuild.
- Exists: nothing; production runs the pre-rebuild site.
- Remains: everything above.
- Evidence: section 2.
- Dependencies & risks: all of Phases 5–8.
- Next action: none until P8.1–P8.6 are done.

---

## 5. Migration status ledger

| # | File | What it adds | Local | Staging | Production |
|---|---|---|---|---|---|
| 001 | `001_orders_payment_reference_unique.sql` | UNIQUE `orders.payment_reference` | Applied 2026-10-02 | — (no staging) | **Applied and verified** (per the 2026-10-02 backlog; the file itself has no status line) |
| 002 | `002_coupons_active.sql` | `coupons.active` | Applied 2026-10-03 | — | **Not applied** |
| 003 | `003_app_settings.sql` | `app_settings` (maintenance mode) | Applied (date not recorded) | — | **Not applied** |
| 004 | `004_reviews_hidden.sql` | `reviews.hidden` | Applied 2026-10-04 | — | **Not applied** |
| 005 | `005_account_controls.sql` | `users.disabled_at`, `disabled_reason`, `token_version` | Applied 2026-10-07 | — | **Not applied** |
| 006 | `006_order_status_history.sql` | `order_status_history` + backfill | Applied 2026-10-08 | — | **Not applied** (needs TiDB ≥ 6.6 for FK enforcement) |
| 007 | `007_offer_products_unique.sql` | unique offer/product pairs | Applied 2026-10-08 | — | **Not applied** |
| 008 | `008_products_scent_family.sql` | `products.scent_family` | Applied 2026-10-10 | — | **Not applied** |
| 009 | `009_payment_issues.sql` | `payment_issues` | Applied 2026-10-17 | — | **Not applied** |
| 010 | `010_reviews_one_per_customer.sql` | UNIQUE `reviews` (product_id, user_id) (P1.19 / R3) | Applied 2026-11-16 (test DB, then working DB; pre-check 0 duplicates) | — | **Not applied** |
| 011 | `011_user_avatars.sql` | `user_avatars` (customer profile pictures, P3.15 / D14) | Applied 2026-11-23 (test DB and working DB, after a backup dump) | — | **Not applied** |
| 012 | `012_user_avatars_show_on_reviews.sql` | `user_avatars.show_on_reviews` (opt-in, OFF by default) | Applied 2026-11-24 (working and test DB, after dumps) | — | **Not applied** |

- **Local check (2026-11-14):** `information_schema` on the working database has every object from 002–009.
- **Production:** none of 002–009 is applied, so **no feature that depends on them is production-ready**:
  coupons, maintenance mode, review moderation, account controls and token revocation, order history,
  scent families, payment issues.
- **010** (2026-11-16) was applied locally after backup dumps (`NeoFragrances-DB-Backups\pre-010-reviews-20261116-165517`);
  the working database's data was identical afterwards (only the index added). Like 002–009 it is not in production.
- **Not yet written** (candidates; each needs a decision first): `learn_articles` (P3.2), order
  subtotal/discount/shipping and an address snapshot (P1.18), a migration ledger (P5.4). (The profile-picture
  candidate became 011 and 012.) The next free number is 013.

---

## 6. Outstanding decisions and blockers

| # | Decision or blocker | Blocks | Owner |
|---|---|---|---|
| D1 | Release path from `rebuild` to production (P6.6) — **decided 2026-11-27: route A** (staging from `rebuild`, then a pull request into `origin` `main`) | All of Phase 7 and 8 | Owner — decided |
| D2 | Read-only production TiDB version check (P5.2) | P5.1 migrations | Owner approval |
| D3 | Staging hosts (P7.1) | P2.5, P7.x, P8.5 | Owner |
| D4 | Dark-mode design: palette, toggle placement, default, CSP approach (P3.3 / R10, P3.16) | P3.3, P3.16 | Owner |
| D5 | ~~Fragrance Guide placement and nav label (P3.1)~~ — **resolved**: the owner approved "Fragrance Guide" in the main nav, footer and mobile drawer; implemented in `a88a2b6` | — | — |
| D6 | What to show instead of generated descriptions (P3.5) | P3.5 | Owner |
| D7 | Off-machine backup destination (P0.3) | P0.3 | Owner |
| D8 | Security choices: G-5 fail-open (P1.14), G-10 enumeration (P1.15), password minimum (P1.12) | Those tasks | Owner |
| D9 | Offer clock authority (P1.16) | P1.16 | Owner |
| D10 | Order breakdown / address snapshot for launch? (P1.18) | P1.18 | Owner |
| D11 | Production data release for local-only data (P5.5) | P5.5 | Owner |
| D12 | Migration ledger approach (P5.4) | P5.4 | Owner |
| D13 | Brand-name spelling (P4.6) | P4.6 | Owner |
| B1 | Owner content (section 7) | P4.x, P3.6 | Owner |
| B2 | Single-disk backups (P0.3) | Data safety | — |
| D14 | Image storage for uploads (admin product images P3.13, customer profile pictures P3.15 / R9) | P3.13 image upload, P3.15 | Owner |
| D15 | ~~Scrolling reviews: minimum genuine-review threshold and display location (P3.14 / R11)~~ — **resolved 2026-11-16**: minimum 3 (0 hidden, 1–2 static, 3+ moving), existing homepage position, all ratings, visible Pause/Play | — | — |
| D16 | ~~How the QA-001 test checkout was run (device and address) (P2.6)~~ — **resolved**: the owner confirmed an iPhone at `http://172.20.10.3:5500`; QA-001 fixed in `77c3e8b` and verified with order #527 on 2026-11-14 | — | — |
| B3 | ~~Running local API can't be restarted from a non-elevated session (P0.6)~~ — **resolved**: the API was restarted with the LAN origin at 09:19 on 2026-11-14 and confirmed healthy at 11:43 | — | — |
| D17 | ~~Four editorial photographs with unknown source and unverified licence~~ — **RESOLVED by the owner 2026-11-27:** the owner states they hold a licence for `about-cinnamon.jpg`, `about-saffron.jpg`, `guide-vanilla.jpg` and `guide-lavender.jpg` (frontend `04d988c`) and instructed that they be published; recorded in `CREDITS.md` (P3.7) | — | Owner (decided) |
| D18 | ~~Stardom font hosting~~ — **RESOLVED by the owner 2026-11-27:** the owner states they hold a licence for this use and instructed that the font be committed; `fonts/stardom/Stardom-Regular.woff2` is tracked, unmodified (P3.18) | — | Owner (decided) |

---

## 7. Owner-supplied information and content dependencies

Nothing here may be invented; each item waits for the owner.

- **Shipping and delivery facts** — **received 2026-11-17** (ten sections plus the Lapaz, Accra location,
  5.607870, -0.248460, its Apple Maps link and, later, its Google Maps link); **built 2026-11-17** as `shipping.html`
  (P4.1). The map preview (OpenStreetMap embed, inert) is one link to Google Maps at the exact coordinates, with
  separate Google Maps and Apple Maps buttons; CSP `frame-src` gains only `https://www.openstreetmap.org/export/embed.html`,
  and visitors' browsers contact OpenStreetMap (privacy page, P4.2).
- **Delivery fee — RESOLVED by a policy change: product-only payments (owner decision 2026-11-17; BUILT local,
  uncommitted).** The website now charges for products only; NeoFragrances contacts each customer after the order to
  agree the delivery fee for their location and settles it separately. The flat GH₵8 (`SHIPPING_FLAT_PESEWAS`) was
  removed from `pricing.js` (`total = subtotal − discount`), so the cart quote, payment initialisation and the signed
  snapshot all carry the product-only amount; verification is unchanged (Paystack amount must equal the signed total).
  There never was a Legon-specific rule in code. Payments started before the change keep their signed GH₵8 and settle
  exactly as signed (`legacyDeliveryCharged`); historical orders are untouched and still show the GH₵8 as an
  adjustment. A 100%-discount order (GH₵0.00) is now refused with `NOTHING_TO_PAY` before Paystack. Cart, checkout
  notice (owner-approved wording), payment confirmation, confirmation email, admin order view ("Delivery fee: To be
  agreed with customer separately"), FAQ and Shipping page updated. Deploy the backend and frontend together.
- **Delivery phone REQUIRED (owner decision 2026-11-17; BUILT local, uncommitted).** Every delivery address must carry a
  valid phone (`isValidDeliveryPhone`: digits/spaces/hyphens, optional leading "+", 9–15 digits), enforced by
  `POST/PUT /api/addresses` (`PHONE_REQUIRED` / `INVALID_PHONE`) and again at payment start (`ADDRESS_PHONE_REQUIRED`,
  before pricing or Paystack; a phone in the request body is ignored). Addresses saved earlier without one: checkout
  flags them, blocks Pay and asks for the number — saved in place (PUT, ownership-checked) or, if the address is locked
  by an order, on a new copy (POST) so order history is unchanged. The order references the address, which locks once
  used. Admin order view shows the order's delivery phone and calls/WhatsApps it first. No migration (the
  `addresses.phone` column stays nullable for historical rows). The customer profile phone stays optional.
- **Returns policy** — **received 2026-11-16** as a No Refund Policy (`owner-content/2026-11-16-no-refund-policy.txt`); **built 2026-11-17** as `returns.html` (P4.1).
  Support contact details for its placeholders **received 2026-11-17**: email Neofragrances001@gmail.com,
  phone/WhatsApp 0505731824 (`owner-content/2026-11-17-R1-content-review.md`) — for the No Refund Policy and related
  customer-support content only; the footer and Contact page keep Ambitiousn9@icloud.com (owner decision 2026-11-17).
  The policy's two placeholders now carry these details in `returns.html`; no placeholder text is published (P4.1).
- **FAQ** — **received 2026-11-16** (`owner-content/2026-11-16-faq.txt`); **built 2026-11-17** with the owner-approved rewording of three returns answers that conflicted with the
  No Refund Policy (`owner-content/2026-11-17-R1-content-review.md`) (P4.1).
- **Privacy Policy and Terms** — full text or approval (P4.2).
- **Product photos** for the 26 products without an image, plus licence confirmation (P3.6, P3.7).
- **Hero image licence** (`images/hero/hero-banner.jpg`) (P3.7).
- ~~Editorial photographs, Stardom font, login photograph~~ — **resolved by the owner 2026-11-27** (D17, D18 and
  the login photo record): the owner states they hold licences for all of them; recorded in `CREDITS.md` and
  `fonts/README.md`.
- **Product descriptions and fragrance notes** (P4.3).
- **Scent-family research** — owner browser checks of reference sites; batch 2 approval (P4.4).
- ~~**Maceration copy** for the Fragrance Guide (P4.5).~~ — **supplied and approved 2026-11-14**, with the owner's
  original maceration card; added in `a88a2b6` (P3.1, P4.5).
- **Dark-mode design choices** (D4).
- ~~**Scrolling-reviews rules** — minimum genuine-review count and placement (D15, P3.14).~~ — **decided 2026-11-16** (see P3.14).
- **Image-storage choice** for admin and customer uploads (D14, P3.13, P3.15).
- ~~**QA-001 details** — device, address and Paystack reference of the test checkout (D16, P2.6).~~ —
  **supplied 2026-11-14**: iPhone at `http://172.20.10.3:5500`; the retest produced order #527 (P2.6).
- **Production environment values** — set by the owner in Render/Netlify; never shared in documents (P7.2).

---

## 8. Test status

**Release check 2026-11-27 (read-only, final local code: frontend `fe5d191`, backend `0cf6e9b`):** frontend
68 suites 1701/1701; backend database-free 14 suites 530/530; `node --check` on all 171 tracked scripts; 766 local
references checked with exact case, only the 10 Stardom references missing (D18, expected). Guarded suites run on
the final code: `admin-e2e.js` 100/100 and `admin-payment-issues-filters-tests.js` 20/20.

**Full guarded regression 2026-11-27 — all 25 database-backed suites green on the final code** (frontend
`fe5d191`, backend `07a30f9` plus the `restore-app-verify.js` fix below), one at a time on
`nf_test_phase1_20261029` at 127.0.0.1:3308, 18:41–19:23 in a separate window: platform 19/19, admin-api 116/116,
payment 99/99, account-api 52/52, admin-e2e 100/100, review-api 47/47, e2e-checkout 36/36, admin-comparisons 31/31,
account-e2e 62/62, order-status-history 92/92, auth-e2e 31/31, admin-orders-filters 26/26, admin-payment-issues-filters
20/20, offers-behaviour 44/44, maintenance 85/85, offers-multi-product 127/127, scent-family 77/77,
scent-family-admin-e2e 47/47, account-controls 87/87, scent-family-storefront-e2e 62/62, avatar-api 27/27,
review-avatars-api 27/27; then, after the fix and with the laptop online, restore-app-verify 34/34, avatar-e2e 19/19
and review-avatars-e2e 17/17. The working database was identical before and after; the test database returned to its
baseline. In the first pass three did not pass, none from an application defect:
- `restore-app-verify.js` 33/34: its Dashboard check still read only the first `.adm-kpis` panel for "166"; since
  admin redesign Phase 2B that panel holds the period figures and "Active products" is under "Current figures". The
  check now reads every tile (as `admin-e2e.js` 2b does).
- `avatar-e2e.js` 18/19 and `review-avatars-e2e.js` 16/17: only their "no console errors" checks, from
  `ERR_INTERNET_DISCONNECTED` on the external font and icon stylesheets while the laptop was offline. Both passed in
  full on a re-run while online.

**Last full guarded regression: 2026-11-13** — 817/817 across all 17 database-backed suites (816/817 in the first pass; the one failure was a test expectation, corrected in `98bbaa5` and re-run 62/62), one at a time, on
`nf_test_phase1_20261029` at 127.0.0.1:3308. The working database was unchanged.

**P2.2 guarded pass, 2026-11-15 — all 17 database-backed suites green** on the current code (T08, G-2, the
maintenance fixes, R4, QA-001, P3.4, G-8, G-9 and P3.1 included), one at a time on `nf_test_phase1_20261029`;
working database unchanged:

| Suite | Result |
|---|---|
| auth-e2e | 30/30 (first run 28/30, 15c/15d timing; unchanged re-run) |
| account-e2e | 61/61 |
| admin-e2e | 98/98 |
| restore-app-verify | 34/34 |
| offers-behaviour | 44/44 twice, after the A19–A21 wait fix `3aa2803` (41/44 twice before it) |
| maintenance-tests | 85/85 |
| account-controls-tests | 87/87 |
| order-status-history-tests | 92/92 |
| offers-multi-product-tests | 127/127 |
| scent-family-admin-e2e | 47/47 |
| scent-family-storefront-e2e | 62/62 |
| payment-tests | 74/74 |
| account-api-tests | 50/50 |
| admin-api-tests | 112/112 |
| platform-tests | 19/19 |
| scent-family-tests | 77/77 |
| e2e-checkout (P2.3) | 29/29, exit 0, after the expected-stylesheet fix `3975861` (first run 29/29, exit 1 on 12 unlisted font blocks) |

Earlier re-runs between the two passes:

| Suite | Result | Date |
|---|---|---|
| admin-api-tests | 112/112 (guarded) | 2026-11-14 |
| maintenance-tests | 85/85 (guarded) | 2026-11-14 |
| platform-tests | 19/19 (guarded) | 2026-11-14 |
| auth-e2e | 30/30 (guarded, after G-9) | 2026-11-14 |
| account-api-tests | 50/50 (guarded, after G-9) | 2026-11-14 |
| account-e2e | 61/61 (guarded, after G-9; first run 59/61, an overview loading flake) | 2026-11-14 |
| account-controls-tests | 87/87 (guarded, after G-9) | 2026-11-14 |
| Database-free (backend): admin-session 23, auth-rate-limit 51, security-headers 43, payment-reliability 79, payment-issues 84, password-session 33, startup-config 46, money-validation 11, maintenance-guard 22, email-normalisation 18, password-minimum 17; isolated-db-guard 29 | all pass | 2026-11-14 |
| Frontend: maintenance-page 22, storefront-security-headers 34, admin-security-headers 29, admin-maintenance 30, admin-logout 14, admin-payment-issues 30 (one long-standing review observation), product-details-notes 13, password-minimum 14 | all pass | 2026-11-14 |

**2026-11-21 guarded re-runs** (one at a time on `nf_test_phase1_20261029` at 127.0.0.1:3308; working database
unchanged): for P3.19, `offers-behaviour` 44/44, `restore-app-verify` 34/34 and `e2e-checkout` 36/36. Two stale
expectations were then corrected in `40680a2`: `scent-family-storefront-e2e` H2a now counts the homepage section
that the Fragrance Education strip adds at runtime (10 sections), and `offers-multi-product-tests` D34 expects the
current theme's focus ring (wine `#6B2737` in light, `#D4B27C` in dark) instead of the retired gold. After the fix:
`offers-multi-product-tests` 127/127 and `scent-family-storefront-e2e` 62/62 (a first combined run had one C9
navigation-timing failure at low free memory; 62/62 when re-run alone). Database-free backend suites: 13 suites,
490 checks (`payment-reliability` 80; one 78/80 run on timing windows at 0.64 GB free memory, then 80/80 three times).

Every database-backed suite has now been run in its current form (`e2e-checkout.js` first on 2026-11-15, P2.3).
Per-suite detail: `tests/README.md` (some rows stale — P2.4).

---

## 9. Prioritised next actions

0. **Release check follow-ups (2026-11-27):**
   - ~~`engines` to Node ≥ 20.9 for `sharp`~~ — **done 2026-11-27**; Render must match (P7.2);
   - ~~backlog brought up to date (P3.15, P3.20, P5.1 with 011/012, ledger, P7.2, sections 7–8)~~ — **done 2026-11-27**;
   - ~~the full guarded regression on the final code~~ — **done 2026-11-27, all 25 suites green** (section 8);
   - ~~owner decisions before a public push: D17, D18, the login photograph record~~ — resolved by the owner
     2026-11-27 (licences held by the owner). Unpushed: frontend 56 commits, backend 21 (2026-11-27).
1. **Local hygiene:**
   - browser check of LAN access on laptop and iPhone (P0.6; the API side was confirmed at 11:43 on 2026-11-14);
   - **copy the database backups off this machine** (P0.3);
   - ~~investigate QA-001, the missing payment callback page (P2.6)~~ — **done 2026-11-14**: fixed in `77c3e8b`,
     verified with order #527.
2. **Small, safe code fixes** (each needs approval):
   - ~~the product-details `???` notes bug (P3.4)~~ — **done 2026-11-14** (`670d75b`);
   - ~~email normalisation, G-8 (P1.11)~~ — **done 2026-11-14** (`43e3427`, `406d9a1`);
   - ~~the password minimum, G-9 (P1.12)~~ — **done 2026-11-14**, minimum 8 (`dfc6ccd`, `d60f0ef`);
   - ~~stale 009 comments (P6.7)~~ — **done 2026-11-14** (`ff5a9f4`).
3. ~~**Fragrance Education integration (P3.1):** nav, footer, drawer and product-page links, plus the maceration
   section once the copy is approved.~~ — **done 2026-11-15** (frontend `a88a2b6`; P3.1 and P4.5 COMPLETE (Local)).
4. **Owner-approved planned storefront features (recorded 2026-11-15):** R9 profile pictures (P3.15, needs D14),
   R10 customer-facing light/dark mode (P3.3, needs D4; T04 dependency satisfied), R11 scrolling reviews
   (P3.14: D15 decided 2026-11-16; R11 COMPLETE (Local) 2026-11-17, all guarded regression green; uncommitted until owner approval). The admin dark mode is the separate task P3.16.
5. ~~**One full guarded regression pass (P2.2)**~~ — **all 17 suites green 2026-11-15**, including the
   `e2e-checkout.js` positive run (P2.3). The rest of the `tests/README.md` clean-up (P2.4).
6. **Documentation (Phase 6):** READMEs (P6.2), runbook into the repo (P6.4), environment document (P6.5).
7. **Release decisions:** release path (P6.6), then the TiDB check (P5.2), then staging (P7.1–P7.4), then
   migrations on staging, then a production backup (P5.3), then Phase 8.
8. **Owner content (section 7)** in parallel throughout.

---

## 10. Archive — completed milestones (Local unless stated)

- **Original site (pre-rebuild)** — what production runs today: `origin/main` frontend `d673a6c`, backend
  `ec3f18b` (2026-09-30), plus migration 001 (Production).
- **Milestone 1 — Homepage, About, Contact (2026-10-01/02):** premium hero, integrated Special Offers, best
  sellers / new arrivals, editorial content; About and Contact pages (0505731824 · Ambitiousn9@icloud.com ·
  WhatsApp `wa.me/233505731824`). Scent discovery on the homepage followed later via P3.8.
- **Catalogue restoration (2026-10-02):** the local catalogue was restored from a faithful read-only production
  dump: 165 active + 3 soft-deleted products, 2 offers, 2 offer_products; real NULLs, UTF-8 intact. The
  old `products-import.sql` / `offers-import.sql` / `offer_products-import.sql` Desktop files are the damaged
  originals and must never be imported. Production data is never edited by hand.
- **Milestone 3 — Payments (2026-10-02):** server-side pricing (`pricing.js`, integer pesewas), signed order
  snapshot, stock never negative, stored total = amount paid, `/api/checkout` disabled (410), Paystack
  webhook with a shared `settlePayment()`, GH₵ everywhere; a full local test payment completed 2026-10-02.
- **Local authentication fixes (2026-10-02):** registration MX check rejects only a definitive "no mail
  server"; `DEV_EMAIL_LOG` (local only); Google block hidden without `GOOGLE_CLIENT_ID`; open-redirect fix
  (`safeRedirectTarget`). Production still needs SendGrid confirmed (P7.2).
- **Milestone 4 — Customer accounts (2026-10-02):** `GET/PATCH /api/me`, password change, address management,
  richer My Orders, `my-account.html`, `order.html`, track order; `my-orders.html` / `wishlist.html` became
  redirects.
- **Milestone 5 — Admin redesign (2026-10-02):** `requireAdmin` re-reads the role; summary, reports, products
  (archive/restore), stock adjust (atomic, never below 0), orders (cancel restocks and is final), customers,
  reviews; `npm run create-local-admin` (local only). Low stock = 5 or fewer.
- **Offer-expiry tests split (2026-10-03):** `restore-app-verify.js` pins calendar-independent restoration
  facts; time-sensitive behaviour moved to `offers-behaviour.js` with relative windows.
- **Milestone 6 — Admin features (2026-10-03 → 10-17):** coupons (002), maintenance mode (003), review
  hide/unhide (004), account controls (005), order status history (006), multi-product offers (007), scent
  families (008), payment-issue register (009). Fragrance Guide static page (2026-10-09, P3.1).
- **Address validation at payment start (2026-10-30)** — P1.8.
- **Phase 0B — Preserve and stabilise (2026-11-13):** preservation copies and bundles, cold database copies, dumps and
  restore test, `DB_PORT=3308`, 3306 panel lock, runbook, backlog moved into the backend repo, first commits
  and pushes to the `rebuild` remotes.
- **Phase 1 — Security (2026-11-13/14):** G-1 (`77f01b4`, `03262ee`), T04 (`0d3d706`, `98bbaa5`), G-6/G-7
  (`2751520`), G-2 (`bac4433`), T08 (`e45479b`).
- **Phase 2 maintenance work (2026-11-14):** guard case fix (`1143177`), harness fix (`afbbe8a`), R4 maintenance
  auto-return (`8234289`), R3 `HEAD /api/health` (`660176a`).
- **Fragrance Guide integration (2026-11-15):** P3.1 and P4.5 — nav, footer and drawer links, product-page
  glossary links and the maceration section (frontend `a88a2b6`).
