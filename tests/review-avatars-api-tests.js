// Reviewer pictures on published reviews (migration 012, owner decision 2026-11-23: opt-in switch).
// The real server.js (:5097) against the isolated nf_test_* database on 127.0.0.1:3308. Runs ONLY under the
// isolated-database guard (tests/README.md, "Isolated test database"). Needs migrations 011 + 012.
//
// End to end: customer A uploads a picture and publishes a review -> nothing is shown until A turns on
// "Show my picture on my published reviews" -> then BOTH public feeds (homepage highlights and the
// product's reviews) carry A's actual picture as a 96 x 96 WebP -> A replaces the picture -> both show the
// replacement -> A turns it off / removes the picture -> both fall back to null (initials); a new upload
// starts private again. Also: a customer without a picture, one who never opted in, a hidden review, a
// review of an archived product, a corrupt stored image; the switch's sign-in, input and ownership rules;
// no account id, email or token in any public response. Fixture customers and reviews are deleted after.
"use strict";
const path = require("path"), crypto = require("crypto");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const iso = require("./support/isolated-suite");
iso.requireIsolation("review-avatars-api-tests.js"); // before dotenv and db.js
require(path.join(process.cwd(), "node_modules/dotenv")).config({ quiet: true });
const jwt = require(path.join(process.cwd(), "node_modules/jsonwebtoken"));
const sharp = require(path.join(process.cwd(), "node_modules/sharp"));
const pool = require(path.join(process.cwd(), "db"));
if (!["localhost", "127.0.0.1"].includes(process.env.DB_HOST)) { console.error("not local"); process.exit(1); }

const SECRET = crypto.randomBytes(32).toString("hex");
const API = "http://127.0.0.1:5097";
const q = async (s, p) => (await pool.query(s, p))[0];
const results = [];
const check = (n, c, x = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(x).slice(0, 240) + "]" : ""}`); };
async function req(method, p, token, body, type) {
  const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { "Content-Type": type || "application/json" } : {}) };
  const r = await fetch(API + p, { method, headers, body });
  const text = await r.text(); let data = null; try { data = JSON.parse(text); } catch (e) {}
  return { status: r.status, data, text };
}
const upload = (token, buf) => req("PUT", "/api/me/avatar", token, buf, "image/jpeg");
const share = (token, value) => req("PUT", "/api/me/avatar/visibility", token, JSON.stringify({ showOnReviews: value }));
const thumbOf = u => { const m = /^data:image\/webp;base64,([A-Za-z0-9+/]+=*)$/.exec(String(u || "")); return m ? Buffer.from(m[1], "base64") : null; };
const hue = async buf => { const s = await sharp(buf).stats(); return s.channels.slice(0, 3).map(c => Math.round(c.mean)); };
const near = (a, b, tol = 30) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

(async () => {
  await iso.verifyParentIdentity(pool, "review-avatars-api-tests.js");
  const stamp = Date.now(); const users = []; let server;
  try {
    const col = await q("SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_avatars' AND COLUMN_NAME = 'show_on_reviews'");
    if (!col[0].n) throw new Error("migration 012 (user_avatars.show_on_reviews) is not applied to the test database");
    const mk = async name => { const id = (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider) VALUES (?, ?, '0200000000', NULL, 'customer', NOW(), 'local')", [name, `nf-revpic-${users.length}-${stamp}@gmail.com`])).insertId; users.push(id); return id; };
    const A = await mk("Ama Picture"), B = await mk("Kofi Initials"), C = await mk("Esi Private"), D = await mk("Yaw Hidden"), E = await mk("Abena Corrupt");
    const tok = id => jwt.sign({ id, role: "customer" }, SECRET);
    const [P1, P2] = (await q("SELECT id FROM products WHERE deleted_at IS NULL AND id NOT IN (SELECT product_id FROM reviews) ORDER BY id LIMIT 2")).map(r => r.id);
    const PARCH = (await q("SELECT id FROM products WHERE deleted_at IS NOT NULL ORDER BY id LIMIT 1"))[0].id;
    const rev = async (user, product, hidden = 0) => (await q("INSERT INTO reviews (product_id, user_id, rating, comment, is_verified_purchase, hidden) VALUES (?, ?, 5, ?, 0, ?)", [product, user, `fixture ${user}-${stamp}`, hidden])).insertId;
    const rA = await rev(A, P1), rB = await rev(B, P1), rC = await rev(C, P1), rD = await rev(D, P1, 1), rE = await rev(E, P2), rAarch = await rev(A, PARCH);

    const red = await sharp({ create: { width: 700, height: 700, channels: 3, background: "#c0392b" } }).jpeg().toBuffer();
    const blue = await sharp({ create: { width: 700, height: 700, channels: 3, background: "#1f5fa8" } }).jpeg().toBuffer();
    const green = await sharp({ create: { width: 700, height: 700, channels: 3, background: "#2e8b57" } }).jpeg().toBuffer();

    server = await iso.startGuardedServer({ suite: "review-avatars-api-tests.js", port: 5097, env: { JWT_SECRET: SECRET } });
    const feeds = async () => {
      const h = await req("GET", "/api/reviews/highlights"), p = await req("GET", `/api/products/${P1}/reviews`);
      const hl = id => (h.data.reviews || []).find(r => r.id === id), pd = id => (p.data || []).find(r => r.id === id);
      return { h, p, hl, pd };
    };

    // ---------- 1. upload + review, before opting in ----------
    check("1. customer A uploads a picture (200)", (await upload(tok(A), red)).status === 200);
    const f1 = await feeds();
    check("2. A's published review is in both feeds, but with avatar: null until A opts in (the default is private)",
      f1.hl(rA) && f1.hl(rA).avatar === null && f1.pd(rA) && f1.pd(rA).avatar === null, JSON.stringify(f1.hl(rA)).slice(0, 160));
    check("3. GET /api/me/avatar tells A the switch is off", (await req("GET", "/api/me/avatar", tok(A))).data.avatar.showOnReviews === false);

    // ---------- 2. opting in ----------
    const on = await share(tok(A), true);
    check("4. A turns the switch on (200, showOnReviews: true, stored as 1)", on.status === 200 && on.data.avatar.showOnReviews === true && (await q("SELECT show_on_reviews FROM user_avatars WHERE user_id = ?", [A]))[0].show_on_reviews === 1);
    const f2 = await feeds();
    const hThumb = thumbOf(f2.hl(rA) && f2.hl(rA).avatar), pThumb = thumbOf(f2.pd(rA) && f2.pd(rA).avatar);
    const hm = hThumb ? await sharp(hThumb).metadata() : {};
    check("5. the homepage feed now carries A's picture: a 96 x 96 WebP data: URL", !!hThumb && hm.format === "webp" && hm.width === 96 && hm.height === 96, JSON.stringify({ w: hm.width, f: hm.format }));
    check("6. the product's review feed carries the very same picture", !!pThumb && pThumb.equals(hThumb));
    check("7. it really is A's uploaded picture (the red one), not a stock or generated image", hThumb && near(await hue(hThumb), [192, 57, 43]), hThumb && JSON.stringify(await hue(hThumb)));
    check("8. customers without a picture (B, and C before uploading): avatar null in both feeds (initials)",
      f2.hl(rB).avatar === null && f2.pd(rB).avatar === null && f2.hl(rC).avatar === null && f2.pd(rC).avatar === null);
    // C has a picture but never opted in
    await upload(tok(C), green);
    const f2b = await feeds();
    check("9. C uploaded a picture but never opted in: still null everywhere", f2b.hl(rC).avatar === null && f2b.pd(rC).avatar === null);

    // ---------- 3. replacement ----------
    await upload(tok(A), blue);
    const f3 = await feeds();
    const h3 = thumbOf(f3.hl(rA).avatar), p3 = thumbOf(f3.pd(rA).avatar);
    check("10. after A replaces the picture both feeds show the replacement (blue), without a new review",
      h3 && p3 && h3.equals(p3) && !h3.equals(hThumb) && near(await hue(h3), [31, 95, 168]), h3 && JSON.stringify(await hue(h3)));
    check("11. replacing kept A's choice (still on)", (await q("SELECT show_on_reviews FROM user_avatars WHERE user_id = ?", [A]))[0].show_on_reviews === 1);

    // ---------- 4. hidden review, archived product, corrupt image ----------
    await upload(tok(D), green); await share(tok(D), true);
    const f4 = await feeds();
    check("12. a hidden (moderated) review is in neither feed, so its author's picture is not exposed through it",
      !f4.hl(rD) && !f4.pd(rD) && !f4.h.text.includes(`fixture ${D}-`) && !f4.p.text.includes(`fixture ${D}-`));
    const arch = await req("GET", `/api/products/${PARCH}/reviews`);
    const archRow = (arch.data || []).find(r => r.id === rAarch);
    check("13. a review of an archived product never carries a picture (A is opted in)", !archRow || archRow.avatar === null, JSON.stringify(archRow).slice(0, 120));
    check("14. ...and archived products' reviews never reach the homepage feed", !f4.hl(rAarch));
    await q("INSERT INTO user_avatars (user_id, mime, image, width, height, byte_size, show_on_reviews) VALUES (?, 'image/webp', ?, 512, 512, 7, 1)", [E, Buffer.from("garbage")]);
    const f5h = await req("GET", "/api/reviews/highlights"), f5p = await req("GET", `/api/products/${P2}/reviews`);
    const eH = (f5h.data.reviews || []).find(r => r.id === rE), eP = (f5p.data || []).find(r => r.id === rE);
    check("15. a stored picture that cannot be read: the review still loads (200), avatar null (initials)", f5h.status === 200 && f5p.status === 200 && eH && eH.avatar === null && eP && eP.avatar === null);
    check("16. ...and other reviews in the same list keep their pictures", !!thumbOf((f5h.data.reviews || []).find(r => r.id === rA).avatar));

    // ---------- 5. nothing private in public responses ----------
    const blob = f4.h.text + f4.p.text + arch.text;
    const leaks = users.map((u, i) => `nf-revpic-${i}-${stamp}`).filter(e => blob.includes(e));
    const keys = new Set(); const walk = o => { if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) { keys.add(k); walk(v); } }; walk(f4.h.data); walk(f4.p.data); walk(arch.data);
    check("17. no email, account id, token or user key in any public review response",
      leaks.length === 0 && !keys.has("user_id") && !keys.has("userId") && !keys.has("email") && !keys.has("token") && !/eyJ[A-Za-z0-9_-]+\./.test(blob), JSON.stringify({ leaks, keys: [...keys] }));
    check("18. the product reviews feed no longer lists user_id (it used to send reviews.*)", (f4.p.data || []).every(r => !("user_id" in r)) && f4.p.data.length >= 3);

    // ---------- 6. the switch: sign-in, input, ownership ----------
    check("19. signed out: the switch is refused (401)", (await req("PUT", "/api/me/avatar/visibility", null, JSON.stringify({ showOnReviews: true }))).status === 401);
    const bad = await Promise.all([JSON.stringify({ showOnReviews: "true" }), JSON.stringify({ showOnReviews: 1 }), JSON.stringify({}), JSON.stringify({ showOnReviews: null })].map(b => req("PUT", "/api/me/avatar/visibility", tok(A), b)));
    check("20. anything but a real boolean is refused (400 INVALID_VALUE) and changes nothing",
      bad.every(r => r.status === 400 && r.data.code === "INVALID_VALUE") && (await q("SELECT show_on_reviews FROM user_avatars WHERE user_id = ?", [A]))[0].show_on_reviews === 1, JSON.stringify(bad.map(r => r.status)));
    const nb = await share(tok(B), true);
    check("21. a customer without a picture cannot opt in (404 NO_PICTURE)", nb.status === 404 && nb.data.code === "NO_PICTURE");
    await share(tok(C), false);
    check("22. one customer's switch never changes another's (C turning off leaves A on; B's attempt changed nothing)",
      (await q("SELECT show_on_reviews FROM user_avatars WHERE user_id = ?", [A]))[0].show_on_reviews === 1 && (await q("SELECT COUNT(*) AS n FROM user_avatars WHERE user_id = ?", [B]))[0].n === 0);

    // ---------- 7. opting out, removing, re-uploading ----------
    await share(tok(A), false);
    const f7 = await feeds();
    check("23. A turns the switch off: both feeds return null (initials) at once", f7.hl(rA).avatar === null && f7.pd(rA).avatar === null);
    await share(tok(A), true);
    check("24. ...and on again: the current picture is back", !!thumbOf((await feeds()).hl(rA).avatar));
    check("25. A removes the picture (200)", (await req("DELETE", "/api/me/avatar", tok(A))).status === 200);
    const f8 = await feeds();
    check("26. after removal both feeds return null (initials)", f8.hl(rA).avatar === null && f8.pd(rA).avatar === null);
    await upload(tok(A), red);
    const f9 = await feeds();
    check("27. a new upload after removal starts private again (consent is not carried over)",
      f9.hl(rA).avatar === null && f9.pd(rA).avatar === null && (await req("GET", "/api/me/avatar", tok(A))).data.avatar.showOnReviews === false);
  } catch (e) {
    console.error(e); results.push(false);
  } finally {
    iso.stopServer(server);
    if (users.length) {
      await q("DELETE FROM reviews WHERE user_id IN (?)", [users]);
      await q("DELETE FROM users WHERE id IN (?)", [users]); // pictures cascade
      const left = await q("SELECT (SELECT COUNT(*) FROM users WHERE id IN (?)) u, (SELECT COUNT(*) FROM user_avatars WHERE user_id IN (?)) a, (SELECT COUNT(*) FROM reviews WHERE user_id IN (?)) r", [users, users, users]);
      console.log(`cleanup: ${JSON.stringify(left[0])}`);
    }
    await pool.end();
    const ok = results.filter(Boolean).length;
    console.log(`\n${ok}/${results.length} passed`);
    process.exit(ok === results.length ? 0 : 1);
  }
})();
