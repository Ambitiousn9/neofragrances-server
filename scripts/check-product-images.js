/* ============================================
   NeoFragrances — check product image paths (READ-ONLY)
   Usage (from neofragrances-server):  node scripts/check-product-images.js [path-to-frontend]

   Checks that every live product's `image` points at a file that exists in the frontend's
   images folder, with the EXACT letter case (Netlify serves files case-sensitively, so a
   path that works on Windows can still break on the live site). Added 2026-11-28 with the
   owner-approved image fixes.

   Allowed, and reported separately (not failures):
   - images/perfumes/placeholder.jpg — the shared, deliberately missing path that shows the
     bottle drawing for products still waiting for their photograph;
   - the product ids in WAITING_FOR_PHOTOS below (known missing files, owner to supply).

   Read-only: the session is set to READ ONLY before the one SELECT. Local databases only.
   It reads the connection from .env like the API (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD,
   DB_NAME). Exit code 0 = no unexpected problems, 1 = problems found (listed).
   ============================================ */

require("dotenv").config({ quiet: true });
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1"];
const PLACEHOLDER = "images/perfumes/placeholder.jpg";
// Known missing photographs: the file named in the record does not exist yet, or the record has no
// image. Remove an id once its photo is added. (120011, 120016, 120020 removed 2026-11-29: official
// photos added; 270038 afro leather removed 2026-11-29: photo added.)
const WAITING_FOR_PHOTOS = new Map([
]);

if (process.env.NODE_ENV === "production" || process.env.RENDER) { console.error("Refusing to run in a production environment."); process.exit(1); }
if (!LOCAL_HOSTS.includes(String(process.env.DB_HOST || "").trim())) { console.error("Refusing to run: DB_HOST is not a local database."); process.exit(1); }

const FRONT = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "neofragrances-frontend"));

// True only if every path segment exists with exactly this case.
function existsExactCase(rel) {
  let dir = FRONT;
  for (const part of rel.split("/")) {
    let names;
    try { names = fs.readdirSync(dir); } catch (e) { return false; }
    if (!names.includes(part)) return false;
    dir = path.join(dir, part);
  }
  return fs.statSync(dir).isFile();
}

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT) || 3306, user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || "", database: process.env.DB_NAME,
  });
  let rows;
  try {
    await c.query("SET SESSION TRANSACTION READ ONLY");
    [rows] = await c.query("SELECT id, name, brand, image FROM products WHERE deleted_at IS NULL ORDER BY id");
  } finally { await c.end(); }

  const ok = [], placeholder = [], waiting = [], problems = [];
  const byFile = new Map();
  for (const p of rows) {
    const img = (p.image || "").trim().replace(/^\.?\//, "");
    if (WAITING_FOR_PHOTOS.has(p.id) && (!img || !existsExactCase(img))) { waiting.push(p); continue; }
    if (img === PLACEHOLDER) { placeholder.push(p); continue; }
    if (!img) { problems.push({ ...p, reason: "no image path" }); continue; }
    if (/^https?:/i.test(img)) { problems.push({ ...p, reason: "remote image (must be served from the site)" }); continue; }
    if (!existsExactCase(img)) {
      const ci = fs.existsSync(path.join(FRONT, img));
      problems.push({ ...p, reason: ci ? "letter case differs from the file (breaks on the live site)" : "file does not exist" });
      continue;
    }
    ok.push(p);
    byFile.set(img, [...(byFile.get(img) || []), p.id]);
  }
  for (const [img, ids] of byFile) if (ids.length > 1) problems.push({ id: ids.join(", "), name: "(several products)", image: img, reason: "the same photo is used by more than one product" });

  console.log(`Live products: ${rows.length}`);
  console.log(`  with a working photo: ${ok.length}`);
  console.log(`  showing the bottle drawing (${PLACEHOLDER}): ${placeholder.length}`);
  console.log(`  known to be waiting for a photo: ${waiting.length}${waiting.length ? " — " + waiting.map(p => `#${p.id} ${p.name}`).join("; ") : ""}`);
  console.log(`  unexpected problems: ${problems.length}`);
  problems.forEach(p => console.log(`    #${p.id} ${p.name} — ${p.image || "(none)"}: ${p.reason}`));
  process.exit(problems.length ? 1 : 0);
})().catch(e => { console.error("Could not check images:", e.code || e.message); process.exit(1); });
