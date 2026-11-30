// Phase 4C (2026-11-24): admin orders list filters.
//   D4 — status_counts follow the search and date filters (not the status filter), same shape as before.
//   D5 — ?from / ?to are inclusive Africa/Accra calendar dates turned into epoch boundaries in Node.
// Against the real server.js (:5085, random JWT secret) and an ISOLATED nf_test_* database on
// 127.0.0.1:3308. Runs ONLY under the isolated-database guard (tests/README.md, "Isolated test
// database"); every fixture is removed afterwards and the row counts must return to baseline.
// The server is started twice, with the host clock at UTC+14 and at UTC-8, to show that the host
// time zone does not move the day boundaries. Fixtures are isolated by a unique search term.
"use strict";
const path = require("path"), crypto = require("crypto");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const iso = require("./support/isolated-suite");
iso.requireIsolation("admin-orders-filters-tests.js"); // before dotenv and db.js
require(path.join(process.cwd(), "node_modules/dotenv")).config({ quiet: true });
const jwt = require(path.join(process.cwd(), "node_modules/jsonwebtoken"));
const pool = require(path.join(process.cwd(), "db"));
if (process.env.DB_HOST !== "127.0.0.1") { console.error("not local"); process.exit(1); }

const SECRET = crypto.randomBytes(32).toString("hex");
const PORT = 5085, API = `http://127.0.0.1:${PORT}`;
const STATUSES = ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"];
const q = async (s, p) => (await pool.query(s, p))[0];
const results = []; const check = (n, c, x = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(typeof x === "string" ? x : JSON.stringify(x)).slice(0, 400) + "]" : ""}`); };
const call = async (url, token) => { const r = await fetch(API + url, { headers: token ? { Authorization: `Bearer ${token}` } : {} }); let data = null; try { data = await r.json(); } catch (e) {} return { status: r.status, data }; };

(async () => {
  await iso.verifyParentIdentity(pool, "admin-orders-filters-tests.js");
  const countsSql = "SELECT (SELECT COUNT(*) FROM users) u, (SELECT COUNT(*) FROM orders) o, (SELECT COUNT(*) FROM order_items) oi, (SELECT COUNT(*) FROM order_status_history) h";
  const baseline = (await q(countsSql))[0];
  const stamp = Date.now(), tag = `Flt${stamp}`;
  const userIds = [], orderIds = [];
  let server;
  try {
    const mkUser = async (name, role) => { const id = (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider) VALUES (?, ?, '0200000000', 'x', ?, NOW(), 'local')", [name, `nf-${tag.toLowerCase()}-${name.split(" ")[0].toLowerCase()}@example.invalid`, role])).insertId; userIds.push(id); return id; };
    const ADMIN = await mkUser(`Admin ${tag}`, "admin");
    const A = await mkUser(`Kofi ${tag}`, "customer"), B = await mkUser(`Esi ${tag}`, "customer");
    const tA = jwt.sign({ id: ADMIN, role: "admin" }, SECRET);
    // Day D = 10 Nov 2026 in Accra (UTC+0): [D 00:00, D+1 00:00).
    const D = Date.UTC(2026, 10, 10) / 1000, DAYS = 86400;
    const mkOrder = async (uid, status, createdSec, ref) => { const id = (await q("INSERT INTO orders (user_id, address_id, total, status, payment_reference, created_at) VALUES (?, NULL, 100.00, ?, ?, FROM_UNIXTIME(?))", [uid, status, ref, createdSec])).insertId; orderIds.push(id); return id; };
    const O1 = await mkOrder(A, "Pending", D, null);                          // first second of D
    const O2 = await mkOrder(A, "Processing", D - 1, null);                   // last second of D-1
    const O3 = await mkOrder(B, "Delivered", D + DAYS - 1, null);             // last second of D
    const O4 = await mkOrder(B, "Cancelled", D + DAYS, null);                 // first second of D+1
    const O5 = await mkOrder(A, "Shipped", D + DAYS / 2, `NF-${tag}-REF`);   // midday of D

    const run = async (label) => {
      const list = async (qs) => (await call(`/api/admin/orders?${qs}`, tA)).data;
      const ids = d => d.orders.map(o => o.id).sort((x, y) => x - y);
      const cnt = d => STATUSES.map(s => d.status_counts[s]).join(",");
      let d = await list(`q=${tag}`);
      check(`${label} 1. search only: all 5 fixtures; every tab counts its own (1 each)`, d.total === 5 && cnt(d) === "1,1,1,1,1", [d.total, cnt(d)]);
      check(`${label} 1b. response shape unchanged (orders, total, page, pageSize, status_counts with exactly the 5 statuses)`,
        JSON.stringify(Object.keys(d)) === JSON.stringify(["orders", "total", "page", "pageSize", "status_counts"]) && JSON.stringify(Object.keys(d.status_counts)) === JSON.stringify(STATUSES));
      d = await list(`q=${tag}&from=2026-11-10&to=2026-11-10`);
      check(`${label} 2. one Ghana day (from = to = 10 Nov): its first and last second are in, the seconds either side are out`,
        JSON.stringify(ids(d)) === JSON.stringify([O1, O3, O5].sort((x, y) => x - y)) && cnt(d) === "1,0,1,1,0", [ids(d), cnt(d)]);
      d = await list(`q=${tag}&from=2026-11-10&to=2026-11-10&status=Delivered`);
      check(`${label} 3. a status tab narrows the list but not the counts (the tabs still show the day's 3 orders by status)`, JSON.stringify(ids(d)) === JSON.stringify([O3]) && cnt(d) === "1,0,1,1,0", [ids(d), cnt(d)]);
      d = await list(`q=${encodeURIComponent(`nf-${tag.toLowerCase()}-esi`)}`);
      check(`${label} 4. counts follow a customer search (Esi: Delivered 1, Cancelled 1)`, d.total === 2 && cnt(d) === "0,0,0,1,1", [d.total, cnt(d)]);
      d = await list(`q=${encodeURIComponent(`NF-${tag}-REF`)}`);
      check(`${label} 5. counts follow a payment-reference search`, d.total === 1 && cnt(d) === "0,0,1,0,0", [d.total, cnt(d)]);
      d = await list(`q=${tag}&from=2026-11-11`);
      check(`${label} 6. 'from' alone: starts at 00:00 Accra on that day`, JSON.stringify(ids(d)) === JSON.stringify([O4]), ids(d));
      d = await list(`q=${tag}&to=2026-11-09`);
      check(`${label} 7. 'to' alone: includes the whole of that day (its last second)`, JSON.stringify(ids(d)) === JSON.stringify([O2]), ids(d));
      d = await list(`q=${tag}&from=2026-02-30&to=2026-1-1`);
      check(`${label} 8. an impossible or malformed date is ignored (as before), not misread`, d.total === 5, d.total);
      check(`${label} 9. an unknown status is still refused (400)`, (await call(`/api/admin/orders?status=Lost`, tA)).status === 400);
      const base = `q=${tag}&from=2026-11-09&to=2026-11-10`;
      const all = await list(base);
      const per = await Promise.all(STATUSES.map(s => list(`${base}&status=${s}`)));
      check(`${label} 10. consistency: each tab's count equals the number of orders that tab lists`, STATUSES.every((s, i) => per[i].total === all.status_counts[s]) && all.total === STATUSES.reduce((a, s) => a + all.status_counts[s], 0),
        STATUSES.map((s, i) => `${s}:${all.status_counts[s]}/${per[i].total}`));
      check(`${label} 11. access: 401 without a token`, (await call(`/api/admin/orders?q=${tag}`)).status === 401);
    };

    server = await iso.startGuardedServer({ suite: "admin-orders-filters-tests.js", port: PORT, env: { JWT_SECRET: SECRET, DEV_EMAIL_LOG: "true", TZ: "Pacific/Kiritimati" } });
    await run("[host UTC+14]");
    iso.stopServer(server); server = null;
    await new Promise(r => setTimeout(r, 1500));
    server = await iso.startGuardedServer({ suite: "admin-orders-filters-tests.js", port: PORT, env: { JWT_SECRET: SECRET, DEV_EMAIL_LOG: "true", TZ: "America/Los_Angeles" } });
    await run("[host UTC-8]");

    // The SQL pattern itself is independent of the DATABASE session time zone (Phase 2A method).
    const conn = await pool.getConnection(); const seen = [];
    try {
      for (const tz of ["+00:00", "-08:00", "+13:00"]) {
        await conn.query("SET SESSION time_zone = ?", [tz]);
        const [[r]] = await conn.query("SELECT COUNT(*) AS n FROM orders WHERE id IN (?) AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?)", [orderIds, D, D + DAYS]);
        seen.push(Number(r.n));
      }
    } finally { conn.destroy(); }
    check("12. the boundary query counts the same 3 orders with the database session at +00:00, -08:00 and +13:00", JSON.stringify(seen) === "[3,3,3]", seen);
  } catch (err) {
    console.error(err); check("suite ran without an unexpected error", false, err.message);
  } finally {
    if (server) iso.stopServer(server);
    try {
      if (orderIds.length) { await q("DELETE FROM order_status_history WHERE order_id IN (?)", [orderIds]); await q("DELETE FROM order_items WHERE order_id IN (?)", [orderIds]); await q("DELETE FROM orders WHERE id IN (?)", [orderIds]); }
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
