/* ============================================
   NeoFragrances — generate the PRODUCTION catalogue release (release kit, P5.5)
   Usage (from neofragrances-server):
     node scripts/gen-catalogue-release.js <production-export-folder> <output-folder>

   Reads the production catalogue export (products.json, from prod-readonly-check.js --export) and the
   LOCAL working database (read-only), and writes:
     catalogue-release.sql  — run AFTER migration 008 (needs products.scent_family);
     catalogue-undo.sql     — reverses it;
     catalogue-release-summary.txt.
   Rules (owner decisions 2026-11-29/30):
     * products that exist in production keep production's name, brand, category, price, STOCK, badge,
       notes, description and ratings (production is the source of truth for anything customers or
       orders changed). Only these are brought over from local:
         - image path (the photo fixes),
         - archived state (products archived locally are archived; nothing is un-archived),
         - scent_family (only where production has none);
     * products that exist only locally are INSERTED with their local id and values (new products are
       GH₵0.00 / stock 0; #270038 afro leather keeps GH₵450 / stock 10 by owner decision), archived ones
       stay archived; avg_rating 0 / review_count 0;
     * every statement is guarded by the value it expects, so nothing changes if production has
       moved on since the export (a guarded statement simply matches 0 rows).
   ============================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const [exportDir, outDir] = process.argv.slice(2);
if (!exportDir || !outDir) { console.error("Usage: node scripts/gen-catalogue-release.js <production-export-folder> <output-folder>"); process.exit(1); }
const prod = JSON.parse(fs.readFileSync(path.join(exportDir, "products.json"), "utf8"));
const P = new Map(prod.map((p) => [p.id, p]));
const COLS = ["id", "name", "brand", "category", "scent_family", "price", "stock_qty", "badge", "image", "top_notes", "middle_notes", "base_notes", "avg_rating", "review_count", "created_at", "updated_at", "deleted_at", "description"];

(async () => {
  const c = await mysql.createConnection({ host: "127.0.0.1", port: 3308, user: "root", password: "", database: "neofragrances", dateStrings: true, timezone: "Z" });
  await c.query("SET SESSION TRANSACTION READ ONLY"); await c.query("SET time_zone = '+00:00'");
  const [local] = await c.query("SELECT * FROM products ORDER BY id");
  const E = (v) => c.escape(v);
  const rel = [], undo = [], sum = { image: [], archive: [], scent: [], insert: [], insertArchived: [] };
  for (const l of local) {
    const p = P.get(l.id);
    if (p) {
      if ((p.image || "") !== (l.image || "")) {
        rel.push(`UPDATE products SET image = ${E(l.image)} WHERE id = ${l.id} AND image <=> ${E(p.image)};`);
        undo.push(`UPDATE products SET image = ${E(p.image)} WHERE id = ${l.id} AND image <=> ${E(l.image)};`);
        sum.image.push(`#${l.id} ${l.name}: ${p.image} -> ${l.image}`);
      }
      if (l.deleted_at && !p.deleted_at) {
        rel.push(`UPDATE products SET deleted_at = NOW() WHERE id = ${l.id} AND deleted_at IS NULL;`);
        undo.push(`UPDATE products SET deleted_at = NULL WHERE id = ${l.id} AND deleted_at IS NOT NULL;`);
        sum.archive.push(`#${l.id} ${l.name}`);
      }
      if (l.scent_family) {
        rel.push(`UPDATE products SET scent_family = ${E(l.scent_family)} WHERE id = ${l.id} AND scent_family IS NULL;`);
        undo.push(`UPDATE products SET scent_family = NULL WHERE id = ${l.id} AND scent_family = ${E(l.scent_family)};`);
        sum.scent.push(`#${l.id} ${l.name}: ${l.scent_family}`);
      }
    } else {
      const row = { ...l, avg_rating: 0, review_count: 0 };
      rel.push(`INSERT INTO products (${COLS.join(", ")}) SELECT ${COLS.map((k) => E(row[k])).join(", ")} FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM products WHERE id = ${l.id});`);
      undo.push(`DELETE FROM products WHERE id = ${l.id} AND id NOT IN (SELECT product_id FROM order_items) AND id NOT IN (SELECT product_id FROM reviews) AND id NOT IN (SELECT product_id FROM wishlist) AND id NOT IN (SELECT product_id FROM offer_products);`);
      (l.deleted_at ? sum.insertArchived : sum.insert).push(`#${l.id} ${l.brand} ${l.name} (${l.category}, GH₵${l.price}, stock ${l.stock_qty})`);
    }
  }
  await c.end();
  const head = (t) => `-- NeoFragrances PRODUCTION catalogue ${t} — generated ${new Date().toISOString()} from the production export\n-- (${exportDir.replace(/\\/g, "/").split("/").pop()}) and the local working database. Run AFTER migration 008. One transaction.\nSET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSTART TRANSACTION;\n`;
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "catalogue-release.sql"), head("RELEASE") + rel.join("\n") + "\nCOMMIT;\n");
  fs.writeFileSync(path.join(outDir, "catalogue-undo.sql"), head("UNDO") + undo.reverse().join("\n") + "\nCOMMIT;\n");
  const s = `Catalogue release summary\n\nPhoto path fixes (${sum.image.length}):\n  ${sum.image.join("\n  ")}\n\nArchive (${sum.archive.length}):\n  ${sum.archive.join("\n  ")}\n\nScent families set where production has none (${sum.scent.length})\n\nNew products inserted LIVE (${sum.insert.length}):\n  ${sum.insert.join("\n  ")}\n\nNew products inserted ARCHIVED (${sum.insertArchived.length}):\n  ${sum.insertArchived.join("\n  ")}\n\nProduction prices, stock, names, badges, notes, descriptions and ratings of existing products: UNCHANGED.\n`;
  fs.writeFileSync(path.join(outDir, "catalogue-release-summary.txt"), s);
  console.log(JSON.stringify({ statements: rel.length, imageFixes: sum.image.length, archive: sum.archive.length, scent: sum.scent.length, insertLive: sum.insert.length, insertArchived: sum.insertArchived.length }));
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
