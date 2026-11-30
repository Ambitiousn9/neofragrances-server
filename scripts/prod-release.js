/* ============================================
   NeoFragrances — PRODUCTION release runner (release kit: P5.1 migrations, review clean-up, P5.5 catalogue)
   Usage (from neofragrances-server):
     node scripts/prod-release.js <step> --kit <kit-folder> [--apply] [--rehearse-local]
   Steps, in this order:
     migrate-002-009   migrations 002–009 (each statement skipped if already present)
     reviews-dedupe    owner decision 2026-11-30: keep each customer's NEWEST review per product
                       (#90002, #30004), remove the older ones (#1, #30002, #30003); recalculate those
                       two products' stored rating exactly as the server does (hidden = 0)
     migrate-010-012   migrations 010–012 (010 refuses if any duplicate remains)
     catalogue         runs <kit>/catalogue-release.sql in one transaction
     verify            read-only summary of the result
   Without --apply every step is a DRY RUN: it connects, runs the pre-checks and prints what it would
   do, and changes nothing. With --apply it writes, logging every statement to <kit>/release-log.txt.
   Reads the connection from .env.production (git-ignored; never printed).
   ============================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const REPO = path.resolve(__dirname, "..");
const [step] = process.argv.slice(2);
const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const KIT = arg("--kit"); const APPLY = process.argv.includes("--apply");
const STEPS = ["migrate-002-009", "reviews-dedupe", "migrate-010-012", "catalogue", "verify"];
if (!STEPS.includes(step) || !KIT) { console.error(`Usage: node scripts/prod-release.js <${STEPS.join("|")}> --kit <folder> [--apply]`); process.exit(1); }
const env = require("dotenv").parse(fs.readFileSync(path.join(REPO, ".env.production")));
if (["localhost", "127.0.0.1", "::1"].includes(String(env.DB_HOST).trim()) && !process.argv.includes("--rehearse-local")) { console.error("DB_HOST is local; pass --rehearse-local for a rehearsal. Nothing was run."); process.exit(1); }
const LOG = path.join(KIT, "release-log.txt");
const log = (s) => { console.log(s); if (APPLY) fs.appendFileSync(LOG, `[${new Date().toISOString()}] ${s}\n`); };

const read = (f) => fs.readFileSync(path.join(REPO, "migrations", f), "utf8").replace(/\r/g, "");
const stmtsOf = (f) => read(f).split("\n").filter((l) => !/^\s*--/.test(l)).join("\n").split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
// [migration, statement index, how to tell it is already applied]
const col = (t, c) => ({ kind: "column", t, c }), idx = (t, i) => ({ kind: "index", t, i }), tab = (t) => ({ kind: "table", t });
const PLAN = {
  "002": [col("coupons", "active")], "003": [tab("app_settings")], "004": [col("reviews", "hidden")],
  "005": [col("users", "disabled_at"), col("users", "disabled_reason"), col("users", "token_version")],
  "006": [tab("order_status_history"), { kind: "backfill" }], "007": [idx("offer_products", "uq_offer_products_offer_product")],
  "008": [col("products", "scent_family")], "009": [tab("payment_issues")], "010": [idx("reviews", "uq_reviews_product_user")],
  "011": [tab("user_avatars")], "012": [col("user_avatars", "show_on_reviews")],
};
const FILES = Object.fromEntries(fs.readdirSync(path.join(REPO, "migrations")).filter((f) => /^\d{3}_.*\.sql$/.test(f)).map((f) => [f.slice(0, 3), f]));

(async () => {
  const c = await mysql.createConnection({ host: env.DB_HOST, port: Number(env.DB_PORT) || 4000, user: env.DB_USER, password: env.DB_PASSWORD || "", database: env.DB_NAME, dateStrings: true, timezone: "Z", ssl: env.DB_SSL === "true" ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined });
  const q = async (sql, a) => (await c.query(sql, a))[0];
  const exists = async (chk) => {
    if (chk.kind === "table") return (await q("SELECT COUNT(*) n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?", [chk.t]))[0].n > 0;
    if (chk.kind === "column") return (await q("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?", [chk.t, chk.c]))[0].n > 0;
    if (chk.kind === "index") return (await q("SELECT COUNT(*) n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?", [chk.t, chk.i]))[0].n > 0;
    if (chk.kind === "constraint") return (await q("SELECT COUNT(*) n FROM information_schema.check_constraints WHERE constraint_schema = DATABASE() AND constraint_name = ?", [chk.i]))[0].n > 0;
    return false;
  };
  const [[v]] = await c.query("SELECT VERSION() v"); log(`${APPLY ? "APPLY" : "DRY RUN"} step ${step} on ${v.v}`);

  // TiDB cannot index or constrain a column added in the SAME ALTER ("column does not exist"), so on TiDB
  // migration 008's single multi-clause ALTER runs as separate ALTERs — same column, same index. Its CHECK is
  // added only when TiDB enforces CHECK constraints (tidb_enable_check_constraint); otherwise it is skipped
  // with a note (the file itself calls it a second guard on MariaDB; the server validates the value).
  const isTiDB = /tidb/i.test(v.v);
  let tidbChecks = false; if (isTiDB) { try { tidbChecks = Number((await q("SELECT @@tidb_enable_check_constraint AS cc"))[0].cc) === 1; } catch (_) {} }
  const statementsFor = (n) => {
    const stmts = stmtsOf(FILES[n]);
    if (!(isTiDB && n === "008")) return { stmts, checks: PLAN[n] };
    const clauses = stmts[0].replace(/^ALTER TABLE products\s+/i, "").split(/,\s*(?=ADD\s)/i);
    const out = [], chk = [];
    for (const cl of clauses) {
      if (/^ADD COLUMN/i.test(cl)) { out.push(`ALTER TABLE products ${cl}`); chk.push(col("products", "scent_family")); }
      else if (/^ADD INDEX/i.test(cl)) { out.push(`ALTER TABLE products ${cl}`); chk.push(idx("products", "idx_products_scent_family")); }
      else if (/^ADD CONSTRAINT/i.test(cl)) { if (tidbChecks) { out.push(`ALTER TABLE products ${cl}`); chk.push({ kind: "constraint", t: "products", i: "chk_products_scent_family" }); } else log("  008 note: TiDB CHECK constraints are disabled — the scent-family CHECK is not added (the server validates the value)"); }
      else throw new Error("migration 008: unexpected clause — stopping");
    }
    return { stmts: out, checks: chk };
  };
  const runMigrations = async (nums) => {
    for (const n of nums) {
      const { stmts, checks } = statementsFor(n);
      if (stmts.length !== checks.length) throw new Error(`migration ${n}: ${stmts.length} statements but ${checks.length} checks — file changed, stopping`);
      let createdTable = false;
      for (let i = 0; i < stmts.length; i++) {
        const chk = checks[i];
        if (chk.kind === "backfill") {
          if (!createdTable && (await q("SELECT COUNT(*) n FROM order_status_history"))[0].n > 0) { log(`  ${n}.${i + 1} skip (history already backfilled)`); continue; }
        } else if (await exists(chk)) { log(`  ${n}.${i + 1} skip (already present: ${chk.t}${chk.c ? "." + chk.c : chk.i ? " " + chk.i : ""})`); continue; }
        if (n === "001" || n === "007" || n === "010") {
          const pre = { "007": "SELECT COUNT(*) n FROM (SELECT offer_id, product_id FROM offer_products GROUP BY offer_id, product_id HAVING COUNT(*) > 1) d", "010": "SELECT COUNT(*) n FROM (SELECT product_id, user_id FROM reviews GROUP BY product_id, user_id HAVING COUNT(*) > 1) d" }[n];
          if (pre) { const d = (await q(pre))[0].n; if (d > 0) throw new Error(`migration ${n} pre-check failed: ${d} duplicate group(s) — nothing applied for ${n}`); log(`  ${n} pre-check: 0 duplicates`); }
        }
        if (!APPLY) { log(`  ${n}.${i + 1} WOULD RUN: ${stmts[i].replace(/\s+/g, " ").slice(0, 110)}`); if (chk.kind === "table") createdTable = true; continue; }
        const r = await q(stmts[i]); log(`  ${n}.${i + 1} done${r && r.affectedRows !== undefined ? ` (${r.affectedRows} rows)` : ""}: ${stmts[i].replace(/\s+/g, " ").slice(0, 90)}`);
        if (chk.kind === "table") createdTable = true;
        if (chk.kind !== "backfill" && !(await exists(chk))) throw new Error(`migration ${n}.${i + 1} ran but its change is not visible — stopping`);
      }
    }
  };

  if (step === "migrate-002-009") await runMigrations(["002", "003", "004", "005", "006", "007", "008", "009"]);
  if (step === "migrate-010-012") await runMigrations(["010", "011", "012"]);

  if (step === "reviews-dedupe") {
    const REMOVE = [1, 30002, 30003], KEEP = [90002, 30004];
    if (!(await exists(col("reviews", "hidden")))) throw new Error("run migrate-002-009 first (needs reviews.hidden)");
    const all = await q(`SELECT * FROM reviews WHERE id IN (${[...REMOVE, ...KEEP].join(",")})`);
    const byId = new Map(all.map((r) => [r.id, r]));
    const present = REMOVE.filter((id) => byId.has(id));
    if (!present.length) log("  nothing to remove (already done)");
    for (const id of present) {
      const r = byId.get(id); const keeper = KEEP.map((k) => byId.get(k)).find((k) => k && k.product_id === r.product_id && k.user_id === r.user_id);
      if (!keeper || !(keeper.created_at > r.created_at)) throw new Error(`review #${id}: no newer review by the same customer on the same product — stopping (nothing removed)`);
    }
    const products = [...new Set(all.map((r) => r.product_id))];
    if (present.length) {
      if (!APPLY) log(`  WOULD REMOVE reviews ${present.join(", ")} (older duplicates) and recalculate products ${products.join(", ")}`);
      else {
        const rows = present.map((id) => byId.get(id));
        fs.writeFileSync(path.join(KIT, "removed-reviews.json"), JSON.stringify(rows, null, 1));
        const cols = Object.keys(rows[0]).filter((k) => k !== "hidden");
        fs.writeFileSync(path.join(KIT, "reviews-dedupe-undo.sql"), "-- Re-insert the reviews removed by reviews-dedupe (run only if migration 010 has NOT been applied, or drop uq_reviews_product_user first), then recalculate the two products' ratings.\n" + rows.map((r) => `INSERT INTO reviews (${cols.join(", ")}) VALUES (${cols.map((k) => c.escape(r[k])).join(", ")});`).join("\n") + "\n");
        await c.beginTransaction();
        const del = await q(`DELETE FROM reviews WHERE id IN (${present.join(",")})`);
        for (const pid of products) {
          const [[a]] = await c.query("SELECT AVG(rating) AS avgRating, COUNT(*) AS cnt FROM reviews WHERE product_id = ? AND hidden = 0", [pid]);
          const avg = a.avgRating === null ? 0 : Math.round(Number(a.avgRating) * 10) / 10;
          await q("UPDATE products SET avg_rating = ?, review_count = ? WHERE id = ?", [avg, Number(a.cnt), pid]);
          log(`  product #${pid}: rating ${avg} from ${a.cnt} review(s)`);
        }
        await c.commit(); log(`  removed ${del.affectedRows} review(s); saved them to removed-reviews.json and reviews-dedupe-undo.sql`);
      }
    }
  }

  if (step === "catalogue") {
    if (!(await exists(col("products", "scent_family")))) throw new Error("run migrate-002-009 first (needs products.scent_family)");
    const lines = fs.readFileSync(path.join(KIT, "catalogue-release.sql"), "utf8").split("\n").filter((l) => /^(UPDATE|INSERT|DELETE) /.test(l));
    let would = 0, changed = 0;
    if (APPLY) await c.beginTransaction();
    try {
      for (const s of lines) {
        if (!APPLY) { if (/^INSERT/.test(s)) { const id = Number(s.match(/WHERE id = (\d+)\);$/)[1]); if (!(await q("SELECT 1 FROM products WHERE id = ?", [id])).length) would++; } else { const m = s.match(/^UPDATE products SET (.+?) WHERE (.+);$/); if ((await q(`SELECT COUNT(*) n FROM products WHERE ${m[2]}`))[0].n) would++; } continue; }
        const r = await q(s.replace(/;$/, "")); changed += r.affectedRows;
      }
      if (APPLY) { await c.commit(); log(`  catalogue release committed: ${lines.length} statements, ${changed} rows changed`); }
      else log(`  ${lines.length} statements; ${would} would change a row now (the rest already match or no longer apply)`);
    } catch (e) { if (APPLY) await c.rollback(); throw new Error("catalogue release rolled back: " + (e.code || e.message)); }
  }

  if (step === "verify") {
    for (const n of Object.keys(PLAN)) { const ok = (await Promise.all(PLAN[n].filter((x) => x.kind !== "backfill").map(exists))).every(Boolean); log(`  migration ${n}: ${ok ? "present" : "MISSING"}`); }
    const [[p]] = await c.query("SELECT COUNT(*) total, SUM(deleted_at IS NULL) live, SUM(deleted_at IS NULL AND image = 'images/perfumes/placeholder.jpg') live_placeholder, SUM(deleted_at IS NULL AND price = 0) live_unpriced FROM products");
    log(`  products: ${p.total} total, ${p.live} live, ${p.live_placeholder} live on the bottle drawing, ${p.live_unpriced} live at GH₵0.00`);
    const [[d]] = await c.query("SELECT COUNT(*) n FROM (SELECT product_id, user_id FROM reviews GROUP BY product_id, user_id HAVING COUNT(*) > 1) x"); log(`  duplicate review groups: ${d.n}`);
    const counts = {}; for (const t of ["users", "orders", "order_items", "addresses", "reviews", "coupons", "wishlist"]) counts[t] = (await q(`SELECT COUNT(*) n FROM \`${t}\``))[0].n; log(`  customer data counts: ${JSON.stringify(counts)}`);
  }
  await c.end();
  log(`${step}: ${APPLY ? "finished" : "dry run finished — nothing was changed"}`);
})().catch((e) => { log(`STOPPED: ${e.message}`); process.exit(1); });
