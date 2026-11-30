# Local regression suites

Thirty-five standalone Node test files (no test framework, no shared runner; each
file is run on its own):

- **Twenty-one database-backed suites.** Each starts its **own** `server.js` on a
  private port, runs its checks, then deletes every fixture it created and restores
  stock. **All twenty-one are guarded** (since T04, 2026-11-13): each refuses to start
  without the isolated-database guard and runs only against an isolated `nf_test_*`
  test database on 127.0.0.1:3308 — never the working `neofragrances` database. See
  "Isolated runs of the fourteen converted suites", "Isolated-database run of
  `admin-api-tests.js`", "Isolated-database run of `payment-tests.js`", "Isolated
  harness for `e2e-checkout.js`" and "Isolated run of `review-api-tests.js`". The original
  seventeen passed on 2026-11-15 (P2.2/P2.3); the eighteenth, `review-api-tests.js`
  (storefront roadmap R8), passed 17/17 on 2026-11-16 after the rating-validation fix,
  39/39 after R3 (review integrity, migration 010) and 47/47 after R11 (homepage highlights).
  The nineteenth, `admin-comparisons-tests.js` (admin redesign Phase 2A, 2026-11-24), checks
  the previous-period comparisons; see "Phase 2A: previous-period comparisons". The
  twentieth, `admin-orders-filters-tests.js` (admin redesign Phase 4C, 2026-11-24), checks the
  orders list's status counts and date filter; see "Phase 4C: orders list filters". The
  twenty-first, `admin-payment-issues-filters-tests.js` (admin redesign Phase 10, 2026-11-27),
  checks the payment-issues list's Ghana-day date filter and `needs_review`; see "Phase 10:
  payment issues list".
- **Thirteen database-free suites.** Ten load the real `server.js` with an in-memory fake
  `./db`: `auth-rate-limit-tests.js`, `security-headers-tests.js`,
  `payment-reliability-tests.js`, `payment-issues-tests.js`, `admin-session-tests.js`,
  `password-session-tests.js`, `maintenance-guard-tests.js`, `email-normalisation-tests.js`, `password-minimum-tests.js` and `order-status-email-tests.js`. `startup-config-tests.js` runs `server.js` as child
  processes under `tests/support/no-db-preload.js`, `money-validation-tests.js` loads
  only `pricing.js`, and `periods-unit-tests.js` loads only `periods.js` (see their rows below).
- **One guard self-test**, `isolated-db-guard-tests.js`, which starts no `server.js`
  and opens no database connection.

**Run the whole set.** The table below lists all thirty-five files. It is easy to run
only the database-backed suites and forget the fourteen database-free ones (including
the guard self-test), or the reverse; a regression pass needs both groups.

**Latest results (2026-11-28, store-wide sale, Feature 1: backend working tree on `460611c` with the uncommitted
`pricing.js` / `server.js` changes and the two new suites; frontend working tree on `12a9fe3` with the sale display).**
Full guarded regression, 26 database-backed suites one at a time on `nf_test_phase1_20261029`: the new
`storewide-sale-tests.js` **23/23**, offers-behaviour 44/44, offers-multi-product 127/127, payment 99/99, and every other
suite in full. Three browser suites failed in the full run only because headless Edge started slowly with about 1 GB of
free memory (`admin-e2e` and `e2e-checkout` never reached a page; `auth-e2e` 29/31 at the password-reset step); re-run
one at a time they passed in full: admin-e2e 100/100, e2e-checkout 36/36, auth-e2e 31/31. Database-free: the new
`storewide-unit-tests.js` 30/30 and all 15 existing files passed. The working `neofragrances` database was identical
before and after (17 tables, checksums and auto_increment); the test database returned to its baseline with no
`storewide_*` rows.

**Image fixes (2026-11-28, local working database only):** after the five owner-approved `products.image` changes,
the read-only `node scripts/check-product-images.js` reports 166 live products: 142 with a working photo (exact
letter case), 20 on the bottle drawing (`placeholder.jpg`), 4 known to be waiting, 0 unexpected problems (it exits 1
and names the product when a file is missing or its case differs; checked against a copy with faults).
Re-run afterwards: database-free suites all passed, `storewide-sale-tests.js` 23/23, frontend 70 suites 1741/1741.

**Previous results (2026-11-27, full guarded regression on the final code: backend `07a30f9` plus the
`restore-app-verify.js` fix, frontend `fe5d191`).** All 25 database-backed suites, one at a time on
`nf_test_phase1_20261029` at 127.0.0.1:3308: platform 19/19, admin-api 116/116, payment 99/99, account-api 52/52,
admin-e2e 100/100, review-api 47/47, e2e-checkout 36/36, admin-comparisons 31/31, account-e2e 62/62,
order-status-history 92/92, auth-e2e 31/31, admin-orders-filters 26/26, admin-payment-issues-filters 20/20,
offers-behaviour 44/44, maintenance 85/85, offers-multi-product 127/127, scent-family 77/77, scent-family-admin-e2e
47/47, account-controls 87/87, scent-family-storefront-e2e 62/62, avatar-api 27/27, review-avatars-api 27/27,
restore-app-verify 34/34, avatar-e2e 19/19, review-avatars-e2e 17/17. The 15 database-free files passed as well
(14 suites 530/530 plus `avatar-unit-tests.js` 37/37). The working `neofragrances` database was identical before and
after; the test database returned to its baseline. In the first pass `restore-app-verify.js` gave 33/34 — its
Dashboard check still read only the first `.adm-kpis` panel, which since admin redesign Phase 2B holds the period
figures, so it now reads every tile for "Active products 166" — and `avatar-e2e.js` 18/19 / `review-avatars-e2e.js`
16/17 failed only "no console errors" (`ERR_INTERNET_DISCONNECTED` on external stylesheets while the laptop was
offline); all three passed in full on re-runs.

**Previous results (2026-11-27, admin redesign Phase 10 (Payment issues): backend working tree on
`79e5996` with the Phase 10 changes to `payment-issues.js` (`parseListQuery`) and `server.js`
(`GET /api/admin/payment-issues` adds `needs_review`), uncommitted; frontend working tree on
`bb4ba32` with the Phase 10 page changes).** New guarded `admin-payment-issues-filters-tests.js`
**20/20** on `nf_test_phase1_20261029` (host clock at UTC+14 and UTC-8, database session at
+00:00 / -08:00 / +13:00). All fourteen database-free files passed, including
`payment-issues-tests.js` **89/89** (U7 updated for the new WHERE text; U7b–U7d, AD2b and RC8b
new). The working `neofragrances` database was identical before and after.

**Previous results (2026-11-27, admin redesign Phase 7 (Reviews): backend working tree on
`a1889d9` with the Phase 7 `server.js` change, uncommitted; frontend working tree on `7e16292`
with the Phase 7 Reviews changes).** `GET /api/admin/reviews` now sends each review's
`updated_at`, and `PATCH /api/admin/reviews/:id/hidden` answers with the review's new
`updated_at`, so the page can show "Changed …" (owner decision R1, 2026-11-27, option 1: no
migration; the column is ON UPDATE CURRENT_TIMESTAMP, so it moves on a customer's edit and on
hide / unhide, and the page says so). Guarded on `nf_test_phase1_20261029`, one suite at a time:
`admin-api-tests.js` **116/116** (+2: the list carries `created_at` and `updated_at`; hide
answers with the stored `updated_at`) and `admin-e2e.js` **100/100**. The working
`neofragrances` database was identical before and after.

**Previous results (2026-11-27, admin redesign Phase 6: backend working tree on `d20e3d8` with
the Phase 6 `server.js` change to `GET /api/admin/customers/:id`, uncommitted; frontend working
tree on `20bdaf5` with the Phase 6 Customers changes).** `GET /api/admin/customers/:id` now also
answers for administrator accounts, read-only, and every answer carries `role` (owner decision
D1, 2026-11-27: orders placed from an admin account linked to a 404). The list route stays
customers-only and `PATCH .../disabled` still refuses administrators (409). Guarded on
`nf_test_phase1_20261029` at 127.0.0.1:3308, one suite at a time: `admin-api-tests.js`
**114/114** (the old "admin id → 404" check became "admin id → 200 with role 'admin'", plus
"role 'customer'" and "nonexistent id → 404"), `account-controls-tests.js` **87/87**,
`admin-e2e.js` **100/100**. The working `neofragrances` database was identical before and after
(`CHECKSUM TABLE` of every table and all auto-increments).

**Previous results (2026-11-24, admin redesign Phase 4: backend working tree on `d6f88fb` with
the Phase 4C `server.js` change to `GET /api/admin/orders` and the new suite, uncommitted;
frontend working tree on `04134d9` with the Phase 4A/4B changes).** Guarded on
`nf_test_phase1_20261029` at 127.0.0.1:3308, one suite at a time: `admin-orders-filters-tests.js`
**26/26**, `admin-api-tests.js` **112/112**, `admin-e2e.js` **100/100**,
`order-status-history-tests.js` **92/92**. Database-free: `order-status-email-tests.js` 33/33,
`periods-unit-tests.js` 35/35, `security-headers-tests.js` 43/43, `startup-config-tests.js` 46/46,
`maintenance-guard-tests.js` 22/22. The working `neofragrances` database was identical before
and after (`CHECKSUM TABLE` of every table and all auto-increments). The other database-backed
suites were not re-run for this change.

**Previous results (2026-11-24, admin redesign Phase 2A, backend working tree on `89ed16f`
with `periods.js` and the Phase 2A `server.js` change, uncommitted; frontend `f73312c`).**
Guarded on `nf_test_phase1_20261029` at 127.0.0.1:3308, one suite at a time:
`admin-comparisons-tests.js` **31/31**, `admin-api-tests.js` **112/112**, `admin-e2e.js`
**100/100**. All fourteen database-free files passed (including `periods-unit-tests.js`
**35/35**). The working `neofragrances` database was identical before and after
(`CHECKSUM TABLE` of every table and all auto-increments). The other sixteen
database-backed suites were not re-run for this change; their figures below are from
2026-11-15 / 2026-11-16 unless stated.

**Aggregate status (2026-11-15; `review-api-tests.js` added 2026-11-16).** Every one of the
twenty-nine files that existed then passed on 2026-11-15 against the application code of
that day (the 2026-11-16 review changes in `server.js` — rating validation, then R3's
one-review rule, comment limit, 404s, `/reviews/mine` and the ordering tie-break — and
migration 010 on `nf_test_phase1_20261029` came later; see "Isolated run of
`review-api-tests.js`". Since then they have been run through that suite (39/39),
`security-headers-tests.js` (43/43) and, guarded on 2026-11-16 17:08–17:15 with the R3
frontend served, the three other suites that touch reviews: `admin-api-tests.js` 112/112,
`admin-e2e.js` 98/98 and `account-controls-tests.js` 87/87 — working database identical,
test database changed only in auto-increments): backend application files unchanged
since `ff5a9f4` (2026-11-14, comment-only) and frontend `a88a2b6` (with P3.1). The
groups ran separately, one suite at a time, on the same day:

- the seventeen database-backed suites, guarded on `nf_test_phase1_20261029` at
  127.0.0.1:3308 (P2.2/P2.3): 1,128 checks — eleven browser suites 767, five API suites
  332, `e2e-checkout.js` 29;
- the eleven database-free suites and `isolated-db-guard-tests.js` (P2.4): 456 checks.

Three results needed more than one run, and only test files changed in between: the
first browser pass was 762/767 (auth-e2e 15c/15d timing under load, passed 30/30 on an
unchanged re-run; offers-behaviour A19–A21, fixed in the test by `3aa2803` and then
44/44 twice), and `e2e-checkout.js` passed 29/29 but exited 1 until its expected-
stylesheet list was fixed in `3975861`. Because the groups were separate runs, the
counts are a set of same-day results, not one combined run. The working `neofragrances`
database was identical before and after every database-backed group.

**Earlier record (history).** The previous complete record was **817/817** across the
seventeen database-backed suites on 2026-11-13 (T04, see "Isolated runs of the fourteen
converted suites"), and before that **925/925** across the fourteen suites that existed
on 2026-10-09 (Milestone 6 Phase 6E). Results in the sections below that predate
2026-11-15 describe older code; the table's first figure in each row is the current one.
Two runs of `admin-api-tests.js` from October are kept below for their method: the
safely aborted first controlled run (ADMIN-5E) and the Option 2B runtime verification.
On 2026-10-17 (Phase 3B.9D) a modified copy of `payment-tests.js`, kept outside the repo
under a separate scratchpad guard, passed 68/68 against a restored scratch database;
that is not evidence for the in-repo file.

`e2e-checkout.js` created no `payment_issues` rows in its 2026-11-15 run, so its
`payment_issues` cleanup has still had nothing to remove.

**Test database server moved to port 3308 (2026-10-29).** Since 2026-10-27 the
application's local data lives on a replacement MariaDB instance at `127.0.0.1:3308`; the
old XAMPP server on `3306` is kept frozen as a rollback target and must not receive test
writes. The isolated-database guard (`EXPECTED_PORT`) and the pre-checks in
`admin-api-tests.js`, `payment-tests.js` and `e2e-checkout.js` now require
`DB_PORT=3308` and refuse `3306`. Isolated `nf_test_*` databases must be provisioned on
the 3308 instance. Earlier results below that name `:3306` were recorded on the old
server before the move. Database-free baseline re-run the same day (current code):
`auth-rate-limit-tests.js` 51/51, `security-headers-tests.js` 41/41,
`payment-reliability-tests.js` 66/66, `payment-issues-tests.js` 84/84,
`admin-session-tests.js` 23/23, `isolated-db-guard-tests.js` 28/28 before the port change
and 29/29 after it (one added case: an identity reporting port 3306 is refused); run
logs kept outside the repo.

`account-controls-tests.js` scored 86/87 in the 925/925 run. A87 hard-coded the old local
wishlist count of 3, but the accepted baseline has been **0** since 2026-10-09. That one
expectation was corrected to 0, and a focused rerun of the suite passed 87/87. The other
thirteen figures come from the full run.

Previously: **798/798** (2026-10-08), across thirteen suites, before
`offers-multi-product-tests.js` existed.

Previously: **701/701** (2026-10-08), across twelve suites, before
`order-status-history-tests.js` existed.

Previously: **614/614** (2026-10-04), across eleven suites, before
`account-controls-tests.js` existed.

## The suites

| File | Covers | API port | CDP port | Last known green |
|---|---|---|---|---|
| `payment-tests.js` | Cart quote, Paystack initialize, `/api/payments/verify` integrity (amounts, signed metadata, idempotency, stock, coupons, offers), and the `POST /api/payments/webhook` signature + idempotency cases | 5055 | — | **74/74** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1; Paystack mocked on 127.0.0.1:5099; as documented, it bumps `updated_at` on the products it borrows — #14, #20, #21 in the test database; stock unchanged). Earlier: 68/68 (2026-10-19; 0 failed, exit code 0 — one guarded run of the in-repo file against the isolated test database `nf_test_payment_20261019`, Paystack mocked on 127.0.0.1:5099; see "Isolated-database run of `payment-tests.js`" below. Earlier 68/68 figures were older-code runs) |
| `e2e-checkout.js` | Cart → checkout → payment callback in headless Edge (functional only: the Google Fonts and Font Awesome stylesheets are blocked on purpose). Isolated test database only; see "Isolated harness for `e2e-checkout.js`" | 5055 (mock Paystack 5099) | 9334 | **29/29** (2026-11-15, P2.3: first positive run of the current harness; isolated `nf_test_phase1_20261029` on 3308, guarded, mock Paystack on 127.0.0.1:5099; backend `3975861`, frontend `a88a2b6`; exit 0, 36 expected stylesheet blocks, 0 unexpected. The callback page shows the confirmed order, clears the bag and stays idempotent on reload — the three checks that failed on 2026-10-30 (26/29), before the QA-001 fix `77c3e8b`. The first 2026-11-15 run also passed 29/29 but exited 1 on 12 unexpected blocks: the Google Fonts URL that `css/style.css` loads with `@import` was missing from the expected list, added in `3975861`. Evidence: `NeoFragrances-DB-Validation\p23-e2e-checkout-rerun-20261115-102437\`). Earlier: 29/29 was recorded for the older version, which used the working database; it is not evidence for the current file |
| `auth-e2e.js` | Register / verify / login / password reset (`DEV_EMAIL_LOG=true`, no Paystack, Google or SendGrid keys) | 5055 | 9336 | **30/30** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1; the first run was 28/30 under load — 15c/15d read the reset result 2.5 s after submitting, before the reset had finished (old and new password both logged in, 200/200); an unchanged re-run passed 30/30). Earlier: 30/30 (2026-11-14, after G-9 password minimum: checks 14/14b now expect "at least 8", and 14c/14d were added — a 7-character password is refused in the register form and by the API; isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 28/28 (2026-11-14, after G-8 email normalisation: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 28/28 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 28/28 |
| `account-api-tests.js` | Milestone 4 account API + access control | 5056 | — | **50/50** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 50/50 (2026-11-14, after G-9 password minimum: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 50/50 (2026-11-14, after G-8 email normalisation: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 50/50 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 49/49 |
| `account-e2e.js` | Milestone 4 My Account pages in headless Edge | 5057 | 9337 | **61/61** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 61/61 (2026-11-14, after G-9 password minimum: isolated `nf_test_phase1_20261029` on 3308, guarded; the first run after G-9 was 59/61 under load — checks 2/2b read the overview while its counts still showed the loading placeholder; an unchanged re-run passed 61/61). Earlier: 61/61 (2026-11-14, after G-8 email normalisation: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 61/61 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 61/61 |
| `admin-api-tests.js` | Milestone 5 admin API + Milestone 6 coupons and review moderation (products, orders, reviews, offers, stock, coupon CRUD, review hide/unhide) | 5058 | — | **116/116** (2026-11-27, admin redesign Phase 7: the review list carries `updated_at` and hide / unhide answers with it; isolated `nf_test_phase1_20261029` on 3308, guarded; working database identical before and after). Earlier: 114/114 (2026-11-27, admin redesign Phase 6: an admin id on `GET /api/admin/customers/:id` now answers 200 with `role` 'admin' instead of 404; isolated `nf_test_phase1_20261029` on 3308, guarded; working database identical before and after). Earlier: 112/112 (2026-11-24, after admin redesign Phase 2A — the summary and reports routes changed; isolated `nf_test_phase1_20261029` on 3308, guarded; working database identical before and after). Earlier: 112/112 (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 108/108 (2026-10-17, ADMIN-5F; 0 failed, exit code 0 — one controlled run against the isolated test database `nf_test_admin_api_20261017`, not the working `neofragrances` database; see "Isolated-database run of `admin-api-tests.js`" below). 108/108 again on 2026-10-19 (Option 2B runtime verification, same database, exit code 0). T08 (2026-11-14) added 4 checks: a product price of 289.15 and an edit to 1.15, a coupon amount of 289.15 and a percentage of 4.35 are accepted and stored exactly. **112/112** (2026-11-14, one guarded run on `nf_test_phase1_20261029` at 127.0.0.1:3308, exit code 0; the working `neofragrances` database identical before and after, the test database's counts and checksums identical — only auto-increments advanced) |
| `admin-e2e.js` | Milestone 5 admin pages + the Coupons page + review hide/unhide + the Phase 6 multi-product offer editor (section 8) in headless Edge. Since admin redesign Phase 1A (2026-11-24): 8i Coupons under "Promotions", 8i2 Log out only in the account menu, 8i3 the collapsible rail | 5059 | 9339 | **100/100** (2026-11-24, after Phase 2A, with the Phase 1A/1B frontend and the chart fix `f73312c`; isolated `nf_test_phase1_20261029` on 3308, guarded. An earlier run the same day, before the customer-history correction, was 99/100 with only 0.68 GB of free memory: check 9 (reports chart + best seller) failed while that run's screenshot showed both rendered; an unchanged re-run passed 100/100). Earlier: 100/100 (2026-11-24, Phase 1A). Earlier: 98/98 (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 98/98 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 98/98 |
| `restore-app-verify.js` | Catalog-restoration **fidelity** only: counts, prices, UTF-8, NULLs, exact offer rows. No time-sensitive offer liveness — see `offers-behaviour.js` | 5060, 5070 | 9340 | **34/34** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 34/34 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 34/34 |
| `offers-behaviour.js` | Offer **behaviour**: live / expired / scheduled / disabled, the expiry boundary, status precedence, storefront sale pricing. Own DB-clock-relative fixtures. A23 waits (up to 10 s) for the sale price to reach the catalogue card instead of reading it after a fixed 800 ms | 5066 | 9341 | **44/44** (2026-11-15, twice, after `3aa2803`: A19–A21 now wait up to 15 s for the special-offers render — the featured banner, or the no-offers state — instead of reading after a fixed 2 s; assertions unchanged. Before the fix the same P2.2 run gave 41/44 twice: offers.js renders only after productsReady (the whole catalogue) and `/api/offers/active`, which took up to ~11 s after navigation; a timeline diagnostic showed the banner appears late and never disappears. P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 44/44 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 44/44 |
| `platform-tests.js` | CORS allowlist + `GET /api/health` (three server instances) | 5063, 5064, 5065 | — | **19/19** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 19/19 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 19/19 |
| `maintenance-tests.js` | Maintenance mode: the global guard, the bypass list, the admin toggle, the TTL cache, and fail-open on a settings read failure | 5067, 5068 | 9342 | **85/85** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 85/85 (2026-11-14, guarded on `nf_test_phase1_20261029` at 3308, after the maintenance-guard case fix: M26a–d added — payment initialization and other customer routes in other casings get the maintenance 503, `PATCH /API/ME` is blocked and changes nothing, bypass routes in other casings still answer. Harness hardened the same day: every CDP command has a 15 s timeout, screenshots cannot hang the run, M27 polls up to 15 s for the redirect, and Edge starts with sync and background networking off — a fresh profile had opened a sync dialog that hung an earlier run). Earlier: 81/81 (2026-11-13, T04) |
| `review-api-tests.js` | Customer review API (storefront roadmap R8 + R3 + R11, 2026-11-16): `GET` / `POST /api/products/:id/reviews`, `GET` / `PUT /api/products/:id/reviews/mine` and the homepage `GET /api/reviews/highlights` (R11: visible reviews with text of active products, any rating, short reviewer names only, at most 24) — login required; only a JSON whole number 1–5 is a rating (strings including `"4"`, decimals, 0, >5, booleans, null, arrays, objects, a missing rating and an empty body are refused before anything is stored or recalculated); one review per customer per product (409 `REVIEW_EXISTS`; migration 010's UNIQUE index); comments are text of at most 1,000 characters; unknown / archived products → 404; verified purchase from real orders, ignoring cancelled ones; editing own review (moderation unchanged); client-supplied flags ignored; hidden reviews never served; newest first with a stable tie-break; no account data beyond the reviewer's name; product totals recalculated. Needs migration 010 on the test database | 5093 | — | **47/47** twice (2026-11-16 R11, with the H1–H8 highlight checks). Earlier: **39/39** twice (2026-11-16 R3, isolated `nf_test_phase1_20261029` on 3308 with migration 010, guarded, run on its own). Earlier: 17/17 (R8, after the rating-validation fix); first run 11/15 found that defect — see "Isolated run of `review-api-tests.js`" |
| `account-controls-tests.js` | Account Controls: customer disable / enable, token-version invalidation, the account-status cache, local + Google login and password-reset behaviour, the payment-settlement exception, the admin control, and disabled-session handling in the storefront | 5071, 5072 | 9343 | **87/87** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 87/87 (2026-11-14, after G-9 password minimum: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 87/87 (2026-11-14, after G-8 email normalisation and the admin render waits: isolated `nf_test_phase1_20261029` on 3308, guarded). An earlier run the same day, before the render waits, was 77/87 under load: A68 read `/admin/customer.html` while it still showed its loading skeleton, and A69–A77 cascaded. An unchanged re-run then passed 87/87. A68 and A74/A75 now wait (up to 20 s) until the page is no longer `aria-busy` and has rendered. Earlier: 87/87 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded); 87/87 |
| `order-status-history-tests.js` | Order Status History: the migration 006 schema and backfill, the admin status-transition rules (forward / cancel / backward-with-note / final), one history row per real change, atomicity with the restock, the customer and admin history views, and both order pages in headless Edge | 5073 | 9344 | **92/92** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 92/92 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 92/92 |
| `offers-multi-product-tests.js` | Multi-product offers (Phase 6A-6D): migration 007's UNIQUE (offer_id, product_id), `items[]` create / update (1-50 products, atomic, per-item validation), the grouped admin listing, the lowest-live-price rule on every storefront surface and in the cart, the admin offer editor, and the "+N more in this offer" banner / spotlight. Never touches offer 1, offer 30002 or real products | 5074 | 9345 | **127/127** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 127/127 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 127/127 |
| `scent-family-tests.js` | Scent family (Stage A, API only): migration 008's `products.scent_family` (nullable, CHECK, no backfill); `PATCH /api/admin/products/:id/scent-family` and the all-or-nothing bulk `PATCH /api/admin/products/scent-family` (1-100 products) — every family, explicit null, malformed values / ids / payloads, archived and missing products, auth, a forced mid-write failure rolled back, only `scent_family` changing (updated_at kept), PUT keeping the family. Never touches real products | 5075 | — | **77/77** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 77/77 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 77/77 (focused run, 2026-10-10) |
| `scent-family-admin-e2e.js` | Scent families admin page (Stage B), in headless Edge: nav registration, the five tiles against real counts, search + family / unassigned / stock filters, 30-per-page pagination, single assign / reassign / unassign with Undo and the in-flight state (no duplicate request), an archived-elsewhere product, bulk assign through the confirmation (exact ids + family on the wire), cancel, the 100-product cap, a refused bulk request with no false success, expired session and non-admin, the existing product editor keeping the family, 390px / 1366px. Never touches real products | 5076 | 9346 | **47/47** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 47/47 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded). Earlier: 47/47 (focused run, 2026-10-10) |
| `scent-family-storefront-e2e.js` | Shop by Scent Family storefront (Stage C2), in headless Edge: each family filter returns only its products (case-normalised, URL kept, combined with stock, facet lists only the four families); invalid / legacy / empty / space-padded `?scent=` values show a "not found" state (never the full catalogue, never echoed, kept across a refresh) with a removable chip and family links; an empty family's own empty state; the unfiltered catalogue and search unchanged; the homepage section hidden until all four families have ≥ 5 active in-stock classified products (stock / archived / unclassified edges), exactly four photo cards once eligible, hidden on product-API failure or empty data; existing homepage sections intact; 1366 / 820 / 390 px, Tab focus ring, reduced motion. Never touches real products; image files checksummed. Since 2026-10-13, after the owner's classifications were written to the local database, an isolated mode hides non-fixture families in the browser and six further checks compare against the real catalogue | 5077 | 9347 | **62/62** (2026-11-15, P2.2 full regression: isolated `nf_test_phase1_20261029` on 3308, guarded, one suite at a time; backend `78f2541`/`3aa2803`, frontend `a88a2b6` with P3.1). Earlier: 62/62 (2026-11-13, T04: isolated `nf_test_phase1_20261029` on 3308, guarded; after the H2a correction — H2a now counts only homepage sections outside the shared `.site-header` / `.site-footer`, which `layout.js` renders in place of the placeholders; the first T04 pass was 61/62 because the footer's `nf-footer-updates` section was counted). Earlier: 62/62 (focused run, 2026-10-13, after that test fix; recorded in the 2026-10-13 test-fix records kept outside the repo, not a saved log here. Earlier: 56/56 on 2026-10-10. Older code: predates Stage B, ADMIN-3 and migration 009) |
| `auth-rate-limit-tests.js` | Login + registration rate limiting (Roadmap Task 3). Unit tests of `rate-limit.js` with an injected clock (threshold, Retry-After, expiry, `clear`, the key cap, the unchanged existing modes; the login throttle's Tier A / Tier B rules, including "a success clears Tier A but never Tier B"), then the real `server.js` **in this process**: Tier A (5 failures per IP + normalised email), Tier B (30 failures per IP), 429 JSON + `Retry-After`, blocked requests never reaching the account lookup, 400 and 403 not counted, registration 10 per IP per hour enforced before validation / MX lookup, and the track-order limiter unchanged. **Database-free:** `./db` is replaced in the require cache by an in-memory fake that refuses writes and unknown queries, `DB_PORT` is forced to 1, and outbound `fetch` and MX lookups are refused and recorded. Client IPs are simulated with `X-Forwarded-For`, which only works because nothing sits in front of a local server | 5079 | — | **51/51** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys)). Earlier: 51/51 (2026-11-14, after G-9: R1 now expects the "at least 8" short-password message). Earlier: 51/51 (2026-10-15; re-run 51/51 on 2026-10-17 after migration 009 was applied locally, with `.env` blocked — in-memory database mock) |
| `security-headers-tests.js` | API security headers (Roadmap Task 4, backend Phase A, `security-headers.js`): `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, the API CSP, COOP, CORP and `X-DNS-Prefetch-Control` on successful, private, CORS-preflight, malformed-JSON, 404, 429 and maintenance-503 responses; `X-Powered-By` absent; HSTS (`max-age=86400`) only when `X-Forwarded-Proto` says HTTPS; `Cache-Control: no-store` on the private route groups (`/api/me`, `/api/my-orders`, `/api/addresses`, `/api/wishlist`, `/api/admin/*`, `/api/payments/*`, case-insensitive, whole segments) and never on public catalogue routes; CORS and both rate limits unchanged. Express's default 404 handler replaces the CSP with its own `default-src 'none'` on the page it writes; the suite asserts that real value. Since G-7 (2026-11-13) malformed JSON is answered by the app's JSON error handler instead (400 `INVALID_JSON`, the API's own CSP, no stack trace — I15b/I16b). **Database-free**, same method as `auth-rate-limit-tests.js` (fake `./db`, `DB_PORT=1`, outbound `fetch` and MX lookups refused) | 5080 | — | **43/43** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys)). Earlier: 43/43 (2026-11-13, after G-7: I15/I16 now expect the API's own headers and I15b/I16b a JSON `INVALID_JSON` body; `.env` blocked). Earlier: 41/41 (2026-10-15; re-run 41/41 on 2026-10-17 after migration 009 was applied locally, with `.env` blocked — in-memory database mock) |
| `payment-reliability-tests.js` | Payment reliability, Stage A (PI-01 / PI-02 / PI-07): Paystack verification classified as success / pending (`pending`, `ongoing`, `processing`, `queued`) / failed (`failed`, `abandoned`, `reversed`) / temporary (timeout, network reset, HTTP 404 / 429 / 5xx, invalid JSON, malformed or unrecognised answers); the callback's 201 / 200 / 202 `PAYMENT_PENDING` / 400 / 503 `PAYMENT_VERIFY_UNAVAILABLE` / 409 / 500 `SETTLEMENT_ERROR` answers; the webhook's 200 vs 503 / 500 retry policy (duplicate, pending, outage then recovery, DB failure, definitive failure, bad signature, unrelated event); every integrity check (reference, currency, amount, signed snapshot, other customer); rollback + lock release on a DB failure; the 10 s verify and 15 s initialize timeouts (really waited, in parallel); and `neofragrances-frontend/js/payment-result.js` in a vm sandbox (bag cleared only on a confirmed order, bounded pending re-checks, never invited to pay again while uncertain). **Database-free and network-isolated:** an in-memory fake `./db` with real transaction rollback, `DB_PORT=1`, a mock Paystack on 127.0.0.1:5082 with a fake key, every other outbound request refused. Takes about 20 s. Since QA-001 (2026-11-14) it also checks which storefront Paystack is told to return the customer to (CB1–CB8; `CORS_ORIGINS` is set to an iPhone-LAN origin and a stand-in production origin). Since Stage B it also simulates migration 009 **not** being applied: every `payment_issues` statement fails as "table doesn't exist", and every payment response must stay unchanged (B2) | 5081, 5082 | — | **79/79** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys); about 16 s with the real timeout waits). Earlier: 79/79 (2026-11-14, after QA-001: CB1–CB8 check the `callback_url` sent to Paystack — an allowed laptop, iPhone-LAN or production-style origin is returned to itself; unapproved or look-alike origins, no Origin, and Host/Referer/X-Forwarded-* headers all fall back to `FRONTEND_URL`; the path is always `/payment-callback.html`. Mutation runs restoring the old `FRONTEND_URL`-only line, trusting any Origin, or trusting `X-Forwarded-Host` each fail. Also 71/71 earlier the same day). Earlier: 66/66 (2026-10-17; 0 failed, 0 skipped — first run after the Stage B review corrections, and again 66/66 the same day after the lowercase-only payment-reference pattern change, with `.env` blocked; in-memory database mock + local mock Paystack, so not evidence of MariaDB/TiDB behaviour) |
| `payment-issues-tests.js` | Payment-issue register + admin recovery (Stage B, `payment-issues.js`, migration 009 — applied LOCAL ONLY 2026-10-17): which settlement outcomes create an issue (sold out, archived product, deleted address, coupon used up, verified integrity mismatches, database error after verification, signed-webhook temporary/pending) and which never do (callback-only problems, unknown/invalid references, wrong user, definitive failures, unrelated/forged webhooks); evidence precedence (`paystack_verified` never downgraded); invalid snapshots never supply user/expected total; the existing-order guard; automatic resolution on settlement; resolved issues frozen; an issue-store outage never changing a payment response; PI-06 address/product codes; admin list/detail/retry/resolve (requireAdmin 401/403, filters, 409 RETRY_NOT_ALLOWED / ALREADY_RESOLVED / ORDER_EXISTS / RETRY_IN_PROGRESS, no manual "settled"); a promise-gated race of admin retry + webhook past the existing-order check with GET_LOCK granted to both (one order, stock once); the summary badge with the table missing; no card/authorization data, signatures, snapshot or email stored or returned. Review corrections (U10–U13, RC1–RC9): integer/digit-string amounts only, no amount/currency on a reference mismatch, deleted-address issues not retryable, admin-facing retry messages, the original blocking reason kept through pending/temporary/database-error retries, resolve refused during a running retry of the same issue (409 RETRY_IN_PROGRESS), and an order committed after a manual decision linked without rewriting the decision and flagged as `manual_resolution_conflict`. **Database-free and network-isolated** (fake `./db` with a per-transaction undo log, `DB_PORT=1`, mock Paystack on 127.0.0.1:5084). Proves application logic only — not migration 009, real isolation/locking or TiDB `GET_LOCK` | 5083, 5084 | — | **84/84** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys)). Earlier: 84/84 (2026-10-17; 0 failed, 0 skipped — corrected suite including U10–U13 and RC1–RC9, plus payment-reference boundary tests B1–B8 and case-validation tests C1–C4, confirmed 84/84 again after migration 009 was applied locally, with `.env` blocked; in-memory database mock + local mock Paystack, so not evidence of MariaDB/TiDB behaviour) |
| `admin-payment-issues-filters-tests.js` | Payment issues list (admin redesign Phase 10, 2026-11-27), `GET /api/admin/payment-issues`: **PI1** — `?from` / `?to` are inclusive Africa/Accra calendar dates turned into epoch boundaries in Node (`payment-issues.js` `parseListQuery`) and compared with `FROM_UNIXTIME(?)`, `to` exclusive at the next Accra midnight; an impossible date is refused (400, its field). **10B** — `needs_review` counts, across all issues, those resolved by hand while an order exists for the same payment. Server started twice (host UTC+14 and UTC-8); the SQL is also checked with the database session at +00:00, -08:00 and +13:00. Guarded, isolated `nf_test_*` only; fixtures removed, counts back to baseline. | 5088 | — | **20/20** (2026-11-27) |
| `storewide-sale-tests.js` | Store-wide sale (owner decisions 2026-11-27), guarded, server on :5089 (not 5060/5061: fetch refuses those "bad ports") with a mock Paystack on :5062: admin endpoints (401/403, 9 invalid saves refused, preview), saving on 20%, the public flag, `/api/products` and `/api/wishlist` sale fields with `products.price` unchanged, `/api/offers/active` best price, the cart quote (best single price per line, never stacked), coupons refused while on (quote and payment start; coupon not used), payment start and verification at the sale prices, a price signed during the sale honoured after it is switched off, switching off keeps the percentage, coupons work again, archived products, a malformed stored value. Restores both `storewide_*` settings rows exactly. **23/23** (2026-11-28) |
| `admin-session-tests.js` | Admin session lifetime and server-side logout (ADMIN-3): admin tokens signed for 12 hours and customer tokens for 7 days (password and Google sign-in), and `POST /api/admin/logout` revoking the admin's existing tokens by bumping `token_version` in a transaction. **Database-free and network-isolated**, same method as `auth-rate-limit-tests.js`: fake `./db` with an undo log, `DB_PORT=1`, Google's token check stubbed, outbound `fetch` and MX lookups refused. Password change / reset session revocation is covered by `password-session-tests.js` | 5086 | — | **23/23** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys)). Earlier: 23/23 (2026-10-17, after the ADMIN-3 `server.js` change, with `.env` blocked; run log saved outside the repo; in-memory database mock, so not evidence of MariaDB/TiDB behaviour) |
| `password-session-tests.js` | Password change and reset end existing sessions (G-1, 2026-11-13): `POST /api/me/password` and `POST /api/reset-password` bump `token_version` in a locked transaction and seed the account-status cache, so every earlier token of that account is rejected at once (the session that made a change gets a fresh token; admins keep a 12-hour lifetime); a change withdraws outstanding reset links; a reset link is consumed exactly once (conditional update; two concurrent uses → one 200, one 400), is refused for a disabled account with the generic answer, and older sibling links stop working; commit failures roll back (hash, version, link) and keep old sessions; Google-only accounts (PASSWORD_NOT_SET on change; a reset makes them `local`); malformed input → 400, never 500; nothing secret printed. **Database-free and network-isolated**, same method as `admin-session-tests.js` (fake `./db` with an undo log, `DB_PORT=1`, outbound `fetch` and MX lookups refused). Proves application logic only — not MariaDB/TiDB row locking | 5087 | — | **33/33** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys)). Earlier: 33/33 (2026-11-13, with `.env` blocked; a mutation run without the cache seeding fails C6/C7/C12) |
| `startup-config-tests.js` | Startup configuration checks and JSON error responses (G-6 / G-7, 2026-11-13, `config-check.js`): unit tests of the pure check (JWT_SECRET always required; in production — `NODE_ENV=production` or on Render — JWT_SECRET ≥ 32 characters and PAYMENT_SIGNING_SECRET set, ≥ 32 characters and different from JWT_SECRET; on Render NODE_ENV must be `production`; outside production a missing PAYMENT_SIGNING_SECRET is only a warning; several problems reported at once; messages never contain values); then the real `server.js` as child processes: each bad configuration exits with code 1 before listening and names the problem, a development and a production (Render) configuration start, and malformed JSON (400 `INVALID_JSON`), an oversized body (413 `PAYLOAD_TOO_LARGE`) and an unsupported Content-Encoding (4xx `BAD_REQUEST`) are answered with JSON and no stack trace in both modes; unknown routes keep the default 404; no secret value in any output. **Database-free and network-isolated:** the children run under `tests/support/no-db-preload.js` (dotenv stubbed and `.env` blocked, so they see only the variables the suite sets; MySQL only to 127.0.0.1:1; loopback-only listen and fetch; no MX) | 5088, 5089 | — | **46/46** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; its children run under `no-db-preload.js`, which blocks `.env`). Earlier: 46/46 (2026-11-13) |
| `money-validation-tests.js` | Money validation accepts every 2-decimal value (T08 / audit E5, 2026-11-14): `hasAtMost2dp` in `pricing.js` accepts every value from 0.01 to 100,000.00 and from 999,000.00 to 1,000,000.00 as the admin forms send it, and `toPesewas` gives its exact cents; values such as 289.15, 1.15, 4.35 and 0.29 (whose x100 is not an exact float, so the old `Math.round(n * 100) === n * 100` check rejected them) pass; every 3-decimal value from 0.001 to 200.000 with a non-zero third decimal, NaN and infinities are rejected; `server.js` imports the helper, uses it for product prices, coupon amounts and percentages and offer prices, and has no exact float comparison left. **Database-free and network-free:** loads only `pricing.js` and reads `server.js` as text | — | — | **11/11** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; loads only `pricing.js` and reads `server.js` as text). Earlier: 11/11 (2026-11-14; mutation runs restoring the exact check in the helper, the product validator or the coupon validator each fail 2 checks) |
| `storewide-unit-tests.js` | Store-wide sale price rules in `pricing.js` with a fake `db` (no database): percentage parsing (1–90 whole numbers), the on/off switch, half-up pesewa rounding, best single price (offer vs sale, a tie keeps the offer, 90% beats an offer), malformed settings mean no sale, an unreadable setting fails the pricing, coupons refused before any coupon lookup (A2), archived / out-of-stock unchanged, `quoteForClient` fields and the snapshot unit price. **30/30** (2026-11-28); 8/8 mutations caught |
| `maintenance-guard-tests.js` | Maintenance guard and path spelling (Phase 2 step 1, 2026-11-14). Express matches routes case-insensitively, so before this fix any casing of `/api` other than lowercase (`/API/payments/initialize`, `/aPi/register`) walked past the maintenance guard; the guard now lower-cases the path. With maintenance ON (fake settings row, cache invalidated): 21 blocked routes in several casings, payment initialization in 4 spellings included, answer 503 `MAINTENANCE_MODE` with `Retry-After: 600`; trailing-slash, double-slash and percent-encoded spellings are refused or unrouted, never served; 16 bypass routes in several casings (health, status probe, login, `GET /api/me`, admin API, payment verification, webhook) still answer, and uppercase admin paths still need an admin (401). With maintenance OFF, other casings route exactly as before. R3 (2026-11-14): `HEAD /api/health` is bypassed too, for monitors that probe with HEAD — it answers 200 during maintenance in any casing — while HEAD on every other route (catalogue, offers, `/api/me`, the status probe, payment verification) still gets the maintenance 503. **Database-free and network-isolated**, same method as `security-headers-tests.js` (fake `./db` that refuses writes and unknown queries, `DB_PORT=1`, outbound `fetch` and MX lookups refused) | 5090 | — | **22/22** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys)). Earlier: 22/22 (2026-11-14, after R3: G12a/G12b added; removing the HEAD bypass fails G12a, bypassing every HEAD request fails G12b). Earlier: 20/20 (a mutation run with the old case-sensitive guard line fails G5/G6/G7: 10 of 21 blocked routes and 2 odd spellings got through) |
| `order-status-email-tests.js` | Order status emails (storefront roadmap R7, 2026-11-21, `mailer.js` `orderStatusEmailContent` / `sendOrderStatusEmail`, `server.js` `notifyOrderStatusChange` after `PATCH /api/admin/orders/:id/status`): email content for each status (Processing, Shipped, Delivered, Cancelled; none for Pending, unknown or inherited property names), HTML escaping, links from `FRONTEND_URL`, approved support contacts, wording that promises no delivery time, refund or remedy, the Delivered email repeating the No Refund Policy 24-hour rule; exactly one email per committed change; none for a repeated, rejected (409), invalid (400), unauthorised (401/403), unknown (404) or rolled-back (500) change, or a change to Pending; the admin note never reaches an email or a log line; a failing customer lookup or a failing Brevo request never fails the status change, and the admin answer does not wait for the email (a 1.5 s email step, answer under 1 s); status history still written. **Database-free and network-isolated**, same method as `admin-session-tests.js` (fake `./db` with an undo log, `DB_PORT=1`, `DEV_EMAIL_LOG=true` so emails are counted from the console; one check sets `BREVO_API_KEY` at run time to drive the real Brevo path, whose request is refused; switched from SendGrid 2026-11-30) | 5094 | — | **33/33** (2026-11-30, Brevo switch, with nothing set; no database running). Earlier: 33/33 (2026-11-21, first run on backend `84f71da` + R7, with nothing set; no database running; 8/8 mutation runs caught: no call, awaited before the answer, sent before the commit, Pending fallback, failure escaping, unescaped name, refund promise, inherited property names) |
| `brevo-mailer-tests.js` | Brevo email provider (2026-11-30, `mailer.js` `sendViaBrevo`): each of the four emails (verification, password reset, order confirmation, order status) sends exactly one `POST https://api.brevo.com/v3/smtp/email` with the key only in the `api-key` header, `sender` {NeoFragrances, `BREVO_SENDER_EMAIL`}, one recipient, `subject`, `htmlContent` and a timeout signal; subjects, links and HTML escaping unchanged; settings read at send time and trimmed; missing key or sender → error and no request; the retired `SENDGRID_*` / `EMAIL_USER` settings never send (no fallback); 401 / 402 / non-JSON / timeout / network errors become short server-side errors with the key and any email address removed; `BREVO_SANDBOX=true` adds `X-Sib-Sandbox: drop` locally and is ignored in production and on Render; `DEV_EMAIL_LOG` prints locally only while Brevo is unset and never in production; startup notices; `mailer.js` code has no SendGrid reference. **Network-free, no server, no database**: `fetch` is stubbed before `mailer.js` loads and any other URL fails the run | — | — | **30/30** (2026-11-30, first run, with nothing set; 8/8 mutation runs caught: no key redaction, no address redaction, sandbox allowed in production, no timeout, provider errors ignored, Bearer header, DEV_EMAIL_LOG overriding Brevo) |
| `email-normalisation-tests.js` | Email normalisation (G-8, 2026-11-14). Register, login, resend verification and forgot password trim and lower-case the email once (`normalizeEmail`), look accounts up with `LOWER(email)` so an account stored with capitals by older code still matches whatever the column collation, and store new registrations normalised. Checks: the MX lookup uses the normalised domain; the duplicate check and the stored address are normalised; a case/space variant of an account stored with capitals is a 409, and logs in (200); a wrong password is still 401; non-text or blank emails are 400 before any query; a different capitalisation can no longer dodge the resend-verification or forgot-password cooldowns; every users-by-email statement uses `LOWER(email)` and no email reaches the database un-normalised. **Database-free and network-isolated**, same method as `auth-rate-limit-tests.js` (fake `./db` that records every statement, `DB_PORT=1`, outbound `fetch` refused, MX lookups stubbed) | 5091 | — | **18/18** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys)). Earlier: 18/18 (2026-11-14; mutation runs — no lower-casing, the old login SQL, storing the raw input — each fail) |
| `password-minimum-tests.js` | Password minimum of 8 characters (G-9, 2026-11-14). Registration, password reset and password change share `MIN_PASSWORD_LENGTH = 8`: 7 characters (and 6, the old minimum) are refused with "at least 8 characters" before any database statement, MX lookup or transaction (the reset link stays unused, the hash and token version stay unchanged); exactly 8 characters is accepted on all three routes and stored; registration refuses a password that is not text (number, array, object, boolean) with 400 before any query — previously a number such as 12345678 reached bcrypt and answered 500; login applies no minimum, so an account whose password was set under the old 6-character rule still signs in, and a wrong short password is still 401. A source check confirms one `MIN_PASSWORD_LENGTH = 8` and no literal 6-character rule. **Database-free and network-isolated**, same method as `password-session-tests.js` (fake `./db` with a per-transaction undo log that records every statement, `DB_PORT=1`, outbound `fetch` refused, MX lookups stubbed) | 5092 | — | **17/17** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; dotenv loaded `.env`, which never overrides the values the suite sets first (`DB_PORT=1`, fake keys)). Earlier: 17/17 (2026-11-14; mutation runs — the minimum back to 6, the register type check removed, a literal 6 left in the reset route — each fail) |
| `admin-comparisons-tests.js` | Previous-period comparisons (admin redesign Phase 2A, 2026-11-24): `GET /api/admin/summary?days=N` and `GET /api/admin/reports`. Access (401/403); `?days` validation on summary (exactly 7/30/90/365, anything else 400) and the unchanged reports fallback to 30; summary without `?days` keeps exactly its old fields; fixtures placed on, and 1 s either side of, the Africa/Accra calendar-day boundaries (current and previous period, cancelled orders excluded, admins never counted as new customers); average order value; the change block; `first_order_at` / `history` and `first_customer_at` / `customer_history` against the database (an admin older than every customer must not move `first_customer_at`); lifetime and rolling `last_30_days` fields unchanged in meaning; reports' daily series adding up to the comparison; identical figures with the session time zone at +00:00, −08:00, +05:00 and +13:00; revenue following an order's current status. Figures are checked as deltas, so existing rows in the test database do not matter | 5078 | — | **31/31** (2026-11-24, isolated `nf_test_phase1_20261029` on 3308, guarded; test database back to baseline, working database identical). The first run of an earlier version was 23/25 (two test defects: a rounding tolerance on the edge, and MariaDB 10.4 refusing a +14:00 session time zone); the suite then ran 27/27 before the customer-history checks were added |
| `admin-orders-filters-tests.js` | Orders list filters (admin redesign Phase 4C, 2026-11-24), `GET /api/admin/orders`: **D4** — `status_counts` follow the active search and date filters but deliberately ignore the selected status tab (so each tab shows how many orders it would list), with the response shape unchanged (`orders`, `total`, `page`, `pageSize`, `status_counts` with exactly the five statuses) and each tab's count equal to the `total` that tab returns; **D5** — `?from` / `?to` are inclusive Africa/Accra calendar dates turned into epoch boundaries in Node (`from` = 00:00 Accra, `to` = 00:00 Accra of the next day, exclusive) and compared with `FROM_UNIXTIME(?)`: fixtures sit on the first and last second of a day and one second either side; `from` alone, `to` alone, an impossible (`2026-02-30`) or malformed date (ignored, as before), an unknown status (400), and 401 without a token. The eleven API checks run twice, against a server started with the host clock at UTC+14 (`TZ=Pacific/Kiritimati`) and at UTC−8 (`TZ=America/Los_Angeles`); one more check runs the boundary query with the database session at +00:00, −08:00 and +13:00. Fixtures are isolated by a unique search term, so existing rows do not matter | 5085 | — | **26/26** (2026-11-24, isolated `nf_test_phase1_20261029` on 3308, guarded; test database back to baseline, working database identical). Mutation runs: counts store-wide again (D4) failed 10 checks; day boundaries from the host clock (D5) failed 8 |
| `periods-unit-tests.js` | Period maths for Phase 2A (`periods.js`): `?days` parsing; current / previous Africa/Accra calendar-day bounds (exact lengths, day / month / leap-year roll-over, the same answer with the host clock in UTC, UTC−8, UTC+5:30 and UTC+14); history coverage; change rules (no caps, no minimum-order threshold, null percent on a zero previous value or incomplete history; order history for revenue / orders / AOV and customer-registration history for new customers, separately); `comparisonFigures` against a fake query function (exact SQL parameters, three queries, epoch boundaries only) including the audit cases A (customers before the first order), B (customers, no orders) and C (orders before the first customer row). **Database-free:** loads only `periods.js`; no server, pool or `.env` | — | — | **35/35** (2026-11-24) |
| `isolated-db-guard-tests.js` | Self-test of the isolated-database guard (ADMIN-5B, `tests/support/isolated-db-guard.js` and its preload): the opt-in `NF_TEST_MODE`, the `nf_test_*` name rule, the required host / port / server hostname, refusal of non-local hosts, URI strings and SSL configs, the dotenv stub and `.env` block, the identity gate, and the preload reaching child processes through `NODE_OPTIONS` (including a path with spaces). Uses fakes and short `node -e` children; starts no `server.js` and opens no database connection | — | — | **29/29** (2026-11-15, P2.4 refresh: run one at a time as documented, with nothing set, on backend `c331501`; no database running; fakes and short `node -e` children only, no `server.js`, no connection). Earlier: 29/29 (2026-10-29, after the port change to 3308, which added one case; run log kept outside the repo). Earlier: 28/28 (2026-10-17, ADMIN-5B, session transcript only; re-run 28/28 on 2026-10-29 before the change) |

### Phase 2A: previous-period comparisons (2026-11-24)

Admin redesign Phase 2A adds a `comparison` block to `GET /api/admin/summary?days=N` and
`GET /api/admin/reports` (`periods.js`, owner-approved decisions):

- **Periods.** N days = today plus the previous N−1 calendar days in **Africa/Accra**; the
  previous period is the N days immediately before. Boundaries are computed in Node and
  passed to SQL as epoch seconds (`created_at >= FROM_UNIXTIME(?)`), so no database or
  connection time-zone setting matters (and none was changed). Reports' own period start
  and its daily buckets use the same Accra days.
- **Revenue** keeps the existing definition: `SUM(orders.total)` for orders created in the
  period whose **current** status is not `Cancelled`. Refunds made outside the system are not
  known and not excluded. Average order value is `null` when a period has no orders.
- **History.** `history` (from the earliest order) gates the percents for revenue, orders and
  average order value; `customer_history` (from the earliest `users.created_at` with
  `role = 'customer'`) gates the new-customer percent. Each is `none`, `partial` (the previous
  period starts before that data begins) or `full`. Percent change is `null` on a zero
  previous value or incomplete history; there is no cap and no minimum-order threshold.
- **Backward compatibility.** Summary without `?days` returns exactly its old fields; the
  rolling `orders.last_30_days` and `customers.new_30d` (NOW() − 30 days) are unchanged and
  can differ slightly from the 30-day calendar comparison by design.
- **`?days` validation differs on purpose.** Summary's `?days` is new, so it is strict:
  exactly `7`, `30`, `90` or `365`, anything else (including `030`, `7.0`, ` 7`, a repeated
  parameter) is **400** `days must be one of 7, 30, 90, 365.` Reports' `?days` already existed
  and the frontend sends it, so its old behaviour is kept: the value goes through `Number()`
  and anything unsupported **falls back to 30** (so `030`, `7.0` and ` 7` are accepted as
  30 / 7 / 7). Test V1 covers the first, V2 the second.

Run (PowerShell, same environment as "Isolated runs of the fourteen converted suites"):
`node tests\admin-comparisons-tests.js` (API on 5078; no browser). `node tests\periods-unit-tests.js`
needs nothing set.

**Follow-up considerations (recorded, not changed in Phase 2A):**
- *Upper bound on reports' own figures.* The reports daily series, top products, brands,
  categories, statuses and `new_customers` select `created_at >= start` with no upper bound,
  while `comparison` uses `[start, end)`. They agree unless a row is dated in the future.
- *Browser time zone in the reports chart.* The frontend's `fillDays`
  (`neofragrances-frontend/js/admin-reports.js`) builds the chart's day keys from the
  browser's local clock, not Africa/Accra. On a device set outside UTC+0 the chart can be
  one day out against the server's Accra days. Pre-existing frontend behaviour; belongs with
  the dashboard / reports frontend phases.

### Phase 4C: orders list filters (2026-11-24)

Admin redesign Phase 4C changed only `GET /api/admin/orders` in `server.js` (owner-approved
D4 and D5; no other route, no schema, no migration, no time-zone setting):

- **D4 — filter-aware status counts.** `status_counts` are counted with the same search and
  date conditions as the list (`orders o JOIN users u`), but without the status condition, so
  each status tab shows how many orders it would list. The response shape is unchanged.
- **D5 — Ghana calendar dates.** `?from` and `?to` (`YYYY-MM-DD`, both inclusive) become epoch
  boundaries in Node with `periods.accraMidnight` (`from` = 00:00 Africa/Accra that day,
  `to` = 00:00 the next day, exclusive) and are compared with `FROM_UNIXTIME(?)` — the Phase 2A
  method — instead of the database-time-zone-dependent strings `'YYYY-MM-DD 00:00:00'` /
  `'… 23:59:59'`. A value that is not a real calendar date is ignored, as a malformed one was.

`admin-orders-filters-tests.js` is guarded like the other database-backed suites: it calls
`requireIsolation` before dotenv and `db.js` load (a plain `node tests/admin-orders-filters-tests.js`
refuses and opens no connection), verifies the database identity before any fixture, and starts
its servers with `startGuardedServer` (port 5085). It creates three users and five orders whose
names, emails and payment reference carry a unique `Flt<timestamp>` tag, and every list request
searches for that tag, so rows already in the test database never affect the counts. In
`finally` it deletes those orders (and any `order_items` / `order_status_history` rows) and users,
then checks that the user, order, order-item and status-history counts equal the baseline it
read first. The server is started twice, with `TZ=Pacific/Kiritimati` (UTC+14) and
`TZ=America/Los_Angeles` (UTC−8), to show that the host clock does not move the day boundaries;
the database session time zone is only changed on one dedicated connection, which is destroyed
afterwards, never returned to the pool.

Run (PowerShell, same environment as "Isolated runs of the fourteen converted suites"):
`node tests\admin-orders-filters-tests.js`. Local limitation: the 3308 database runs at UTC+0,
so the old string comparison would also have matched the boundary fixtures here; the
time-zone independence is shown by the host-clock runs, the database-session check and the
mutation run that computed boundaries from the host clock.

### Why offer behaviour has its own suite

`restore-app-verify.js` used to assert that the two **restored production** offers were
currently live. Those rows carry absolute windows copied from production (offer 1 ends
`2026-10-03 17:00:00`, offer 30002 ends `2026-10-03 11:33:00`), so once the calendar
passed them the application correctly expired them and 7 assertions went permanently red
with **no code defect**. Those requirements now live in `offers-behaviour.js`, which
creates its own offers with `NOW() ± INTERVAL` windows — same result on any day, in any
timezone. `restore-app-verify.js` keeps the calendar-independent half: the exact stored
offer windows, prices, links and flags.

Expiry is implemented in **three** places and all three are exercised there:

| Where | Rule | Clock |
|---|---|---|
| `/api/offers/active` | `NOW() >= start_at AND NOW() < end_at` | database |
| `computeOfferStatus()` | `now >= end` → Expired | Node process |
| `js/main.js` (storefront) | `new Date(end_at) > now` | **browser** |

Locally all three are the same machine. In production the app and TiDB are different
hosts, and the browser clock belongs to the customer's device — see
`PROJECT-BACKLOG.md` item 2 / #15 notes.

### Phase 3 review moderation (hide / unhide)

`reviews.hidden` (migration 004) lets an admin take a review out of the storefront
without deleting it. The cases live in the two admin suites rather than a new one,
because both already create review fixtures:

- `admin-api-tests.js` — 20 assertions: hide and unhide round-trip; the product
  aggregate recalculated from visible reviews only (5.0/1 ↔ 3.5/2); hiding every
  review gives rating 0 / count 0; the public listing excludes the hidden row **and
  its comment text**; `GET /api/products` reports the recalculated aggregate; the
  admin listing still returns hidden reviews flagged `hidden: true`; non-boolean
  `hidden` → 400; nonexistent and non-numeric ids → 404; unauthenticated → 401,
  customer → 403, forged-admin token → 403, with the flag unchanged after each;
  a customer cannot set `hidden` through review creation; deleting a hidden review
  still recalculates correctly.
- `admin-e2e.js` — 7 assertions (7h–7n): the Visible/Hidden badge and the
  Hide/Unhide action, the row updating without a reload, the flag and aggregate
  persisted, the storefront endpoint dropping the review and its text, and the
  Visible/Hidden filters.

The reason this is tested so heavily in both layers: `products.avg_rating` and
`products.review_count` are **stored**, and `GET /api/products` returns them with
`SELECT *`, so they reach every customer. All four rating-changing paths — customer
create, admin delete, admin hide, admin unhide — go through one helper,
`recalculateProductRating()` in `server.js`, which filters
`WHERE product_id = ? AND hidden = 0`. If any single caller lost that predicate a
hidden review would keep shaping the public rating with no visible symptom.

One deliberate exception: the global review average in `/api/admin/summary` still
counts hidden reviews. It is admin-only, never customer-facing, and was left outside
Phase 3's approved scope.

### Isolated-database run of `admin-api-tests.js` (ADMIN-5F, 2026-10-17)

`admin-api-tests.js` now refuses to start unless the isolated-database guard
(`tests/support/isolated-db-guard.js`, loaded through
`tests/support/isolated-db-guard-preload.js`) is active with `NF_TEST_MODE=isolated`, and
`DB_NAME` equals an `nf_test_*` `NF_TEST_DB_NAME` on `127.0.0.1:3308`. Exact database
identity verification is mandatory, in the test process and in the spawned server,
before any business API assertion runs. The working-database prerequisites under
"Running" do not apply to this suite.

**ADMIN-5E (first controlled run, 2026-10-17).** It aborted before sending any API
request. The parent verified its own database identity, inserted three temporary test
users directly into the isolated test database, and then started the child `server.js`.
The child printed no output at all during the old readiness loop (60 `GET /` probes,
roughly 12–13 s), so it never became ready, and the harness reported this, misleadingly,
as a database-identity confirmation failure rather than a startup timeout. Cleanup
deleted the three users: the before/after snapshots of the isolated test database (row
counts and `CHECKSUM TABLE … EXTENDED`) matched, and the only trace was the `users`
auto-increment advancing by 3. The snapshot of the working `neofragrances` database was
also unchanged, and the run made no request outside 127.0.0.1. So ADMIN-5E sent no API
requests, but it did make those direct database writes.

**Why the child was silent.** Two later diagnostic reproductions with the same launch
method (Stage 2 and Stage 3, no test suite) explain it. Stage 2 saw the child stay silent
for about 18 s while every readiness probe was refused. Stage 3 measured about 16.9 s
from spawn to listening, spent almost entirely loading `express`, `jsonwebtoken` and
`google-auth-library`. These figures come from the reproductions, not from the ADMIN-5E
run itself, and why module loading is sometimes this slow is still unexplained (in
ADMIN-5F the child was ready in under 4 s).

**Readiness change.** The suite now:

1. waits passively for the child's listening line, with a hard **60 s** startup deadline.
   It fails closed on a guard abort, a spawn error, child exit or timeout.
2. sends exactly **one** `/api/health` request after the listening signal, which must
   return 200.
3. requires the child's exact identity line
   `identity verified <NF_TEST_DB_NAME>@<NF_TEST_DB_SERVER_HOSTNAME>:<DB_PORT>`.

This change was statically validated before the controlled run.

**ADMIN-5F result: 108/108 assertions passed, 0 failed, exit code 0.** Exactly one
run, with no retries or reruns.

- **Database:** `nf_test_admin_api_20261017`, a local copy of the working schema with
  migrations through 009. Identity verified in both processes as
  `nf_test_admin_api_20261017@AMBITIOUS:3306`.
- **Startup:** the child server was ready after 3,958 ms.
- **Database integrity:** row counts and `CHECKSUM TABLE … EXTENDED` matched before and
  after for all 16 tables of the test database.
- **Cleanup:** no leftover test records. The only trace is expected auto-increment
  advancement from fixtures created and then deleted: users +3, products +3,
  reviews +3, orders +4, order_items +4, order_status_history +2, coupons +4,
  offers +1, offer_products +2, addresses +1.
- **Process cleanup:** the child exited and port 5058 was released. The servers on
  :5000 and :5500 were not disturbed.
- **Safety:** the working `neofragrances` database and TiDB were not contacted. The
  guard reported no `.env` read, no refused requests and no MX lookups.

**Scope.** This is the result of this one suite only. It does not change the aggregate
status above: no complete run of the backend inventory is recorded since the change.
Apart from `payment-tests.js` (guarded since 2026-10-19, see its section below), the
other database-backed suites have not adopted the isolated-database guard or been run
against a test database.

**Pre-spawn guard check (ADMIN-5E-DIAG Option 2B, added after ADMIN-5F).** The suite
now builds the child's environment once (`CHILD_ENV`: `process.env` plus `PORT`,
`JWT_SECRET` and `DEV_EMAIL_LOG`) and validates that exact object at module load,
before any database access and before `server.js` is spawned:

- `NODE_OPTIONS` must contain a `--require=<path>`, `--require <path>` or `-r <path>`
  entry whose path is absolute and resolves to `tests/support/isolated-db-guard-preload.js`
  in the repository the child runs from (its working directory). On Windows the path
  comparison ignores case.
- The child's isolated-test configuration must pass the guard's own
  `validateTestConfig`.

If either is missing or invalid, the suite prints which one failed and exits with code 1
before the identity gate, any fixture write or the spawn. The diagnostic names the
expected preload path but does not print the contents of `NODE_OPTIONS`. The spawn then
uses the same validated `CHILD_ENV` object. The identity and readiness checks above are
unchanged.

`payment-tests.js` uses the same pre-spawn check (identical code; its `CHILD_ENV` adds the
mock-Paystack, empty-email and frontend overrides listed in its section).

**Where the check sits (both suites).** In both suites the pre-spawn check (with the
constants and `CHILD_ENV` it needs) runs immediately after the suite's own isolation
check (ADMIN-5C) and **before** the suite's `require("dotenv").config()` call, before
`jsonwebtoken` (and, in `admin-api-tests.js`, `bcrypt`) are loaded, and before `db.js`
creates the connection pool. It was moved there on 2026-10-19 as a pure relocation of
existing lines. Without the guard preload, the suite's own isolation check refuses
first. With the guard active but `NODE_OPTIONS` missing, the pre-spawn check refuses
before any of those suite steps, any query or connection, any fixture and any spawn.
The guard preload itself still runs before any suite code: it installs the `dotenv`
stub and loads `mysql2`, so those two steps happen in every case.

Evidence after the move (2026-10-19, both suites, V1–V3 with a passive tracer, no
database credentials): no preload → exit code 1 (the suite's own check); guard active
with `NODE_OPTIONS` missing → exit code 1 (the pre-spawn refusal), the guard reported
`identity=not verified` and `dotenvStubbed=0`, and the tracer saw no suite request for
`dotenv`, `jsonwebtoken`, `bcrypt` or `db`; `DB_NAME=neofragrances` → exit code 97 from
the guard preload. No socket, DNS, fetch, listener or child process was observed in any
case. Normal guarded runs afterwards still passed: `admin-api-tests.js` 108/108 and
`payment-tests.js` 68/68, each against its isolated test database, with the working
database unchanged. Before the move, the same negative case refused only after the
suite's `dotenv` call and `db.js` pool creation (`dotenvStubbed=2`). The tracer cannot
see the files read by Node's module loader, so its evidence is module requests, the
guard's counters and network hooks, not file reads.

**Option 2B runtime verification (2026-10-19).** The check, first verified only
statically, was exercised against the same isolated database,
`nf_test_admin_api_20261017` on local MariaDB at `127.0.0.1:3306`:

- **Negative check A** (no guard preload at all): exit code 1. The suite refused to run
  before loading the database module or starting the server.
- **Negative check B** (parent guarded, `NODE_OPTIONS` missing): exit code 1. The new
  pre-spawn check refused to run because the child server would not be guarded.
- **Normal guarded run:** 108/108 passed, exit code 0.
- **Database:** before/after row counts, `CHECKSUM TABLE … EXTENDED`, DDL, foreign-key
  structure and database identity all matched. Auto-increment advancement matched the
  ADMIN-5F run, and there were no unexplained changes. No production service was
  contacted. Run logs and snapshots are saved outside the repo.

**Open concern:** the child server took about 30.8 s to become ready, against about
4.0 s in ADMIN-5F. That is inside the 60 s startup deadline, but the cause of the slow
startup is still unresolved.

### Isolated-database run of `payment-tests.js` (2026-10-19)

`payment-tests.js` follows the same pattern as `admin-api-tests.js`. It refuses to start
unless the isolated-database guard preload is active with `NF_TEST_MODE=isolated`, and
`DB_NAME` equals an `nf_test_*` `NF_TEST_DB_NAME` on `127.0.0.1:3308`. That check runs
before `dotenv` and `db.js` are loaded. It no longer requires `DB_NAME=neofragrances`;
the guard rejects the working database outright. The header of `payment-tests.js` shows
the full launch line.

**Behaviour, as implemented in the source:**

- The test process's database identity (guard identity gate) is checked before the
  mock Paystack, the server or any fixture.
- Mock Paystack (127.0.0.1:5099): a port conflict or other listen error fails the run
  before `server.js` is spawned or any fixture is written.
- `server.js` is spawned with the checked `CHILD_ENV` (see "Pre-spawn guard check"):
  Paystack is pointed at the mock with the fake key `sk_test_mock`, `SENDGRID_API_KEY`
  and `GOOGLE_CLIENT_ID` are empty, and `FRONTEND_URL` is `http://127.0.0.1:5500`.
- Readiness: the suite waits for the server's listening line (60 s deadline), sends one
  `/api/health` request (15 s timeout, no retry) that must return 200, and requires the
  server's exact identity line. Any failure stops the run before fixtures are written.
- Cleanup (`finally`): the spawned server is stopped first (waiting at most 5 s), then
  each cleanup step runs on its own, so one failure does not skip the rest: this run's
  `payment_issues` rows, orders and order items, addresses, users, offer products,
  offers, coupons, each recorded product's stock, and a final check that stock matches.
  A failed step is listed as `CLEANUP FAILED` and makes the run exit 1. Not covered: a
  hard kill or Ctrl+C, or a guard exit during the run, skips cleanup (there is no signal
  handler), which could leave fixtures in the test database.

**Test database.** `nf_test_payment_20261019` was created on 2026-10-19 on the local
MariaDB (AMBITIOUS:3306), separate from `nf_test_admin_api_20261017`. It was restored
from the pre-009 backup of the working database (SHA-256 checked) behind a guard that
stops the restore unless the session is on that database, then brought to 009. It was
verified against the reference evidence: 16 tables, 21 foreign keys (each definition
compared), and enough fixture products (114 active with stock 5–47, 49 sold out).
The working database was unchanged before and after provisioning. This is local test
setup, not deployment configuration.

**Negative cases (2026-10-19):**

- No guard preload: exit code 1, refused by the suite's own check.
- Guard active, `DB_NAME=neofragrances`: exit code 97, `ABORT: DB_NAME is the working
  database` from the guard preload, before the suite runs.
- Guard active, `NODE_OPTIONS` missing (Option 2B): exit code 1, the pre-spawn refusal
  (see "Where the check sits").

**Result: 68/68 passed, 0 failed, exit code 0.** One run, no retries, about 28 s; the
server was ready after 5,167 ms. Identity was verified as
`nf_test_payment_20261019@AMBITIOUS:3306` in the test process and confirmed for the
server by the exact identity line. The guard reported 75 allowed requests (all to
127.0.0.1), none refused, and no `.env` read.

**Database after the run:**

- **Test database:** schema, all 21 foreign keys and every row count matched the
  pre-run snapshot, and no `payment_issues` rows or orders were left. Two kinds of
  change remain, both expected from the suite's code:
  - `products.updated_at` on the three fixture products (#14, #20, #21), whose stock was
    changed and restored; their stock and price match the pre-run values, so the
    `products` checksum differs.
  - Auto-increments: users +2, addresses +2, coupons +6, offers +4, offer_products +4,
    orders +8, order_items +9, payment_issues +10. Rolled-back inserts (the losing
    side of the one-use coupon race) and duplicate-key insert attempts on
    `payment_issues` also consume values.
- **Working `neofragrances` database:** row counts and `CHECKSUM TABLE … EXTENDED` for
  all 16 tables identical before and after.

**Scope.** This proves the suite against a **mocked** Paystack and an isolated copy of
the local data. It does not test the real Paystack integration, register or verify the
production webhook, or check production secrets, Render settings or TiDB migration
compatibility.

Evidence (outside the repo): `C:\Users\Ambitous\NeoFragrances-DB-Backups\payment-run-20261019\`
(run log, negative-case log, before/after snapshots, `SHA256SUMS.txt`) and
`…\payment-db-reference-20261019\` (provisioning evidence and baseline).

### Isolated harness for `e2e-checkout.js`

`e2e-checkout.js` now follows the same guard pattern as `payment-tests.js`. **First positive
run in this form: 2026-11-15, 29/29, exit 0** (P2.3), on `nf_test_phase1_20261029` at
127.0.0.1:3308 with `OUT_DIR` and `EDGE_PROFILE_PARENT` under
`NeoFragrances-DB-Validation\p23-e2e-checkout-rerun-20261115-102437\`. The order below was
observed in that run's log (identity, mock, API server, Edge, interception, then fixtures);
the working `neofragrances` database was identical before and after, and the test database
changed only in auto-increments and in `updated_at` on the two borrowed fixture products
(#14, #20; stock restored, test order removed). The header of the file shows the full launch line.

- **Database.** It refuses to start unless the guard preload from this repo is active
  (`NODE_OPTIONS`, checked against the module cache), `NF_TEST_MODE=isolated`, `DB_NAME`
  equals an `nf_test_*` `NF_TEST_DB_NAME`, `DB_HOST=127.0.0.1` and `DB_PORT=3308`. It
  never accepts the working `neofragrances` database. `SERVER_DIR` must be unset or this
  repo. The spawned `server.js` gets an allowlisted environment that is checked before the
  spawn (Option 2B).
- **Artefact paths, both required, no defaults.** `OUT_DIR` (screenshots) and
  `EDGE_PROFILE_PARENT` (the Edge profile) must be absolute, existing real directories,
  outside both repositories and not the bare system temp folder. Each run creates a new
  `e2e-checkout-<run id>` folder in `OUT_DIR` (kept) and a new `nf-edge-e2e-<run id>`
  profile in `EDGE_PROFILE_PARENT` (deleted at the end, only because that run created it).
- **Order, as implemented.** Ports 5055 / 5099 / 9334 free, the storefront answering on
  :5500, this process's database identity, the fixture products (a read), then the mock
  Paystack; `server.js` must print its listening line (60 s), answer `/api/health` with
  `ok` / `ok` and print its own exact identity line; then Edge must announce its own
  DevTools endpoint and request interception must be enabled. **Fixtures are written only
  after all of that**, before the first page that needs them.
- **Browser isolation.** Every page request is intercepted. `localhost:5000` is rewritten
  to the isolated API, the storefront and the isolated API are allowed, and everything
  else is blocked. A response from port 5000 or a non-loopback address ends the run.
- **Expected blocked stylesheets.** The tested pages load two outside stylesheets: the
  Google Fonts `css2` URL for Fraunces + Inter (including Inter 700) from their `<link>` tags,
  and the cdnjs Font Awesome Free 6.5.1 `all.min.css`. (From `3975861` until frontend R6 there
  was a third, the second Google Fonts URL that `css/style.css` pulled in with `@import`; R6
  removed the `@import` and added Inter 700 to the `<link>`.) Both are still
  **blocked**; a request matching one of those exact URLs, with `GET` and resource
  type `Stylesheet`, is counted as an expected block instead of failing the run. Any other outside request — another host, path, query,
  method or resource type — is an unexpected block and fails the run.
- **Functional only.** With those stylesheets blocked, the pages render in fallback fonts
  and without icons. The run says so in its output. Its screenshots and its mobile
  overflow check do **not** establish visual fidelity.
- **Exit code 1** on any failed assertion, harness error (including timeouts and the
  10-minute run deadline), cleanup failure, unexpected blocked request, isolation
  violation or recorded CDP routing error. Cleanup runs in `finally` for all of these;
  it does not run on a hard kill, Ctrl+C or a guard exit (97).


### Isolated runs of the fourteen converted suites (T04, 2026-11-13)

Until 2026-11-13 fourteen database-backed suites read `.env` and wrote fixtures into whatever
database it named — after the move to 3308 that would have been the working database. They
now share `tests/support/isolated-suite.js`:

- `requireIsolation(suite)` runs before dotenv and `db.js` and refuses unless the guard
  preload is active through `NODE_OPTIONS`, `NF_TEST_MODE=isolated`, `DB_NAME = NF_TEST_DB_NAME`
  (`nf_test_*`), `DB_HOST=127.0.0.1`, `DB_PORT=3308`;
- `verifyParentIdentity(pool, suite)` runs the guard's identity gate before any fixture;
- `startGuardedServer({ suite, port, env })` spawns `server.js` with the guard preload (a child
  may not override `DB_*`, `NF_TEST_*` or `NODE_OPTIONS`), waits for its own listening line
  (60 s), then one `/api/health` and the child's "identity verified" line;
- `startNoDbServer(...)` is used for the unreachable-database instances (account-controls,
  maintenance, platform): `tests/support/no-db-preload.js` blocks `.env`/dotenv, refuses any
  MySQL target except 127.0.0.1:1, loopback-only listen, loopback-only fetch, no MX.

Negative checks (no database needed, all 14): a plain `node tests/<suite>.js` refuses with
`db.js`/`mysql2` never loaded and no connection attempted — also while the working 3308
server was running; `DB_PORT=3306` → guard ABORT (exit 97); the guard loaded with `-r` but not
in `NODE_OPTIONS` → refused.

Launch (PowerShell, from `neofragrances-server`; 3308 started per
`C:\Users\Ambitous\NeoFragrances-DB-Validation\RUNBOOK-LOCAL-DEV-3308.md`; browser suites also
need the frontend on `127.0.0.1:5500`):

```powershell
$env:NF_TEST_MODE='isolated'; $env:NF_TEST_DB_NAME='nf_test_phase1_20261029'; $env:DB_NAME=$env:NF_TEST_DB_NAME
$env:NF_TEST_DB_SERVER_HOSTNAME='AMBITIOUS'; $env:DB_HOST='127.0.0.1'; $env:DB_PORT='3308'; $env:DB_USER='root'; $env:DB_PASSWORD=''; $env:DB_SSL='false'
$env:NODE_OPTIONS='--require="' + ((Resolve-Path tests\support\isolated-db-guard-preload.js).Path -replace '\\','/') + '"'
node tests\account-api-tests.js
```

`-replace` takes a regular expression, so `'\\'` matches one backslash; the result is
`--require="C:/Users/.../tests/support/isolated-db-guard-preload.js"` (forward slashes, quoted
because the path contains spaces). Run one suite per `node` line, one at a time; clear these
variables (or close the window) afterwards.

Results 2026-11-13, one at a time on `nf_test_phase1_20261029`: 816/817 checks in the first
pass; after the H2a test correction (below) `scent-family-storefront-e2e.js` re-ran 62/62, so
all 817 pass; see the "Last known green" column. The working `neofragrances` database was identical before and
after (row counts, `CHECKSUM TABLE` of all 16 tables, auto-increments); the test database's
counts and checksums were identical too (only auto-increments advanced), no triggers left.

Results 2026-11-15 (P2.2 full regression), one at a time on `nf_test_phase1_20261029`: the
eleven browser suites 762/767 in the first pass, then auth-e2e 30/30 on an unchanged re-run
(15c/15d timing under load) and offers-behaviour 44/44 twice after the A19–A21 wait fix
(`3aa2803`); the five API suites 332/332; and `e2e-checkout.js` 29/29 with exit 0 (P2.3) after
the expected-stylesheet fix (`3975861`). So **all 17 suites pass on the current code**. The working `neofragrances` database
was identical before and after each group (row counts, `CHECKSUM TABLE`, auto-increments). In
the test database only auto-increments advanced, apart from `products`, whose checksum changed
because payment-tests bumps `updated_at` on the products it borrows (#14, #20, #21; stock unchanged).

Changes the isolation exposed (all in tests or the guard, none in the app):
- `restore-app-verify.js` read the public catalogue from the user's running backend on
  `localhost:5000` (the working database); it now reads its own guarded instance.
- `auth-e2e.js` relied on `JWT_SECRET` from `.env` (logins returned 500 under the guard); it
  now injects its own. (No startup check for a missing `JWT_SECRET` exists — security G-6.)
- The guard's MX refusal now carries `ESERVFAIL` (temporary failure) instead of `ENOTFOUND`, so
  registration takes the documented "warn and allow" path; the lookup is still refused.
- `account-e2e.js` / `account-api-tests.js` mint tokens with the current `token_version` /
  adopt the token returned by a password change (G-1 ends earlier sessions).

Test correction after T04 (not caused by isolation):
- `scent-family-storefront-e2e.js` H2a compares the number of `<section>` tags in
  `index.html`'s source with the sections rendered on the homepage. Since the 2026-10-27
  footer redesign the shared footer has its own `<section class="nf-footer-updates">`, so the
  page rendered 11 against 10 in the source. `js/layout.js` replaces the `#site-header` /
  `#site-footer` placeholders with `<header class="site-header">` / `<footer class="site-footer">`
  (`slot.outerHTML = …`), so the placeholder ids no longer exist after rendering; H2a now counts
  only sections outside `.site-header` / `.site-footer`. Re-run 2026-11-13: 62/62.

### Isolated run of `review-api-tests.js` (R8, 2026-11-16; extended for R3 and R11 the same day)

The customer review API had no test of its own until storefront roadmap R8. The suite
follows the T04 pattern above: `requireIsolation` before dotenv and `db.js`,
`verifyParentIdentity` before any fixture, and `startGuardedServer` on port **5093** with
its own random `JWT_SECRET`. A plain `node tests/review-api-tests.js` refuses and opens
no connection.

- **Guard requirements.** The same environment as the other guarded suites (see
  "Isolated runs of the fourteen converted suites" for the launch block): the guard
  preload in `NODE_OPTIONS`, `NF_TEST_MODE=isolated`, `DB_NAME = NF_TEST_DB_NAME`
  (`nf_test_*`), `NF_TEST_DB_SERVER_HOSTNAME`, `DB_HOST=127.0.0.1`, `DB_PORT=3308`. No
  frontend, Edge, Paystack or email is used. Run it on its own, with the 3308 instance
  started per `RUNBOOK-LOCAL-DEV-3308.md`. **Since R3 the test database must have
  migration 010** (`uq_reviews_product_user`); check D3 fails without it.
- **Fixtures.** Eleven customers (signed tokens, no passwords), two addresses and two
  orders (one `Processing`, later set to `Cancelled` by the suite; one `Cancelled`) for the
  "verified purchase" cases, the id of one archived product (read only), and **three
  borrowed products** — the first three active products with no review rows. Their `avg_rating` / `review_count` are read
  first and written back at the end; everything the suite inserts is deleted in
  `finally`, and the cleanup line prints what is left (`{"r":0,"u":0}`) and the restored
  totals. The restore is an `UPDATE`, so MariaDB moves those three products'
  `updated_at` (`ON UPDATE CURRENT_TIMESTAMP`): the test database's `products`
  checksum changes even though every rating, count and stock value is restored exactly.
- **R3 review integrity (owner decisions 2026-11-16), now asserted.** Until R3 the suite
  only printed `OBSERVATION` lines for a second review of the same product (201), a
  20,000-character comment (201) and an unknown product id (500). R3 replaced them with:
  D1–D4 one review per customer per product (409 `REVIEW_EXISTS`, also for a hidden review;
  migration 010 present; the database itself refuses a duplicate pair with
  `ER_DUP_ENTRY`); C1–C4 comments are text of at most 1,000 characters, trimmed, blank →
  NULL; P1 unknown, malformed and archived product ids → 404 `PRODUCT_NOT_FOUND`; B1 a
  cancelled order is not a verified purchase; M1–M5 `GET .../reviews/mine`; U1–U7
  `PUT .../reviews/mine` (validation, 404 `REVIEW_NOT_FOUND`, saved edit, totals
  recalculated, verified purchase re-checked, a hidden review stays hidden).
- **Results.** First run, 2026-11-16 00:14: **11/15**, exit 1. It found a real defect:
  `POST /api/products/:id/reviews` accepted `"rating": "abc"` (the old check
  `!rating || rating < 1 || rating > 5` lets a non-numeric string through, because every
  comparison with NaN is false) and MariaDB stored it as a 0-star review; V9, V10 and V12
  failed as knock-on effects of that extra review. The route now accepts only
  `Number.isInteger(rating)` from 1 to 5 (strings such as `"4"` included in the refusal),
  and V4 / V4a / V4b were extended to cover every rejected shape and each valid rating.
  Second run, 2026-11-16 00:34: **17/17**, exit 0, 3 observations. Both runs: the
  working `neofragrances` database was identical before and after (`CHECKSUM TABLE`, row
  counts and auto-increments of all 16 tables, plus every product's rating, review count,
  stock and `updated_at`); in the test database every product's rating, review count and
  stock matched the before-run values, no fixture rows were left, and only
  auto-increments and the borrowed products' `updated_at` changed.

  R3 runs, 2026-11-16 16:56–16:58, after backup dumps of both databases
  (`NeoFragrances-DB-Backups\pre-010-reviews-20261116-165517`), the 010 pre-check (0
  duplicate pairs on both) and migration 010 on the test database: first run **38/39** —
  V9 ("newest first") failed because both reviews were created in the same second and
  `ORDER BY created_at DESC` had no tie-breaker, so their order was arbitrary (earlier runs
  passed by timing); `GET /api/products/:id/reviews` now orders by `created_at DESC, id
  DESC`. Then **39/39** twice, exit 0. The working database was identical before and after
  all three runs (same measures as above). Migration 010 was then applied to the local
  working database too (pre-check 0 pairs); its data stayed identical — only the index was
  added.
- **R11 homepage highlights (owner decisions D15, 2026-11-16).** H1–H8 cover the public
  `GET /api/reviews/highlights`: `total` equals every eligible review (visible, comment with
  text, active product, any rating); a 2-star review is included; short reviewer names only
  ("Ama B.", a one-word name as it is); a hidden review, a review of an archived product, a
  whitespace-only comment and rating-only reviews are excluded; the response carries only
  `id, rating, comment, verified, reviewer, product {id, name}, created_at` (no full names,
  user ids or account fields); newest first; with more than 24 eligible, 24 are returned and
  repeated requests draw different sets. Extra fixtures: two more customers (one with a
  one-word name), a fixture review on one archived product and one with a whitespace-only
  comment (both inserted directly, as the API refuses them), and 25 fixture reviews with
  text on 25 other active products for the cap (inserted directly, so no product total is
  recalculated). All are deleted in `finally`. Runs 2026-11-16 17:44 and 17:46: **47/47**
  twice, exit 0; the working database was identical before and after (its one review, #16,
  untouched); in the test database every product's rating, review count and stock matched
  the before-run values, and only auto-increments and the borrowed products' `updated_at`
  changed.

## Running

All suites locate the repo themselves — no environment variable needed to find it.
**Since T04 (2026-11-13) every database-backed suite — all eighteen — refuses to start
without the isolated-database configuration** described under "Prerequisites", before it
loads dotenv or `db.js`; a plain `node tests/<suite>.js` exits with "Refusing to run …"
and touches no database. (`e2e-checkout.js` also needs `OUT_DIR` and
`EDGE_PROFILE_PARENT`.) The database-free suites still run with nothing set:

```bash
cd neofragrances-server
node tests/password-session-tests.js      # database-free
# database-backed: see "Isolated test database" for the environment, then one at a time
```

Twenty-one of them resolve the repo from their own location, identically:

```js
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
```

So they do not depend on the shell's working directory, and an explicit
`SERVER_DIR` still overrides the default if you need to point one elsewhere.
`isolated-db-guard-tests.js` does not change directory; it resolves the guard files from
`__dirname` and ignores `SERVER_DIR`. `e2e-checkout.js` always runs from the repo that
contains it and refuses a `SERVER_DIR` that names any other directory.

### Prerequisites

- **Database:** no suite uses the working `neofragrances` database or `.env` any more (T04).
  The twelve database-free suites and `isolated-db-guard-tests.js` need no database. All
  eighteen database-backed suites need the isolated test database below. The browser
  suites also need the frontend on `http://127.0.0.1:5500` and Microsoft Edge.
- **Isolated test database (all eighteen database-backed suites; until 2026-11-13 only
  `admin-api-tests.js`, `payment-tests.js`, `e2e-checkout.js`).**
  - A dedicated database whose name matches `^nf_test_[a-z0-9]+(_[a-z0-9]+)*$` on
    `127.0.0.1:3308`, provisioned from a backup of the working schema and brought up to
    the current migrations. The earlier runs used their own databases on the old server at
    `127.0.0.1:3306`, before the move: `nf_test_admin_api_20261017` (2026-10-17) for
    `admin-api-tests.js` and `nf_test_payment_20261019` (2026-10-19) for `payment-tests.js`,
    both at 009. Since 2026-10-29 the guarded suites use `nf_test_phase1_20261029` on 3308,
    provisioned from the Gate A backup.
    The guard refuses any other name, including the working database and the
    `neofragrances_m009_scratch_*` copies.
  - Environment, set explicitly for that one run: `NF_TEST_MODE=isolated`,
    `NF_TEST_DB_NAME=<db>`, `DB_NAME=<same db>`, `DB_HOST=127.0.0.1`, `DB_PORT=3308`,
    `NF_TEST_DB_SERVER_HOSTNAME=<the server's @@hostname>`, `DB_USER` / `DB_PASSWORD`
    for the local account (the guard blocks `.env`), and
    `NODE_OPTIONS=--require="<backend>/tests/support/isolated-db-guard-preload.js"`. The
    headers of `admin-api-tests.js` and `payment-tests.js` show the full line.
  - The spawned `server.js` inherits the guard through `NODE_OPTIONS`, and both
    processes must print the exact identity line before any business API assertion runs.
    The suite checks the child's `NODE_OPTIONS` and isolation settings before spawning
    (see "Pre-spawn guard check" above).
  - **Never** point any of these suites at the working `neofragrances` database. The
    guard is the only thing that makes them safe to run, and the other database-backed
    suites do not use it yet.
- **Migrations applied locally.** Three suites fail at startup without them:
  `maintenance-tests.js` needs `app_settings` (migration **003**, Phase 2) and the
  admin suites need `reviews.hidden` (migration **004**, Phase 3 — `ALTER TABLE
  reviews ADD COLUMN hidden TINYINT(1) NOT NULL DEFAULT 0`, the reversible
  moderation flag; `DEFAULT 0` means every existing review stays visible).
  `account-controls-tests.js` needs `users.disabled_at` / `disabled_reason` /
  `token_version` (migration **005**, Phase 4 — the reversible account-disable
  columns; `token_version` defaults to 0, which is how JWTs issued before the
  migration keep working).
  `order-status-history-tests.js` and both admin suites need `order_status_history`
  (migration **006**, Phase 5 — one row per admin status change; its backfill writes
  one baseline row per existing order).
  `offers-multi-product-tests.js` needs the `UNIQUE (offer_id, product_id)` index on
  `offer_products` (migration **007**, Phase 6A).
  `scent-family-tests.js`, `scent-family-admin-e2e.js` and `scent-family-storefront-e2e.js`
  need `products.scent_family` (migration **008**, scent family Stage A).
  Migration 001 is applied in production; **002, 003, 004, 005, 006, 007 and 008 are local only.**
  Migration **009** (`payment_issues`) is local only too (applied 2026-10-17). By
  inspection no suite needs it to start: `payment-tests.js` and `e2e-checkout.js` only
  clean up its rows when the table exists (see "Safety").
- **Frontend on `http://127.0.0.1:5500`** for the browser suites (`e2e-checkout.js`,
  `auth-e2e.js`, `account-e2e.js`, `admin-e2e.js`, `restore-app-verify.js`,
  `scent-family-admin-e2e.js` and the other suites that drive Edge).
- **Microsoft Edge** for the browser suites (driven over CDP, headless).
- **The backend running on :5000** for `restore-app-verify.js` only — it checks the
  public API read-only against whatever is already serving.
- Node packages, all already in `package.json`: `mysql2` (via `db.js`), `dotenv`,
  `jsonwebtoken`, `bcrypt`.

### Environment variables

| Variable | Used by | Notes |
|---|---|---|
| `SERVER_DIR` | all except `isolated-db-guard-tests.js` | Optional — overrides the self-located repo root. `e2e-checkout.js` accepts only unset or its own repo |
| `OUT_DIR` | `e2e-checkout.js` | **Required**, no default: an absolute, existing directory outside both repositories and not the bare system temp folder; each run creates a new `e2e-checkout-<run id>` folder in it (kept) |
| `EDGE_PROFILE_PARENT` | `e2e-checkout.js` | **Required**, same rules as `OUT_DIR`; each run creates a new `nf-edge-e2e-<run id>` Edge profile in it and deletes only that folder at the end |
| `.env` values | none of the database-backed suites (the guard blocks `.env`); the database-free suites load it unless dotenv is blocked | Each suite injects its own throwaway `JWT_SECRET` |
| `NF_TEST_MODE`, `NF_TEST_DB_NAME`, `NF_TEST_DB_SERVER_HOSTNAME`, `NODE_OPTIONS`, `DB_*` | all eighteen database-backed suites | Required; see "Isolated test database" above. `.env` is blocked by the guard |

**Run them one at a time.** `payment-tests.js`, `e2e-checkout.js` and `auth-e2e.js`
all use port **5055**, so starting one right after another fails with
`ECONNREFUSED 127.0.0.1:5055` while the previous server still holds it.

## Safety

- `auth-rate-limit-tests.js`, `security-headers-tests.js`, `payment-reliability-tests.js`,
  `payment-issues-tests.js` and `admin-session-tests.js` open no database connection at
  all: each swaps `./db` for an in-memory fake before loading `server.js`, so it writes
  nothing and leaves nothing behind, and it refuses every outbound HTTP request and MX
  lookup the server attempts (the two payment suites allow only their own mock Paystack,
  on 127.0.0.1:5082 and 127.0.0.1:5084). Loading `server.js` still runs `dotenv.config()`,
  so these five read the repo's `.env` into the test process unless dotenv is blocked;
  the 2026-10-17 runs blocked it with a local preload kept outside the repo.
- `isolated-db-guard-tests.js` starts no `server.js`, opens no database connection and
  sends no network request; its child processes are short `node -e` scripts.
- Migration **009** (`payment_issues`) was **applied LOCAL ONLY on 2026-10-17** to the
  local `neofragrances` database. It is **not** applied to TiDB staging or production.
  The eleven database-free suites above never need it.
- **Now that 009 is applied locally**, `payment-tests.js` and `e2e-checkout.js` will create
  real `payment_issues` rows (sold out after payment, amount mismatch, tampered snapshot,
  …). Their cleanup deletes exactly the rows for the references that run initialized
  (the mock Paystack's `txs` map), first, and only when `information_schema` shows the
  table exists — so it is a no-op on a database without 009. The other database-writing
  suites never start a Paystack settlement — they either blank the Paystack key or never
  call a payment route (see the Paystack bullet below) — so they cannot create issue rows. The in-repo `payment-tests.js` executed this cleanup on 2026-10-19, against
  the isolated test database `nf_test_payment_20261019`: 6 `payment_issues` rows were
  created and all were removed (see its section). Earlier, a guarded copy kept outside
  the repo ran it once against a restored scratch database (Phase 3B.9D, 68/68). The
  `e2e-checkout.js` run of 2026-11-15 created no `payment_issues` rows (auto-increment
  unchanged), so its cleanup of that table has still had nothing to remove.
- **Stage B changed two settlement responses** (deliberately; `server.js` `settlePayment`):
  a delivery address deleted after checkout used to fail the `orders.address_id` foreign
  key as a 500 `SETTLEMENT_ERROR` (and the webhook retried until Paystack gave up); it is
  now **409 `PAID_ADDRESS_MISSING`** on the callback and **200** (rejected, not retried) on
  the webhook. An archived product used to be reported as `PAID_OUT_OF_STOCK`; it is now
  **`PAID_PRODUCT_UNAVAILABLE`** (409 / webhook 200, as before). Both record a payment
  issue. By inspection, `payment-tests.js` and `e2e-checkout.js` do not exercise either
  case (they lower stock; they never archive products or delete a checkout address).
- Stage A changed how verification outcomes are classified. The expectations in
  `payment-tests.js` and `e2e-checkout.js` still hold by inspection (their "failed"
  cases use a definitive Paystack `failed` status). `payment-tests.js` has since been
  re-run on the current code (68/68, 2026-10-19, isolated test database);
  `e2e-checkout.js` now runs only against an isolated test database and passed 29/29 in
  that form on 2026-11-15 (its "failed payment" check passed).
- Every suite checks that `DB_HOST` is `localhost`/`127.0.0.1` and exits otherwise.
  `account-controls-tests.js`, `maintenance-tests.js`,
  `order-status-history-tests.js` and `platform-tests.js` additionally require
  `DB_NAME` to be `neofragrances`. `admin-api-tests.js`, `payment-tests.js` and
  `e2e-checkout.js` instead require the isolated-database guard, an `nf_test_*` database, `DB_HOST=127.0.0.1` and
  `DB_PORT=3308`; the guard rejects `DB_NAME=neofragrances` (exit code 97, verified for
  `payment-tests.js` on 2026-10-19). No suite can reach production or TiDB.
- Paystack is **mocked** by four suites: on 127.0.0.1:5099 by `payment-tests.js` and
  `e2e-checkout.js` (`PAYSTACK_API_BASE` plus a fake `sk_test_mock` key are injected into
  the spawned server), and on 127.0.0.1:5082 / 5084 by `payment-reliability-tests.js` and
  `payment-issues-tests.js` (fake key). Thirteen suites blank `PAYSTACK_SECRET_KEY` in the
  server they start or load. `account-api-tests.js`, `admin-api-tests.js`,
  `offers-multi-product-tests.js`, `scent-family-tests.js` and `platform-tests.js` do not
  set it and never call a payment route that reaches Paystack (`platform-tests.js` sends
  only CORS preflights to `/api/payments/initialize`). `isolated-db-guard-tests.js`
  starts no server. No real payment API call is made.
- **No email leaves the machine.** Email goes through Brevo since 2026-11-30 (`mailer.js`
  needs `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` to send). The suites that set email
  variables blank `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` in the server they start or load
  (`registration-email-failure-tests.js`, `order-status-email-tests.js` and
  `brevo-mailer-tests.js` use a fake key against an in-process stub); the others run with
  `DEV_EMAIL_LOG=true` or without email settings. Three independent barriers stop a real
  send: the isolation guard (`isolated-db-guard.js`) and the no-database preload **refuse to
  start** when `BREVO_API_KEY` is non-empty; both stub dotenv and block `.env`, so a key in
  the local `.env` never reaches a guarded server; and both limit `fetch` to 127.0.0.1.
  The retired `SENDGRID_*` variables are no longer read by any code.
- No secrets live in these files — each generates a random `JWT_SECRET` per run. Fixture
  passwords and fake keys (`sk_test_mock`) are test values only.
- The eighteen database-backed suites do write to a local database — since T04
  (2026-11-13) only ever an isolated `nf_test_*` database on 127.0.0.1:3308, never the
  working `neofragrances` database — (temporary users, addresses, orders, coupons,
  offers, products, reviews, wishlist rows) and delete it again in a `finally` block
  that also restores stock. The last line of a run reports what was left, e.g.
  `cleanup: users=1 orders=0 coupons=0 offers=2 addresses=0 | stock restored: true`
  (`users=1` is the local admin, `offers=2` the real catalog offers).
- **Wishlist cleanup is scoped to the suite's own users, by design.**
  `account-api-tests.js` is the only suite that writes to `wishlist`, and it removes
  those rows with `DELETE FROM wishlist WHERE user_id IN (<its own temporary users>)`.
  It deliberately does **not** delete wishlist rows belonging to the local admin, so a
  non-zero `w` in its cleanup line is that real account's own data, not test leakage.
  Widening that `DELETE` to the whole table would destroy real user data. Don't.

## Webhook tests

`payment-tests.js` covers `POST /api/payments/webhook` end to end against the mock
Paystack: valid `charge.success`, duplicate delivery, webhook-before-callback,
callback-before-webhook, both concurrently, invalid signature, missing signature,
tampered body, unrelated event type, unusable reference, missing and tampered
snapshot, amount mismatch, insufficient stock, and a raw-body case whose JSON has
non-ASCII characters and deliberately odd formatting.

That last one is the only test that fails if the signature is ever computed over
`JSON.stringify(req.body)` instead of the bytes as received — verified by temporarily
making that change, at which point 13 of the 14 webhook tests still passed and only
that one failed. Keep it.

Test signatures are produced with the same fake key the spawned server is given
(`sk_test_mock`); no real Paystack key is involved.

## Gotchas

- **Never pipe a run through `head`/`grep -m`.** Closing the pipe kills the process
  with SIGPIPE before the cleanup block finishes and leaves fixture rows behind.
  Redirect to a log file and grep the file.
- The browser suites leave **~10–19 `msedge.exe` processes** alive per run (command
  line contains `nf-edge`). Kill them between runs; once dozens accumulate the machine
  starves and timing-sensitive checks fail spuriously.
- `admin-e2e.js`, `account-e2e.js` and `restore-app-verify.js` write screenshots into
  **this directory** (`m5-shots/`, `m4-shots/`, `restore-shots/`), which is gitignored
  here. Those paths were already `__dirname`-based and were left as they were.
- Fixture products in `payment-tests.js` / `e2e-checkout.js` are selected as
  `deleted_at IS NULL AND stock_qty BETWEEN 5 AND 47`. That ceiling is
  `MAX_QTY_PER_LINE - OVER_STOCK_PROBE`: the over-stock assertions ask for a quantity
  just above stock, which must stay under `pricing.js`'s `MAX_QTY_PER_LINE = 50` or the
  server rejects it as an invalid *quantity* and the stock check never runs. Keep that
  constant in step with `pricing.js`.

## Phase 10: payment issues list

`GET /api/admin/payment-issues` (admin redesign Phase 10, 2026-11-27):

- **PI1, date filter.** `?from` / `?to` used to be compared as string literals
  (`"2026-11-10 00:00:00"`, `"… 23:59:59"`), which MariaDB / TiDB read in the database
  session's time zone, and an impossible date such as `2026-02-31` passed the format check.
  They are now inclusive Africa/Accra calendar dates turned into epoch seconds in Node
  (`accraDayStartSec` in `payment-issues.js`, the same rule as `accraDayBound()` in `server.js`)
  and compared with `pi.last_seen_at >= FROM_UNIXTIME(?)` / `< FROM_UNIXTIME(?)` (the next Accra
  midnight). Impossible dates answer 400 with their field.
- **10B, `needs_review`.** The list response gains a number: issues resolved by hand
  (`resolution` other than `settled`) while an order exists for the same payment reference — the
  same rule as each row's `manual_resolution_conflict`, but over all issues, so the admin page's
  figure doesn't depend on the current page or tab. The response is otherwise unchanged.

Tests: `payment-issues-tests.js` (DB-free) U7 now expects the `FROM_UNIXTIME(?)` WHERE text;
U7b checks the epoch values, U7c that they are the same with the host at UTC, Los Angeles and
UTC+14, U7d that impossible dates are refused; AD2b / RC8b check `needs_review` before and after
a conflict. `admin-payment-issues-filters-tests.js` (guarded) checks the boundaries against the
real database and the real `needs_review` SQL.

Caveat: only U7–U7d pin the date SQL. Locally the database session runs at UTC (+00:00), the
same as Ghana, so reverting to string literals would not change the guarded suite's day results;
the unit checks are what catch that.
