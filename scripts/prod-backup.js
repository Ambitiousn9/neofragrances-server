/* ============================================
   NeoFragrances — PRODUCTION logical backup (release kit step P5.3)
   Usage (from neofragrances-server):  node scripts/prod-backup.js <output-folder> [--rehearse-local]

   Reads the connection from .env.production (git-ignored; never printed). Read-only: one consistent
   snapshot (TiDB stale-read snapshot, or a READ ONLY consistent-snapshot transaction on MySQL/MariaDB),
   so every table is captured at the same moment and nothing can be written.
   Writes <output-folder>/production-full.sql (structure + all rows, restorable with the mysql client),
   manifest.json (table row counts) and SHA256SUMS. The output folder must be OUTSIDE this repository —
   the backup holds customer data and the repository is public.
   ============================================ */
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mysql = require("mysql2/promise");

const REPO = path.resolve(__dirname, "..");
const out = process.argv[2];
if (!out || out.startsWith("--")) { console.error("Usage: node scripts/prod-backup.js <output-folder> [--rehearse-local]"); process.exit(1); }
const OUT = path.resolve(out);
if ((OUT + path.sep).toLowerCase().startsWith((REPO + path.sep).toLowerCase())) { console.error("Refusing: the backup folder must be outside the repository (it holds customer data)."); process.exit(1); }
const ENV_FILE = path.join(REPO, ".env.production");
if (!fs.existsSync(ENV_FILE)) { console.error("Missing .env.production. Nothing was run."); process.exit(1); }
const env = require("dotenv").parse(fs.readFileSync(ENV_FILE));
const local = ["localhost", "127.0.0.1", "::1"].includes(String(env.DB_HOST).trim());
if (local && !process.argv.includes("--rehearse-local")) { console.error("DB_HOST is local; this is the production backup tool. Nothing was run."); process.exit(1); }
if (fs.existsSync(path.join(OUT, "production-full.sql"))) { console.error("Refusing: a backup already exists in that folder."); process.exit(1); }

(async () => {
  const c = await mysql.createConnection({
    host: env.DB_HOST, port: Number(env.DB_PORT) || 4000, user: env.DB_USER, password: env.DB_PASSWORD || "",
    database: env.DB_NAME, dateStrings: true, timezone: "Z", supportBigNumbers: true, bigNumberStrings: true,
    ssl: env.DB_SSL === "true" ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
  });
  let mode;
  try { await c.query("START TRANSACTION READ ONLY AS OF TIMESTAMP NOW() - INTERVAL 5 SECOND"); mode = "TiDB stale-read snapshot"; }
  catch (e) { await c.query("SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ"); await c.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY"); mode = "consistent snapshot, READ ONLY"; }
  const q = async (sql, a) => (await c.query(sql, a))[0];
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, "production-full.sql");
  const fd = fs.openSync(file, "w");
  const w = (s) => fs.writeSync(fd, s);
  const [meta] = await q("SELECT VERSION() AS v, DATABASE() AS db, UTC_TIMESTAMP() AS t");
  w(`-- NeoFragrances production logical backup\n-- Taken ${meta.t} UTC (${mode}) from server ${meta.v}\n-- Restore into an EMPTY database: mysql ... <database> < production-full.sql\nSET NAMES utf8mb4;\nSET time_zone = '+00:00';\nSET FOREIGN_KEY_CHECKS = 0;\n\n`);
  const tables = (await q("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name")).map((r) => r.t);
  const manifest = { taken_utc: meta.t, server: meta.v, mode, tables: {} };
  for (const t of tables) {
    const [ct] = await q(`SHOW CREATE TABLE \`${t}\``);
    w(`-- ---------------------------------------------------------------- ${t}\n${ct["Create Table"]};\n\n`);
    const rows = await q(`SELECT * FROM \`${t}\``);
    manifest.tables[t] = rows.length;
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100); const cols = Object.keys(chunk[0]);
      const vals = chunk.map((r) => "(" + cols.map((k) => Buffer.isBuffer(r[k]) ? "X'" + r[k].toString("hex") + "'" : c.escape(r[k])).join(",") + ")").join(",\n");
      w(`INSERT INTO \`${t}\` (${cols.map((k) => "`" + k + "`").join(",")}) VALUES\n${vals};\n`);
    }
    w("\n");
  }
  w("SET FOREIGN_KEY_CHECKS = 1;\n-- end of backup\n");
  fs.closeSync(fd);
  await c.query("ROLLBACK"); await c.end();
  const sha = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  fs.writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1));
  fs.writeFileSync(path.join(OUT, "SHA256SUMS"), `${sha}  production-full.sql\n`);
  console.log(`Backup written (${mode}): ${tables.length} tables, ${Object.values(manifest.tables).reduce((a, b) => a + b, 0)} rows, ${fs.statSync(file).size} bytes\nsha256 ${sha}`);
  console.log("Row counts:", JSON.stringify(manifest.tables));
})().catch((e) => { console.error("Backup failed:", e.code || e.message); process.exit(1); });
