/* ============================================
   NeoFragrances — PRODUCTION read-only check (release kit step P5.2)
   Usage (from neofragrances-server):  node scripts/prod-readonly-check.js [--export <folder>]

   Reads the production connection from .env.production (git-ignored; never printed).
   Strictly read-only: the session is READ ONLY and everything runs inside a READ ONLY transaction,
   so the database refuses any write. Prints only counts, names and yes/no answers — never secrets,
   never customer names, emails, addresses or order details.

   Reports:
     - server version (TiDB / MySQL) and the database name;
     - every table with its row count;
     - which of migrations 001–012 are already present (by the column / index / table each adds);
     - the duplicate counts that migrations 001, 007 and 010 must not find before they run;
     - a catalogue summary.
   With --export <folder>: also writes products, offers and offer_products (catalogue data only — no
   customer data) to JSON files in that folder, for the catalogue-release comparison.
   ============================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const ENV_FILE = path.join(__dirname, "..", ".env.production");
if (!fs.existsSync(ENV_FILE)) { console.error("Missing .env.production (see the release kit README). Nothing was run."); process.exit(1); }
const env = require("dotenv").parse(fs.readFileSync(ENV_FILE));
for (const k of ["DB_HOST", "DB_USER", "DB_NAME"]) if (!env[k]) { console.error(`.env.production has no ${k}. Nothing was run.`); process.exit(1); }
const REHEARSE_LOCAL = process.argv.includes("--rehearse-local");   // rehearsal only: allows a local database
if (["localhost", "127.0.0.1", "::1"].includes(String(env.DB_HOST).trim())) {
  if (!REHEARSE_LOCAL) { console.error("DB_HOST in .env.production is a local address — this script is for the production database. Nothing was run."); process.exit(1); }
  console.log("*** REHEARSAL: running against a LOCAL database (--rehearse-local) ***\n");
}

const exportIdx = process.argv.indexOf("--export");
const exportDir = exportIdx > -1 ? process.argv[exportIdx + 1] : null;

const MIGRATIONS = [
  ["001", "orders.payment_reference unique key", "index", "orders", "uq_orders_payment_reference"],
  ["002", "coupons.active", "column", "coupons", "active"],
  ["003", "app_settings table", "table", "app_settings"],
  ["004", "reviews.hidden", "column", "reviews", "hidden"],
  ["005", "users.disabled_at (account controls)", "column", "users", "disabled_at"],
  ["006", "order_status_history table", "table", "order_status_history"],
  ["007", "offer_products (offer_id, product_id) unique key", "index", "offer_products", "uq_offer_products_offer_product"],
  ["008", "products.scent_family", "column", "products", "scent_family"],
  ["009", "payment_issues table", "table", "payment_issues"],
  ["010", "reviews (product_id, user_id) unique key", "index", "reviews", "uq_reviews_product_user"],
  ["011", "user_avatars table", "table", "user_avatars"],
  ["012", "user_avatars.show_on_reviews", "column", "user_avatars", "show_on_reviews"],
];

(async () => {
  const c = await mysql.createConnection({
    host: env.DB_HOST, port: Number(env.DB_PORT) || 4000, user: env.DB_USER, password: env.DB_PASSWORD || "",
    database: env.DB_NAME, dateStrings: true, timezone: "Z",
    ssl: env.DB_SSL === "true" ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
  });
  try {
    // Enforce read-only at the database. MySQL/MariaDB: a READ ONLY session + transaction. TiDB does not
    // support those (ER_NOT_SUPPORTED_YET), so it uses a stale-read snapshot transaction
    // (START TRANSACTION READ ONLY AS OF TIMESTAMP ...), which TiDB guarantees can never write.
    // If neither can be enabled, stop before any query runs.
    let mode = null;
    try { await c.query("SET SESSION TRANSACTION READ ONLY"); await c.query("START TRANSACTION READ ONLY"); mode = "READ ONLY session + transaction"; }
    catch (e) {
      try { await c.query("ROLLBACK"); } catch (_) {}
      try { await c.query("START TRANSACTION READ ONLY AS OF TIMESTAMP NOW() - INTERVAL 5 SECOND"); mode = "TiDB stale-read snapshot (read-only, 5 s old)"; }
      catch (e2) { throw new Error("could not enable a read-only transaction (" + (e.code || e.message) + " / " + (e2.code || e2.message) + ") — nothing was read"); }
    }
    console.log(`Read-only mode: ${mode}`);
    const q = async (sql, args) => (await c.query(sql, args))[0];

    const [v] = await q("SELECT VERSION() AS v, DATABASE() AS db");
    let tidb = null; try { tidb = (await q("SELECT tidb_version() AS t"))[0].t.split("\n").slice(0, 2).join(" | "); } catch (e) { tidb = "(not TiDB)"; }
    console.log(`Server: ${v.v}\nTiDB: ${tidb}\nDatabase: ${v.db}  (TLS: ${env.DB_SSL === "true" ? "on, certificate verified" : "OFF"})\n`);

    const tables = (await q("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name")).map((r) => r.t);
    console.log("Tables (rows):");
    for (const t of tables) { const [n] = await q(`SELECT COUNT(*) AS n FROM \`${t}\``); console.log(`  ${t.padEnd(24)} ${n.n}`); }

    console.log("\nMigrations present?");
    const tset = new Set(tables);
    for (const [num, label, kind, table, name] of MIGRATIONS) {
      let ok = false;
      if (kind === "table") ok = tset.has(table);
      else if (kind === "column") ok = tset.has(table) && (await q("SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?", [table, name]))[0].n > 0;
      else ok = tset.has(table) && (await q("SELECT COUNT(*) AS n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?", [table, name]))[0].n > 0;
      console.log(`  ${num} ${ok ? "YES" : "no "}  ${label}`);
    }

    console.log("\nPre-checks (must all be 0 before the matching migration runs):");
    const dup = async (label, sql) => { try { console.log(`  ${label}: ${(await q(sql))[0].n}`); } catch (e) { console.log(`  ${label}: (could not check: ${e.code || e.message})`); } };
    if (tset.has("orders")) await dup("001 duplicate non-empty payment references", "SELECT COUNT(*) AS n FROM (SELECT payment_reference FROM orders WHERE payment_reference IS NOT NULL AND payment_reference <> '' GROUP BY payment_reference HAVING COUNT(*) > 1) d");
    if (tset.has("offer_products")) await dup("007 duplicate (offer, product) pairs", "SELECT COUNT(*) AS n FROM (SELECT offer_id, product_id FROM offer_products GROUP BY offer_id, product_id HAVING COUNT(*) > 1) d");
    if (tset.has("reviews")) await dup("010 customers with more than one review of the same product", "SELECT COUNT(*) AS n FROM (SELECT product_id, user_id FROM reviews GROUP BY product_id, user_id HAVING COUNT(*) > 1) d");

    if (tset.has("products")) {
      const hasDel = (await q("SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'products' AND column_name = 'deleted_at'"))[0].n > 0;
      const [p] = await q(`SELECT COUNT(*) AS total, ${hasDel ? "SUM(deleted_at IS NULL)" : "COUNT(*)"} AS live, MIN(id) AS minId, MAX(id) AS maxId FROM products`);
      console.log(`\nCatalogue: ${p.total} products (${p.live} live), ids ${p.minId}–${p.maxId}`);
    }

    if (exportDir) {
      fs.mkdirSync(exportDir, { recursive: true });
      for (const t of ["products", "offers", "offer_products"]) {
        if (!tset.has(t)) continue;
        const rows = await q(`SELECT * FROM \`${t}\` ORDER BY id`);
        fs.writeFileSync(path.join(exportDir, `${t}.json`), JSON.stringify(rows, null, 1));
        console.log(`Exported ${t}: ${rows.length} rows`);
      }
      fs.writeFileSync(path.join(exportDir, "exported-at.txt"), new Date().toISOString() + "\n");
    }
    await c.query("ROLLBACK");
  } finally { await c.end(); }
  console.log("\nRead-only check finished. Nothing was changed.");
})().catch((e) => { console.error("Check failed:", e.code || e.message); process.exit(1); });
