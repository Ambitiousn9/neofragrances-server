# Deployment environment (staging and production)

Backlog items P6.5 (environment documentation), P7.1 (staging) and P7.2 (host configuration).
Written 2026-11-27. This file lists **names and rules only — never values**. Both repositories are
public: secrets go into the Render and Netlify dashboards, never into Git.

## 1. The route (owner decision D1, 2026-11-27: route A)

| Environment | Frontend | API | Database | Code comes from |
|---|---|---|---|---|
| Local | `http://127.0.0.1:5500` (static server) | `http://localhost:5000` | MariaDB 10.4, `127.0.0.1:3308` | working trees |
| **Staging** (to be created) | a separate Netlify site | a separate Render web service | a separate TiDB Cloud database | the `rebuild` repositories, branch `feature/neofragrances-project-baseline` |
| **Production** (live, unchanged) | `https://neofragrances.netlify.app` | `https://neofragrances-server.onrender.com` | TiDB Cloud (production) | the `origin` repositories, `main` |

- Production keeps deploying from `origin`. Nothing in staging may point at production's API or database.
- Release: once staging passes (P7.5, P8.x), the rebuild reaches production through a pull request from the
  `rebuild` branch into `origin` `main`, so the live hosts keep their current settings (P6.6).
- The owner creates the staging services in their own accounts; the settings below are what they need.

## 2. Before staging can work: one code change (needs owner approval)

The frontend decides which API to call by hostname. Today **every non-local hostname calls the production
API**:

- `js/main.js` (`API_BASE`): local hostnames → `http://localhost:5000`; private LAN addresses →
  `http://<host>:5000`; everything else → `https://neofragrances-server.onrender.com`.
- `maintenance.html` and `404.html` carry the same production origin.
- The security headers in `_headers` (53 rules) allow `connect-src` only to that production API (plus
  `'self'` and Google Sign-In).

So a staging site deployed as it is would send its requests — sign-ins, orders, payments — to the **live
API and database**. Before the first staging deploy, the frontend needs a staging hostname → staging API
mapping and the staging API origin added to `connect-src` (staging rules only). That is a separate,
owner-approved code change with its own tests (`site-origin-tests.js`, both security-header suites and the
maintenance page suite pin the current origins).

## 3. Render — the API (`neofragrances-server`)

| Setting | Staging | Production | Rule |
|---|---|---|---|
| Runtime | Node **20.9 or newer** | same | `package.json` `engines` `>=20.9.0`; `sharp` 0.35.5 (profile pictures) will not install on Node 18 |
| Build command | `npm ci` | same | the lock file pins every dependency (it includes the `sharp` Linux x64 binaries) |
| Start command | `npm start` | same | runs `node server.js` |
| Branch / repo | `rebuild`, `feature/neofragrances-project-baseline` | `origin`, `main` | route A |

Environment variables (names from `.env.example`, rules from `config-check.js` and the code):

| Variable | Required | Rule | Staging vs production |
|---|---|---|---|
| `NODE_ENV` | **yes** | must be `production` on Render — the server refuses to start otherwise (`RENDER` is set by Render itself) | `production` on both |
| `JWT_SECRET` | **yes** | at least 32 characters; signs sign-in tokens | **different values** on staging and production |
| `PAYMENT_SIGNING_SECRET` | **yes** | at least 32 characters and **different from `JWT_SECRET`**; signs the payment snapshot | different values on each |
| `FRONTEND_URL` | **yes** | the exact frontend origin, `https://…`, no path; always allowed by CORS; builds the Paystack return address (`/payment-callback.html`) and the links in verification, password-reset and order-status emails | the staging site on staging, `https://neofragrances.netlify.app` on production |
| `CORS_ORIGINS` | optional | comma-separated extra browser origins; in production only these and `FRONTEND_URL` are allowed | usually unset (`FRONTEND_URL` is enough) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | **yes** | the TiDB Cloud connection (TiDB Cloud's port is normally 4000) | the **staging database** on staging — never production's |
| `DB_SSL` | **yes** | `true` for TiDB Cloud (TLS 1.2+, certificate verified, `db.js`) | `true` on both |
| `PAYSTACK_SECRET_KEY` | **yes** | Paystack secret key | the **test** key (`sk_test_…`) on staging; the live key only on production |
| `PAYSTACK_API_BASE` | no | **leave unset** (only for local mocks) | unset on both |
| `BREVO_API_KEY` | **yes** for real emails | the Brevo API key (transactional email HTTP API, `mailer.js`); sent only in the `api-key` header, never logged | a separate key per environment if possible |
| `BREVO_SENDER_EMAIL` | **yes** for real emails | the From address; it must be a sender verified in Brevo. Without it no email is sent and `config-check` warns at startup | staging may use the same sender; check deliverability (domain authentication recommended) |
| `BREVO_SANDBOX` | no | **local testing only**: `true` makes Brevo validate but not deliver; ignored in production (startup warning if set) | unset on both |
| `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`, `EMAIL_USER`, `EMAIL_APP_PASSWORD` | **no — retired** | not read by any code since 2026-11-30 (Brevo replaced SendGrid); `config-check` warns while they are present | remove them |
| `GOOGLE_CLIENT_ID` | optional | Google Sign-In stays hidden while it is unset (`/api/config/google-client-id`) | add each frontend origin to the OAuth client's authorised JavaScript origins (P7.4) |
| `DEV_EMAIL_LOG` | no | **never set in production** (it is ignored there anyway) | unset on both |
| `PORT` | no | Render sets it; the server falls back to 5000 locally | — |
| `ACCOUNT_CACHE_MAX` | no | size of the account-status cache, default 5000 | unset |

After each deploy:
- the Render log must show no `config-check` error (the server exits on one);
- `GET /api/health` must answer `{"status":"ok","database":"ok"}`;
- a request with an unknown `Origin` must get no `Access-Control-Allow-Origin` header;
- `app.set("trust proxy", 1)` assumes exactly one proxy hop in front (Render); rate limits depend on it —
  verify on staging (P1.13).

## 4. Netlify — the frontend (`neofragrances-frontend`)

| Setting | Staging | Production |
|---|---|---|
| Repo / branch | `rebuild`, `feature/neofragrances-project-baseline` | `origin`, `main` |
| Build command | none (static site) | none |
| Publish directory | the repository root | same |

- `_headers` carries every security header and the Content-Security-Policy; check them on the staging site
  (P7.1: G-2, G-3, the maintenance page hash).
- The publish directory is the repository root, so `tests/` and the Markdown files are served as static files
  too. Nothing in them is secret, but they are public; decide whether to exclude them (P7.1).
- The Stardom font file is not in the repository (decision D18): until D18 is resolved a deployed site makes
  one failed font request per page (10 references) and the display headings fall back to Fraunces.
- Four photographs (D17) and the login photograph (backlog section 7) still need their source and licence
  recorded before launch.

## 5. Third-party settings

| Service | Staging | Production |
|---|---|---|
| Paystack | test mode; webhook `https://<staging API>/api/payments/webhook`; send a signed test event (P7.3) | live mode; webhook on the production API |
| Google Sign-In | staging frontend origin in the OAuth client (P7.4) | production origin |
| Brevo | verified sender; one real verification email delivered to the owner's own address (P7.2) | same; domain authentication (SPF/DKIM) recommended for deliverability |
| TiDB Cloud | a separate staging database: migrations 001–012 applied in order with their pre-checks (P5.1); offer times checked against `NOW()` (P5.6) | read-only version check first (P5.2, needs approval), a verified backup (P5.3), then 002–012 in order |

## 6. Order of work

1. Owner approves the staging API-origin change (section 2); it is built and tested locally.
2. Owner creates the staging database, Render service and Netlify site with the settings above.
3. Migrations 001–012 on the staging database; staging deploy; P7.3, P7.4; the staging pass P7.5.
4. Final QA (P8.1–P8.5) on staging; the rollback plan (`docs/ROLLBACK-PLAN.md`) reviewed.
5. Production: P5.2 version check → P5.3 backup → migrations 002–012 → the pull request into `origin` `main`.
