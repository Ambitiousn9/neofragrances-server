// Customer profile-picture API (P3.15 / R9, Stage A2): GET/PUT/DELETE /api/me/avatar against the real
// server.js (:5094) and an isolated nf_test_* database on 127.0.0.1:3308, plus a no-database child (:5095)
// for storage failure. Runs ONLY under the isolated-database guard (tests/README.md, "Isolated test
// database"). Needs migration 011 (user_avatars) applied to that database.
//
// Asserts: signed-out requests refused; a customer with no picture gets { avatar: null }; upload stores one
// re-encoded 512 x 512 WebP with no metadata and returns it as a data: URL; replacement keeps exactly one row
// and the old image is gone; removal deletes the row and is idempotent; another customer's token can neither
// read, replace nor remove someone else's picture; invalid uploads (empty, text, SVG, truncated, oversized,
// bomb) are refused and leave the existing picture untouched; the upload rate limit holds; a storage failure
// is a 500 STORAGE_FAILED. Fixture customers are deleted in `finally` (their pictures cascade).
"use strict";
const path = require("path"), crypto = require("crypto");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const iso = require("./support/isolated-suite");
iso.requireIsolation("avatar-api-tests.js"); // before dotenv and db.js
require(path.join(process.cwd(), "node_modules/dotenv")).config({ quiet: true });
const jwt = require(path.join(process.cwd(), "node_modules/jsonwebtoken"));
const sharp = require(path.join(process.cwd(), "node_modules/sharp"));
const pool = require(path.join(process.cwd(), "db"));
if (!["localhost", "127.0.0.1"].includes(process.env.DB_HOST)) { console.error("not local"); process.exit(1); }

const SECRET = crypto.randomBytes(32).toString("hex");
const API = "http://127.0.0.1:5094", DEAD = "http://127.0.0.1:5095";
const q = async (s, p) => (await pool.query(s, p))[0];
const results = [];
const check = (n, c, x = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(x).slice(0, 220) + "]" : ""}`); };
async function call(base, method, token, body, type) {
  const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { "Content-Type": type || "application/octet-stream" } : {}) };
  const r = await fetch(base + "/api/me/avatar", { method, headers, body });
  let data = null; try { data = await r.json(); } catch (e) {}
  return { status: r.status, data, cache: r.headers.get("cache-control") };
}
const decodeDataUrl = u => { const m = /^data:(image\/webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(u || "")); return m ? Buffer.from(m[2], "base64") : null; };
const rowsFor = async id => q("SELECT user_id, mime, width, height, byte_size, LENGTH(image) AS len, image FROM user_avatars WHERE user_id = ?", [id]);

(async () => {
  await iso.verifyParentIdentity(pool, "avatar-api-tests.js");
  const stamp = Date.now(); const users = []; let server, dead;
  try {
    const exists = await q("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_avatars'");
    if (!exists[0].n) throw new Error("migration 011 (user_avatars) is not applied to the test database");
    const mk = async name => { const id = (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider) VALUES (?, ?, '0200000000', NULL, 'customer', NOW(), 'local')", [name, `nf-avatar-${name.toLowerCase().replace(/\W/g, "")}-${stamp}@gmail.com`])).insertId; users.push(id); return id; };
    const A = await mk("Ama Picture"), B = await mk("Kofi Other"), C = await mk("Esi Limit");
    const tok = id => jwt.sign({ id, role: "customer" }, SECRET);
    const tA = tok(A), tB = tok(B), tC = tok(C);

    const jpegA = await sharp({ create: { width: 900, height: 700, channels: 3, background: "#c8806a" } }).jpeg().withExif({ IFD0: { Artist: "Private" }, GPS: { GPSLatitudeRef: "N" } }).toBuffer();
    const pngA2 = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#224466" } }).png().toBuffer();
    const jpegB = await sharp({ create: { width: 600, height: 600, channels: 3, background: "#88aa33" } }).jpeg().toBuffer();

    server = await iso.startGuardedServer({ suite: "avatar-api-tests.js", port: 5094, env: { JWT_SECRET: SECRET } });

    // ---------- signed out ----------
    const s1 = await call(API, "GET"), s2 = await call(API, "PUT", null, jpegA, "image/jpeg"), s3 = await call(API, "DELETE");
    check("1. signed-out GET, PUT and DELETE are refused (401)", s1.status === 401 && s2.status === 401 && s3.status === 401, [s1.status, s2.status, s3.status]);
    const badTok = jwt.sign({ id: A, role: "customer" }, "not-the-secret");
    check("2. a token signed with another secret is refused (401)", (await call(API, "PUT", badTok, jpegA, "image/jpeg")).status === 401);

    // ---------- none yet ----------
    const g0 = await call(API, "GET", tA);
    check("3. a customer with no picture gets { avatar: null } (the initials fallback)", g0.status === 200 && g0.data && g0.data.avatar === null);
    check("4. responses are never cached (Cache-Control: no-store)", g0.cache === "no-store", g0.cache);

    // ---------- upload ----------
    const u1 = await call(API, "PUT", tA, jpegA, "image/jpeg");
    const img1 = decodeDataUrl(u1.data && u1.data.avatar && u1.data.avatar.dataUrl);
    check("5. upload: 200 with the picture as a data:image/webp URL", u1.status === 200 && !!img1, JSON.stringify(u1.data).slice(0, 120));
    const r1 = await rowsFor(A);
    const m1 = img1 ? await sharp(img1).metadata() : {};
    check("6. stored: exactly one row, a 512 x 512 WebP, byte_size = stored length = returned image", r1.length === 1 && r1[0].mime === "image/webp" && r1[0].width === 512 && r1[0].height === 512 && r1[0].byte_size === r1[0].len && img1 && Buffer.from(r1[0].image).equals(img1));
    check("7. the stored image carries no EXIF, GPS, ICC or XMP (the upload had EXIF + GPS)", img1 && !m1.exif && !m1.icc && !m1.xmp, JSON.stringify({ exif: !!m1.exif }));
    const g1 = await call(API, "GET", tA);
    check("8. GET returns the same picture to its owner", g1.status === 200 && decodeDataUrl(g1.data.avatar.dataUrl)?.equals(img1));
    const ct = await call(API, "PUT", tA, pngA2, "text/plain");
    check("9. the format comes from the bytes: a PNG sent as text/plain is accepted and re-encoded", ct.status === 200 && !!decodeDataUrl(ct.data.avatar.dataUrl));

    // ---------- ownership ----------
    const gB = await call(API, "GET", tB);
    check("10. another customer cannot read the picture (their own GET is null)", gB.status === 200 && gB.data.avatar === null);
    const dB = await call(API, "DELETE", tB);
    check("11. another customer's DELETE removes nothing of A's", dB.status === 200 && (await rowsFor(A)).length === 1);
    const pB = await call(API, "PUT", tB, jpegB, "image/jpeg");
    const afterB = await rowsFor(A);
    check("12. another customer's PUT stores THEIR picture and leaves A's untouched", pB.status === 200 && (await rowsFor(B)).length === 1 && afterB.length === 1 && !Buffer.from(afterB[0].image).equals(Buffer.from((await rowsFor(B))[0].image)));
    const tamper = jwt.sign({ id: A, role: "customer", userId: B, target: B }, SECRET);
    const beforeTamper = Buffer.from((await rowsFor(B))[0].image);
    await call(API, "DELETE", tamper);
    check("13. extra claims or ids in a token are ignored: only the token's own id (A) is used — B's picture is untouched, A's is removed",
      Buffer.from((await rowsFor(B))[0].image).equals(beforeTamper) && (await rowsFor(A)).length === 0);
    await call(API, "PUT", tA, pngA2, "image/png"); // A gets a picture again for the replacement checks

    // ---------- replacement ----------
    const before = Buffer.from((await rowsFor(A))[0].image);
    const rp = await call(API, "PUT", tA, jpegA, "image/jpeg");
    const afterRp = await rowsFor(A);
    check("14. replacement: still exactly one row for the customer, and the old image is no longer served", rp.status === 200 && afterRp.length === 1 && !Buffer.from(afterRp[0].image).equals(before) && !decodeDataUrl((await call(API, "GET", tA)).data.avatar.dataUrl).equals(before));

    // ---------- invalid uploads leave the picture untouched ----------
    const keep = Buffer.from((await rowsFor(A))[0].image);
    const bomb = await sharp({ create: { width: 6000, height: 6000, channels: 3, background: "#fff" } }).png({ compressionLevel: 9 }).toBuffer();
    const bad = [
      ["empty", Buffer.alloc(0), [400]],
      ["text renamed as JPEG", Buffer.from("not an image, just text pretending"), [415]],
      ["SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), [415]],
      ["truncated JPEG", jpegA.subarray(0, 300), [422]],
      ["decompression bomb", bomb, [422]],
      ["over 5 MB", Buffer.alloc(5 * 1024 * 1024 + 10, 0xff), [413]],
    ];
    for (const [name, buf, want] of bad) {
      const r = await call(API, "PUT", tA, buf, "image/jpeg");
      check(`15. ${name} → ${want.join("/")} with a JSON error, and the existing picture is unchanged`, want.includes(r.status) && r.data && typeof r.data.error === "string" && Buffer.from((await rowsFor(A))[0].image).equals(keep), `${r.status} ${JSON.stringify(r.data)}`);
    }

    // ---------- removal ----------
    const d1 = await call(API, "DELETE", tA);
    check("16. removal: 200 { avatar: null }, the row is gone, GET returns null (initials come back)", d1.status === 200 && d1.data.avatar === null && (await rowsFor(A)).length === 0 && (await call(API, "GET", tA)).data.avatar === null);
    const d2 = await call(API, "DELETE", tA);
    check("17. removing again is harmless (idempotent 200)", d2.status === 200 && d2.data.avatar === null);
    check("18. B's picture survived A's removal", (await rowsFor(B)).length === 1);

    // ---------- rate limit ----------
    const tiny = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#777" } }).jpeg().toBuffer();
    let first429 = 0;
    for (let i = 1; i <= 21; i++) { const r = await call(API, "PUT", tC, tiny, "image/jpeg"); if (r.status === 429 && !first429) first429 = i; }
    check("19. the upload rate limit allows 20 per hour and refuses the 21st with 429", first429 === 21, first429);

    // ---------- storage failure ----------
    dead = await iso.startNoDbServer({ suite: "avatar-api-tests.js", port: 5095, env: { JWT_SECRET: SECRET } });
    const sf = await call(DEAD, "PUT", tA, tiny, "image/jpeg");
    check("20. storage failure (database unreachable): 500 STORAGE_FAILED with a plain message, no stack trace", sf.status === 500 && sf.data && sf.data.code === "STORAGE_FAILED" && !/at |Error:/.test(sf.data.error), `${sf.status} ${JSON.stringify(sf.data)}`);
    const sg = await call(DEAD, "GET", tA);
    check("21. a failed picture load is a 500 with a plain message (the page then shows the initials)", sg.status === 500 && sg.data && typeof sg.data.error === "string");
  } catch (e) {
    console.error(e); results.push(false);
  } finally {
    iso.stopServer(server); iso.stopServer(dead);
    if (users.length) {
      await q(`DELETE FROM users WHERE id IN (${users.map(() => "?").join(",")})`, users);
      const left = await q(`SELECT COUNT(*) AS n FROM user_avatars WHERE user_id IN (${users.map(() => "?").join(",")})`, users);
      check("22. cleanup: fixture customers deleted and their pictures cascaded away (0 rows left)", left[0].n === 0, left[0].n);
    }
    await pool.end();
    const ok = results.filter(Boolean).length;
    console.log(`\n${ok}/${results.length} passed`);
    process.exit(ok === results.length ? 0 : 1);
  }
})();
