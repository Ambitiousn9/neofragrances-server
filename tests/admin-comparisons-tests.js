// Phase 2A (2026-11-24): previous-period comparisons on GET /api/admin/summary?days=N and
// GET /api/admin/reports, against the real server.js (:5078, random JWT secret) and an
// ISOLATED nf_test_* database on 127.0.0.1:3308. Runs ONLY under the isolated-database guard
// (see tests/README.md, "Isolated test database"); every fixture is removed afterwards and the
// row counts must return to baseline.
//
// Method: figures are checked as DELTAS (after fixtures minus before), so rows already in the
// test database do not matter. Fixtures are placed exactly on and 1 s either side of the Ghana
// calendar-day boundaries computed by periods.js.
"use strict";
const path = require("path"), crypto = require("crypto");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const iso = require("./support/isolated-suite");
iso.requireIsolation("admin-comparisons-tests.js"); // before dotenv and db.js
require(path.join(process.cwd(), "node_modules/dotenv")).config({ quiet: true });
const jwt = require(path.join(process.cwd(), "node_modules/jsonwebtoken"));
const pool = require(path.join(process.cwd(), "db"));
const P = require(path.join(process.cwd(), "periods"));
if (process.env.DB_HOST !== "127.0.0.1") { console.error("not local"); process.exit(1); }

const SECRET = crypto.randomBytes(32).toString("hex");
const PORT = 5078, API = `http://127.0.0.1:${PORT}`;
const q = async (s, p) => (await pool.query(s, p))[0];
const results = []; const check = (n, c, x = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(typeof x === "string" ? x : JSON.stringify(x)).slice(0, 400) + "]" : ""}`); };
const call = async (url, token) => {
  const r = await fetch(API + url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  let data = null; try { data = await r.json(); } catch (e) {}
  return { status: r.status, data };
};
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;
const PRE_2A_SUMMARY_KEYS = ["low_stock_threshold", "products", "orders", "customers", "offers", "reviews", "recent_orders", "low_stock_products", "recent_reviews", "payment_issues"];
const PRE_2A_REPORT_KEYS = ["days", "daily", "top_products", "brands", "categories", "statuses", "new_customers"];

(async () => {
  await iso.verifyParentIdentity(pool, "admin-comparisons-tests.js");
  const countsSql = "SELECT (SELECT COUNT(*) FROM users) u, (SELECT COUNT(*) FROM orders) o, (SELECT COUNT(*) FROM order_items) oi, (SELECT COUNT(*) FROM addresses) a, (SELECT COUNT(*) FROM order_status_history) h";
  const baseline = (await q(countsSql))[0];
  const stamp = Date.now(); const userIds = [], orderIds = [];
  let server;
  try {
    const mkUser = async (name, role, createdSec) => {
      const id = createdSec === undefined
        ? (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider) VALUES (?, ?, '0200000000', 'x', ?, NOW(), 'local')", [name, `nf-cmp-${name.toLowerCase()}-${stamp}@example.invalid`, role])).insertId
        : (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider, created_at) VALUES (?, ?, '0200000000', 'x', ?, NOW(), 'local', FROM_UNIXTIME(?))", [name, `nf-cmp-${name.toLowerCase()}-${stamp}@example.invalid`, role, createdSec])).insertId;
      userIds.push(id); return id;
    };
    const ADMIN = await mkUser("Ada", "admin");
    const VIEWER = await mkUser("Viewer", "admin");
    await q("UPDATE users SET role = 'customer' WHERE id = ?", [VIEWER]); // a customer for the 403 check, created "now" BEFORE the snapshot
    const tA = jwt.sign({ id: ADMIN, role: "admin" }, SECRET), tC = jwt.sign({ id: VIEWER, role: "customer" }, SECRET);

    server = await iso.startGuardedServer({ suite: "admin-comparisons-tests.js", port: PORT, env: { JWT_SECRET: SECRET, DEV_EMAIL_LOG: "true" } });

    /* ---------- access + validation ---------- */
    check("A1 summary?days=7 needs a login (401) and an admin (403)", (await call("/api/admin/summary?days=7")).status === 401 && (await call("/api/admin/summary?days=7", tC)).status === 403);
    check("A2 reports needs a login (401) and an admin (403)", (await call("/api/admin/reports?days=7")).status === 401 && (await call("/api/admin/reports", tC)).status === 403);
    const badDays = ["13", "abc", "030", "", "-7", "7.0", "30abc"];
    const badRes = [];
    for (const d of badDays) badRes.push(await call(`/api/admin/summary?days=${encodeURIComponent(d)}`, tA));
    badRes.push(await call("/api/admin/summary?days=7&days=30", tA));
    check(`V1 summary: invalid ?days (${badDays.map(d => JSON.stringify(d)).join(", ")}, repeated) -> 400 with a clear message`,
      badRes.every(r => r.status === 400 && r.data && r.data.error === "days must be one of 7, 30, 90, 365."), badRes.map(r => r.status));
    const fb = await call("/api/admin/reports?days=13", tA);
    check("V2 reports: an unsupported ?days still falls back to 30 (unchanged behaviour), comparison included for 30", fb.status === 200 && fb.data.days === 30 && fb.data.comparison.period.days === 30);

    /* ---------- before snapshots ---------- */
    const before = { s: (await call("/api/admin/summary", tA)).data, s7: (await call("/api/admin/summary?days=7", tA)).data, s30: (await call("/api/admin/summary?days=30", tA)).data, r7: (await call("/api/admin/reports?days=7", tA)).data };
    check("K1 summary without ?days has exactly the pre-2A top-level fields (no comparison block)", JSON.stringify(Object.keys(before.s)) === JSON.stringify(PRE_2A_SUMMARY_KEYS), Object.keys(before.s));
    check("K2 summary with ?days keeps every pre-2A field and adds only 'comparison'", JSON.stringify(Object.keys(before.s7)) === JSON.stringify([...PRE_2A_SUMMARY_KEYS, "comparison"]), Object.keys(before.s7));
    check("K3 reports keeps every pre-2A field and adds only 'comparison'", JSON.stringify(Object.keys(before.r7)) === JSON.stringify([...PRE_2A_REPORT_KEYS, "comparison"]), Object.keys(before.r7));

    /* ---------- fixtures on the Ghana boundaries ---------- */
    const b7 = P.periodBounds(7);
    const cs = b7.current.start / 1000, ps = b7.previous.start / 1000, nowS = Math.floor(Date.now() / 1000);
    check("P1 the server's 7-day period equals periods.js (Africa/Accra, [start, end))",
      before.s7.comparison.period.timezone === "Africa/Accra" && before.s7.comparison.period.current.start === new Date(b7.current.start).toISOString()
      && before.s7.comparison.period.current.end === new Date(b7.current.end).toISOString() && before.s7.comparison.period.previous.start === new Date(b7.previous.start).toISOString(), before.s7.comparison.period);
    const custCur = await mkUser("NewCur", "customer", cs);       // first second of the current period
    await mkUser("NewPrev", "customer", cs - 1);                    // last second of the previous period
    await mkUser("NewOld", "customer", ps - 1);                     // before both periods
    const oldAdminSec = ps - 400 * 86400;
    await mkUser("OldAdmin", "admin", oldAdminSec);                 // an admin older than every customer: must NOT set first_customer_at
    const mkOrder = async (total, status, createdSec, tag) => {
      const id = (await q("INSERT INTO orders (user_id, address_id, total, status, payment_reference, created_at) VALUES (?, NULL, ?, ?, ?, FROM_UNIXTIME(?))", [custCur, total, status, `NF-CMP-${stamp}-${tag}`, createdSec])).insertId;
      orderIds.push(id); return id;
    };
    await mkOrder(100.00, "Delivered", cs, "cur-start");             // current (inclusive start)
    const O2 = await mkOrder(250.50, "Processing", nowS - 60, "cur-now"); // current
    await mkOrder(999.00, "Cancelled", nowS - 30, "cur-cancel");     // excluded everywhere
    await mkOrder(40.25, "Shipped", cs - 1, "prev-end");             // previous (last second)
    await mkOrder(60.00, "Pending", ps, "prev-start");               // previous (inclusive start)
    await mkOrder(70.00, "Delivered", ps - 1, "old");                // before the 7-day previous period

    const after = { s: (await call("/api/admin/summary", tA)).data, s7: (await call("/api/admin/summary?days=7", tA)).data, s30: (await call("/api/admin/summary?days=30", tA)).data, r7: (await call("/api/admin/reports?days=7", tA)).data };
    if (after.s7.comparison.period.current.start !== before.s7.comparison.period.current.start) {
      console.log("NOTE: the Accra calendar day changed during the run; delta checks are not meaningful. Re-run the suite.");
      check("R0 run did not straddle Accra midnight", false);
    }
    const d = (a, b, k) => Math.round((a.comparison[k].revenue - b.comparison[k].revenue) * 100) / 100;
    const dn = (a, b, k, f) => a.comparison[k][f] - b.comparison[k][f];

    /* ---------- 7-day figures ---------- */
    check("F1 7 days, current: +350.50 revenue and +2 orders (boundary-start order in, cancelled order out)", near(d(after.s7, before.s7, "current"), 350.5) && dn(after.s7, before.s7, "current", "orders") === 2, [d(after.s7, before.s7, "current"), dn(after.s7, before.s7, "current", "orders")]);
    check("F2 7 days, previous: +100.25 revenue and +2 orders (its first and last second both in; the second before it out)", near(d(after.s7, before.s7, "previous"), 100.25) && dn(after.s7, before.s7, "previous", "orders") === 2, [d(after.s7, before.s7, "previous"), dn(after.s7, before.s7, "previous", "orders")]);
    check("F3 7 days, new customers: +1 current (created at the boundary) and +1 previous (1 s before it); admins never counted",
      dn(after.s7, before.s7, "current", "new_customers") === 1 && dn(after.s7, before.s7, "previous", "new_customers") === 1);
    const c7 = after.s7.comparison;
    check("F4 average order value = revenue / orders for each period, null only with no orders",
      ["current", "previous"].every(k => c7[k].orders ? c7[k].average_order_value === Math.round((c7[k].revenue / c7[k].orders) * 100) / 100 : c7[k].average_order_value === null), c7);
    check("F5 change block follows periods.changeOf exactly (order history for revenue/orders/AOV, customer history for new customers; no caps; null percent on zero previous / partial history)",
      JSON.stringify(c7.change) === JSON.stringify(P.changeOf(c7.current, c7.previous, c7.period.history, c7.period.customer_history)), c7.change);
    const minRow = (await q("SELECT UNIX_TIMESTAMP(MIN(created_at)) AS m FROM orders"))[0];
    check("F6 first_order_at is the earliest order in the database; history is consistent with it",
      c7.period.first_order_at === new Date(Math.round(Number(minRow.m) * 1000)).toISOString() && c7.period.history === P.historyCoverage(Math.round(Number(minRow.m) * 1000), b7), [c7.period.first_order_at, c7.period.history]);
    // Customer registration history (audit fix 2026-11-24): earliest users.created_at among CUSTOMERS only.
    const minCust = (await q("SELECT UNIX_TIMESTAMP(MIN(created_at)) AS m FROM users WHERE role = 'customer'"))[0];
    const minAny = (await q("SELECT UNIX_TIMESTAMP(MIN(created_at)) AS m FROM users"))[0];
    const custMs = minCust.m === null ? null : Math.round(Number(minCust.m) * 1000);
    check("F6b first_customer_at is the earliest CUSTOMER registration in the database (admins excluded); customer_history is consistent with it",
      c7.period.first_customer_at === (custMs === null ? null : new Date(custMs).toISOString()) && c7.period.customer_history === P.historyCoverage(custMs, b7),
      [c7.period.first_customer_at, c7.period.customer_history, minCust.m, minAny.m]);
    check("F6c the fixture customer dated before the 7-day previous period makes customer history full",
      c7.period.customer_history === "full" && Date.parse(c7.period.first_customer_at) <= b7.previous.start);
    check("F6e an admin account older than every customer does not move first_customer_at",
      Date.parse(c7.period.first_customer_at) > oldAdminSec * 1000 && Number(minAny.m) <= oldAdminSec, [c7.period.first_customer_at, oldAdminSec]);
    check("F6d the period block carries both histories and both first dates (and nothing else new)",
      JSON.stringify(Object.keys(c7.period)) === JSON.stringify(["days", "timezone", "current", "previous", "first_order_at", "history", "first_customer_at", "customer_history"]), Object.keys(c7.period));

    /* ---------- 30-day figures ---------- */
    check("F7 30 days: all five non-cancelled fixtures are current (+520.75, +5 orders), previous unchanged",
      near(d(after.s30, before.s30, "current"), 520.75) && dn(after.s30, before.s30, "current", "orders") === 5 && near(d(after.s30, before.s30, "previous"), 0) && dn(after.s30, before.s30, "previous", "orders") === 0);
    check("F8 30 days: the three dated customers are all new in the current period", dn(after.s30, before.s30, "current", "new_customers") === 3);

    /* ---------- existing fields unchanged in meaning ---------- */
    check("E1 lifetime revenue/orders unchanged in meaning: +520.75 revenue, +6 orders (cancelled counted in total, not in revenue)",
      near(after.s.orders.revenue - before.s.orders.revenue, 520.75) && after.s.orders.total - before.s.orders.total === 6);
    check("E2 rolling last_30_days (NOW() - 30 days) still behaves as before: +520.75 / +5", near(after.s.orders.last_30_days.revenue - before.s.orders.last_30_days.revenue, 520.75) && after.s.orders.last_30_days.orders - before.s.orders.last_30_days.orders === 5);
    check("E3 summary without ?days still has no comparison after fixtures", !("comparison" in after.s));

    /* ---------- reports ---------- */
    const r7 = after.r7;
    check("R1 reports?days=7 comparison equals summary?days=7 comparison (one shared definition)", JSON.stringify(r7.comparison) === JSON.stringify(after.s7.comparison));
    const dailySum = Math.round(r7.daily.reduce((s, x) => s + x.revenue, 0) * 100) / 100, dailyOrders = r7.daily.reduce((s, x) => s + x.orders, 0);
    check("R2 reports daily series adds up to the comparison's current period (same Ghana boundary)", near(dailySum, r7.comparison.current.revenue) && dailyOrders === r7.comparison.current.orders, [dailySum, r7.comparison.current]);
    const startDay = new Date(b7.current.start).toISOString().slice(0, 10), today = new Date(b7.current.end - 1).toISOString().slice(0, 10);
    check("R3 daily buckets are Accra calendar days inside the period; the boundary-start order lands on the first day",
      r7.daily.every(x => x.day >= startDay && x.day <= today) && r7.daily.some(x => x.day === startDay) && r7.daily.some(x => x.day === today), r7.daily);
    const startBefore = (before.r7.daily.find(x => x.day === startDay) || { revenue: 0 }).revenue, startAfter = (r7.daily.find(x => x.day === startDay) || { revenue: 0 }).revenue;
    check("R4 first-day bucket grew by exactly the 100.00 boundary order (the 40.25 order 1 s earlier is not in the report)", near(startAfter - startBefore, 100));

    /* ---------- the database session time zone does not matter ---------- */
    const conn = await pool.getConnection();
    let tzResults = [];
    try {
      const cq = async (sql, params) => (await conn.query(sql, params))[0];
      for (const tz of ["+00:00", "-08:00", "+05:00", "+13:00"]) { await conn.query("SET SESSION time_zone = ?", [tz]); tzResults.push(JSON.stringify(await P.comparisonFigures(cq, b7))); }
    } finally { conn.destroy(); } // never hand a connection with a changed session back to the pool
    check("T1 identical figures with the session time zone at +00:00, -08:00, +05:00 and +13:00 (MariaDB 10.4 allows -12:59..+13:00)", tzResults.length === 4 && tzResults.every(x => x === tzResults[0]), tzResults.map(x => x.slice(0, 80)));

    /* ---------- revenue follows the CURRENT status (existing definition) ---------- */
    await q("UPDATE orders SET status = 'Cancelled' WHERE id = ?", [O2]);
    const cancelled = (await call("/api/admin/summary?days=7", tA)).data;
    check("S1 cancelling an order later removes it from its period's revenue (current-status definition, as before)",
      near(after.s7.comparison.current.revenue - cancelled.comparison.current.revenue, 250.5) && after.s7.comparison.current.orders - cancelled.comparison.current.orders === 1);

    const r90 = (await call("/api/admin/summary?days=90", tA)).data, r365 = (await call("/api/admin/summary?days=365", tA)).data;
    check("S2 90 and 365 days are supported and report their own period length", r90.comparison.period.days === 90 && r365.comparison.period.days === 365
      && (Date.parse(r365.comparison.period.current.end) - Date.parse(r365.comparison.period.current.start)) === 365 * P.DAY_MS);
    console.log("\nexample summary?days=7 comparison:\n" + JSON.stringify(after.s7.comparison, null, 2));
  } catch (err) {
    console.error(err); check("suite ran without an unexpected error", false, err.message);
  } finally {
    if (server) iso.stopServer(server);
    try {
      if (orderIds.length) { await q("DELETE FROM order_status_history WHERE order_id IN (?)", [orderIds]).catch(() => {}); await q("DELETE FROM order_items WHERE order_id IN (?)", [orderIds]); await q("DELETE FROM orders WHERE id IN (?)", [orderIds]); }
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
