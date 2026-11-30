// Admin redesign Phase 10 (PI1, 2026-11-27): payment issues list date filter.
//   ?from / ?to are inclusive Africa/Accra calendar dates turned into epoch boundaries in Node
//   (payment-issues.js parseListQuery) and compared with FROM_UNIXTIME(?), as the orders list
//   does since Phase 4C. Before, string literals ("2026-11-10 00:00:00") were read in the
//   database session's time zone.
// Against the real server.js (:5088, random JWT secret) and an ISOLATED nf_test_* database on
// 127.0.0.1:3308. Runs ONLY under the isolated-database guard (tests/README.md, "Isolated test
// database"); every fixture is removed afterwards and the row counts must return to baseline.
// The server is started twice, with the host clock at UTC+14 and at UTC-8, to show that the host
// time zone does not move the day boundaries. Fixtures are isolated by a unique reference term.
"use strict";
const path = require("path"), crypto = require("crypto");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const iso = require("./support/isolated-suite");
iso.requireIsolation("admin-payment-issues-filters-tests.js"); // before dotenv and db.js
require(path.join(process.cwd(), "node_modules/dotenv")).config({ quiet: true });
const jwt = require(path.join(process.cwd(), "node_modules/jsonwebtoken"));
const pool = require(path.join(process.cwd(), "db"));
if (process.env.DB_HOST !== "127.0.0.1") { console.error("not local"); process.exit(1); }

const SECRET = crypto.randomBytes(32).toString("hex");
const PORT = 5088, API = `http://127.0.0.1:${PORT}`;
const q = async (s, p) => (await pool.query(s, p))[0];
const results = []; const check = (n, c, x = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(typeof x === "string" ? x : JSON.stringify(x)).slice(0, 300) + "]" : ""}`); };
const call = async (url, token) => { const r = await fetch(API + url, { headers: token ? { Authorization: `Bearer ${token}` } : {} }); let data = null; try { data = await r.json(); } catch (e) {} return { status: r.status, data }; };

(async () => {
  await iso.verifyParentIdentity(pool, "admin-payment-issues-filters-tests.js");
  const countsSql = "SELECT (SELECT COUNT(*) FROM users) u, (SELECT COUNT(*) FROM payment_issues) pi, (SELECT COUNT(*) FROM orders) o";
  const baseline = (await q(countsSql))[0];
  const stamp = Date.now(), tag = `Pif${stamp}`;
  const userIds = [], issueIds = [], orderIds = [];
  let server;
  try {
    const ADMIN = (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider) VALUES (?, ?, '0200000000', 'x', 'admin', NOW(), 'local')", [`Admin ${tag}`, `nf-pif-admin-${stamp}@gmail.com`])).insertId;
    userIds.push(ADMIN);
    const tA = jwt.sign({ id: ADMIN, role: "admin" }, SECRET);
    // Day D = 10 Nov 2026 in Accra (UTC+0): [D 00:00, D+1 00:00).
    const D = Date.UTC(2026, 10, 10) / 1000, DAYS = 86400;
    const mkIssue = async (n, lastSeenSec, status = "open") => {
      const id = (await q(`INSERT INTO payment_issues (payment_reference, evidence, category, first_source, last_source, status, resolution, first_seen_at, last_seen_at)
                           VALUES (?, 'paystack_verified', 'settlement_error', 'callback', 'callback', ?, ?, FROM_UNIXTIME(?), FROM_UNIXTIME(?))`,
        [`NF-${tag}-${n}`, status, status === "resolved" ? "no_action_needed" : null, lastSeenSec - 60, lastSeenSec])).insertId;
      issueIds.push(id); return id;
    };
    const I1 = await mkIssue(1, D);                       // first second of D
    const I2 = await mkIssue(2, D - 1);                   // last second of D-1
    const I3 = await mkIssue(3, D + DAYS - 1);            // last second of D
    const I4 = await mkIssue(4, D + DAYS);                // first second of D+1
    const I5 = await mkIssue(5, D + DAYS / 2, "resolved"); // midday of D, resolved
    // 10B: needs_review counts issues resolved by hand while an order exists for the same payment.
    const reviewBefore = (await q("SELECT COUNT(*) AS n FROM payment_issues pi WHERE pi.status = 'resolved' AND pi.resolution IS NOT NULL AND pi.resolution <> 'settled' AND EXISTS (SELECT 1 FROM orders o WHERE o.payment_reference = pi.payment_reference)"))[0].n;
    orderIds.push((await q("INSERT INTO orders (user_id, address_id, total, status, payment_reference) VALUES (?, NULL, 10.00, 'Processing', ?)", [ADMIN, `NF-${tag}-5`])).insertId);

    const run = async (label) => {
      const list = async (qs) => call(`/api/admin/payment-issues?q=${tag}&${qs}`, tA);
      const ids = r => (r.data && r.data.issues ? r.data.issues.map(i => i.id).sort((x, y) => x - y) : r.status);
      const sorted = a => a.slice().sort((x, y) => x - y);
      let r = await list("status=all");
      check(`${label} 1. reference search only: all 5 fixtures`, r.status === 200 && r.data.total === 5, r.data && r.data.total);
      r = await list("status=all&from=2026-11-10&to=2026-11-10");
      check(`${label} 2. one Ghana day (from = to = 10 Nov): its first and last second are in, the seconds either side are out`,
        JSON.stringify(ids(r)) === JSON.stringify(sorted([I1, I3, I5])), ids(r));
      r = await list("status=open&from=2026-11-10&to=2026-11-10");
      check(`${label} 3. the status filter still applies with dates (open only)`, JSON.stringify(ids(r)) === JSON.stringify(sorted([I1, I3])), ids(r));
      r = await list("status=all&from=2026-11-11");
      check(`${label} 4. 'from' alone: starts at 00:00 Accra on that day`, JSON.stringify(ids(r)) === JSON.stringify([I4]), ids(r));
      r = await list("status=all&to=2026-11-09");
      check(`${label} 5. 'to' alone: includes the whole of that day (its last second)`, JSON.stringify(ids(r)) === JSON.stringify([I2]), ids(r));
      r = await list("status=all&from=2026-02-31");
      check(`${label} 6. an impossible date is refused (400, field 'from'), not misread`, r.status === 400 && r.data.field === "from", r);
      r = await list("status=all&from=10-11-2026");
      check(`${label} 7. a malformed date is still refused (400)`, r.status === 400, r.status);
      r = await list("status=open");
      check(`${label} 10B. the list's needs_review counts the conflict (resolved by hand, order exists) whatever the tab`, r.data.needs_review === Number(reviewBefore) + 1, [r.data.needs_review, Number(reviewBefore)]);
      check(`${label} 8. access: 401 without a token`, (await call(`/api/admin/payment-issues?q=${tag}`)).status === 401);
    };

    server = await iso.startGuardedServer({ suite: "admin-payment-issues-filters-tests.js", port: PORT, env: { JWT_SECRET: SECRET, DEV_EMAIL_LOG: "true", TZ: "Pacific/Kiritimati" } });
    await run("[host UTC+14]");
    iso.stopServer(server); server = null;
    await new Promise(r => setTimeout(r, 1500));
    server = await iso.startGuardedServer({ suite: "admin-payment-issues-filters-tests.js", port: PORT, env: { JWT_SECRET: SECRET, DEV_EMAIL_LOG: "true", TZ: "America/Los_Angeles" } });
    await run("[host UTC-8]");

    // The SQL pattern itself is independent of the DATABASE session time zone (Phase 2A method).
    const conn = await pool.getConnection(); const seen = [];
    try {
      for (const tz of ["+00:00", "-08:00", "+13:00"]) {
        await conn.query("SET SESSION time_zone = ?", [tz]);
        const [[row]] = await conn.query("SELECT COUNT(*) AS n FROM payment_issues WHERE id IN (?) AND last_seen_at >= FROM_UNIXTIME(?) AND last_seen_at < FROM_UNIXTIME(?)", [issueIds, D, D + DAYS]);
        seen.push(Number(row.n));
      }
    } finally { conn.destroy(); }
    check("9. the boundary query counts the same 3 issues with the database session at +00:00, -08:00 and +13:00", JSON.stringify(seen) === "[3,3,3]", seen);
  } catch (err) {
    console.error(err); check("suite ran without an unexpected error", false, err.message);
  } finally {
    if (server) iso.stopServer(server);
    try {
      if (issueIds.length) await q("DELETE FROM payment_issues WHERE id IN (?)", [issueIds]);
      if (orderIds.length) { await q("DELETE FROM order_status_history WHERE order_id IN (?)", [orderIds]); await q("DELETE FROM orders WHERE id IN (?)", [orderIds]); }
      if (userIds.length) { for (const t of ["addresses", "wishlist", "reviews", "password_resets", "email_verifications"]) await q(`DELETE FROM ${t} WHERE user_id IN (?)`, [userIds]); await q("DELETE FROM users WHERE id IN (?)", [userIds]); }
      const now = (await q(countsSql))[0];
      console.log("\nbaseline:", JSON.stringify(baseline), "\nafter:   ", JSON.stringify(now));
      check("database back to baseline", JSON.stringify(baseline) === JSON.stringify(now));
    } catch (e) { console.error(e); check("cleanup", false, e.message); }
    await pool.end().catch(() => {});
    const ok = results.filter(Boolean).length;
    console.log(`\n${ok}/${results.length} passed`);
    process.exit(ok === results.length ? 0 : 1);
  }
})();
