# Rollback plan (code and database)

Backlog item P8.6. Draft written 2026-11-27 for the route A release (owner decision D1): staging from the
`rebuild` repositories, then a pull request into `origin` `main`. **Review it, and rehearse it on staging,
before launch.** No values or credentials belong here.

## 1. Before the release (prerequisites)

1. **A verified production backup** taken immediately before any production change (P5.3), with the time it
   was taken written down. Without it, nothing below can restore data.
2. **The last good production commits** written down: frontend `origin` `main` and backend `origin` `main`
   at the moment of release (as of 2026-11-20 they were `d673a6c` and `ec3f18b`; confirm on the day).
3. **The previous deploys** still listed in Netlify (Deploys) and Render (Events), so each can be restored
   with one click.
4. Exports of any table whose rollback discards data (section 4), taken just before rolling back.

## 2. Order of operations

The new code expects the new schema. Every migration only **adds** columns, tables, indexes or constraints,
so the old code should keep running on the new schema, with one known exception to check on staging: 010
adds a one-review-per-customer-per-product rule, so if the old code lets a customer post a second review of
the same product, that insert is now refused. So:

- **Going forward:** migrations first, then the code.
- **Going back:** the code first, then — only if necessary — the migrations, newest first.

Most problems should need only step 3 (code). Roll migrations back only if a migration itself is the
problem, because several rollbacks discard data recorded since the release.

## 3. Code rollback (fast, no data loss)

1. **Netlify (frontend):** Deploys → the last good production deploy → "Publish deploy". Takes effect at once.
2. **Render (API):** Events → the last good deploy → "Rollback". Wait for the service to answer
   `GET /api/health` with `{"status":"ok","database":"ok"}`.
3. **Git:** revert the release merge on `origin` `main` (a revert commit, never a force-push), so the next
   automatic deploy does not bring the release back.
4. Check: the storefront loads, sign-in works, a product page shows prices, the admin dashboard loads.

Environment variables changed for the release (section 3 of `docs/DEPLOYMENT-ENVIRONMENT.md`) can stay: the
old code ignores the ones it does not use. `NODE_ENV=production` and the secrets are needed by both.

## 4. Database rollback (only if a migration is the problem)

Run the ROLLBACK block from each migration file, **newest first**, after the code rollback. What each loses:

| # | Rollback | Data lost |
|---|---|---|
| 012 | drop `user_avatars.show_on_reviews` | customers' "show my picture on reviews" choices |
| 011 | drop table `user_avatars` | **every stored profile picture** — export first if they matter |
| 010 | drop index `uq_reviews_product_user` | none (removes the one-review-per-customer guard) |
| 009 | drop table `payment_issues` | **every recorded payment issue and its resolution notes** — export first (`SELECT * FROM payment_issues`) |
| 008 | drop constraint, index and column `products.scent_family` | scent families assigned since — export `id, scent_family` first |
| 007 | drop index `uq_offer_products_offer_product` | none (removes the guard) |
| 006 | drop table `order_status_history` | **all order status history** — roll the code back first: the admin status change writes to this table |
| 005 | drop `users.token_version`, `disabled_reason`, `disabled_at` | which accounts were disabled and why; every account becomes active again |
| 004 | drop `reviews.hidden` | moderation: every hidden review becomes visible (recalculate product ratings afterwards if any were hidden) |
| 003 | drop table `app_settings` | the maintenance-mode setting (the site returns to "maintenance off") |
| 002 | drop `coupons.active` | which coupons were switched off (every coupon becomes usable) |

001 was applied to production before this release; it is not part of this rollback.

If data matters more than the schema (for example orders placed after the release), **do not drop tables**:
roll back the code only, and fix forward.

## 5. Full restore (last resort)

If the database itself is damaged: restore the P5.3 backup into a **new** TiDB database, point the API's
`DB_*` variables at it, and redeploy. Everything recorded after the backup (orders, accounts, reviews) is
not in it; export those rows from the damaged database first if it is still readable, and reconcile them
with Paystack.

## 6. Rehearsal (on staging, before launch)

1. Deploy the release to staging; place a test order (Paystack test mode).
2. Roll back the code on staging (section 3); check the storefront and admin still work on the new schema.
3. Roll back migrations 012 → 011 on the staging database; check the code still runs; re-apply them.
4. Write down how long each step took and anything that did not match this plan; update this file.

## 7. Who decides

The owner decides whether to roll back. Rolling back code is always safe to try first; dropping a table
needs the owner's explicit approval at the time, after the exports in section 4.
