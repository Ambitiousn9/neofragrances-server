// Store-wide sale (owner decisions 2026-11-27): end to end against the real server.js.
//   Admin switch and validation, the public flag, /api/products and /api/wishlist display fields,
//   /api/offers/active (best price), the cart quote, coupons refused while on (A2), payment start
//   and verification (the order records the sale price, and a price signed while the sale was on is
//   honoured after it is switched off), archived products, and a malformed stored value.
// Server on :5089 (random JWT secret) with a mock Paystack on :5062, against an ISOLATED nf_test_*
// database on 127.0.0.1:3308. Runs ONLY under the isolated-database guard (tests/README.md). Every
// fixture is removed afterwards, the two storewide_* settings rows are put back exactly as they were,
// and the row counts must return to baseline.
"use strict";
const path = require("path"), crypto = require("crypto"), http = require("http");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const iso = require("./support/isolated-suite");
iso.requireIsolation("storewide-sale-tests.js"); // before dotenv and db.js
require(path.join(process.cwd(), "node_modules/dotenv")).config({ quiet: true });
const jwt = require(path.join(process.cwd(), "node_modules/jsonwebtoken"));
const pool = require(path.join(process.cwd(), "db"));
if (process.env.DB_HOST !== "127.0.0.1") { console.error("not local"); process.exit(1); }

const SECRET = crypto.randomBytes(32).toString("hex");
// Not 5060/5061: fetch refuses those ports (the Fetch standard's "bad ports" list, SIP).
const PORT = 5089, MOCK_PORT = 5062, API = `http://127.0.0.1:${PORT}`;
const KEYS = ["storewide_discount_active", "storewide_discount_percent"];
const q = async (s, p) => (await pool.query(s, p))[0];
const results = [];
const check = (n, c, x = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(typeof x === "string" ? x : JSON.stringify(x)).slice(0, 400) + "]" : ""}`); };
const call = async (method, url, { token, body } = {}) => {
  const r = await fetch(API + url, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null; try { data = await r.json(); } catch (e) {}
  return { status: r.status, data };
};

// Mock Paystack: remembers each initialized transaction and reports it as paid on verify.
const txs = new Map();
const mock = http.createServer((req, res) => {
  let body = ""; req.on("data", c => (body += c));
  req.on("end", () => {
    const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.headers.authorization !== "Bearer sk_test_mock") return send(401, { status: false });
    if (req.method === "POST" && req.url === "/transaction/initialize") {
      const b = JSON.parse(body);
      txs.set(b.reference, { reference: b.reference, amount: b.amount, currency: b.currency, metadata: b.metadata, status: "success" });
      return send(200, { status: true, data: { authorization_url: `https://checkout.paystack.test/${b.reference}`, reference: b.reference } });
    }
    const m = req.url.match(/^\/transaction\/verify\/(.+)$/);
    if (req.method === "GET" && m) { const tx = txs.get(decodeURIComponent(m[1])); return tx ? send(200, { status: true, data: tx }) : send(404, { status: false }); }
    send(404, { status: false });
  });
});

(async () => {
  await iso.verifyParentIdentity(pool, "storewide-sale-tests.js");
  const countsSql = `SELECT (SELECT COUNT(*) FROM users) u, (SELECT COUNT(*) FROM addresses) a, (SELECT COUNT(*) FROM products) p,
    (SELECT COUNT(*) FROM offers) o, (SELECT COUNT(*) FROM offer_products) op, (SELECT COUNT(*) FROM coupons) c,
    (SELECT COUNT(*) FROM orders) ord, (SELECT COUNT(*) FROM order_items) oi, (SELECT COUNT(*) FROM wishlist) w, (SELECT COUNT(*) FROM payment_issues) pi`;
  const baseline = (await q(countsSql))[0];
  const savedSettings = await q("SELECT setting_key, setting_value, updated_by FROM app_settings WHERE setting_key IN (?)", [KEYS]);
  const stamp = Date.now(), tag = `SW${stamp}`;
  const fx = { users: [], products: [], offers: [], coupons: [], refs: [] };
  let server = null, mockUp = false;
  try {
    await new Promise((resolve, reject) => { mock.once("error", reject); mock.listen(MOCK_PORT, "127.0.0.1", () => { mockUp = true; resolve(); }); });
    // Start from a known state: no sale rows in the test database (restored at the end).
    await q("DELETE FROM app_settings WHERE setting_key IN (?)", [KEYS]);

    const mkUser = async (role) => (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider) VALUES (?, ?, '0200000000', 'x', ?, NOW(), 'local')",
      [`${role} ${tag}`, `${role}.${tag}@example.test`.toLowerCase(), role])).insertId;
    const ADMIN = await mkUser("admin"); fx.users.push(ADMIN);
    const CUST = await mkUser("customer"); fx.users.push(CUST);
    const tA = jwt.sign({ id: ADMIN, role: "admin" }, SECRET), tC = jwt.sign({ id: CUST, role: "customer" }, SECRET);
    const ADDR = (await q("INSERT INTO addresses (user_id, full_name, phone, address_line1, city, country) VALUES (?, 'Sale Test', '0244000003', '1 Sale St', 'Accra', 'Ghana')", [CUST])).insertId;
    const mkProduct = async (n, price) => { const id = (await q("INSERT INTO products (name, brand, category, price, stock_qty) VALUES (?, 'NF Sale Test', 'unisex', ?, 30)", [`${tag} ${n}`, price])).insertId; fx.products.push(id); return id; };
    const P1 = await mkProduct("One", "100.00"), P2 = await mkProduct("Two", "289.15"), P3 = await mkProduct("Three", "50.00");
    const mkOffer = async (pid, original, sale) => {
      const id = (await q("INSERT INTO offers (title, offer_type, start_at, end_at, active) VALUES (?, 'discount', NOW() - INTERVAL 1 HOUR, NOW() + INTERVAL 1 DAY, 1)", [`${tag} offer ${pid}`])).insertId;
      await q("INSERT INTO offer_products (offer_id, product_id, original_price, sale_price) VALUES (?, ?, ?, ?)", [id, pid, original, sale]);
      fx.offers.push(id); return id;
    };
    const O1 = await mkOffer(P1, "100.00", "70.00"), O2 = await mkOffer(P2, "289.15", "280.00");
    const CP = (await q("INSERT INTO coupons (code, discount_percent, discount_amount, expires_at, usage_limit, times_used) VALUES (?, 10, NULL, NULL, NULL, 0)", [`SW${String(stamp).slice(-8)}`])).insertId;
    fx.coupons.push(CP);
    const CODE = (await q("SELECT code FROM coupons WHERE id = ?", [CP]))[0].code;
    await q("INSERT INTO wishlist (user_id, product_id) VALUES (?, ?)", [CUST, P2]);

    server = await iso.startGuardedServer({ suite: "storewide-sale-tests.js", port: PORT, env: {
      JWT_SECRET: SECRET, PAYMENT_SIGNING_SECRET: "", PAYSTACK_SECRET_KEY: "sk_test_mock", PAYSTACK_API_BASE: `http://127.0.0.1:${MOCK_PORT}`,
      FRONTEND_URL: "http://127.0.0.1:5500", SENDGRID_API_KEY: "", GOOGLE_CLIENT_ID: "", DEV_EMAIL_LOG: "true" } });

    const settingRows = async () => (await q("SELECT setting_key, setting_value FROM app_settings WHERE setting_key IN (?) ORDER BY setting_key", [KEYS])).map(r => `${r.setting_key}=${r.setting_value}`).join(",");
    const productRow = (list, id) => (list || []).find(p => Number(p.id) === id);
    const quote = (items, extra = {}) => call("POST", "/api/cart/quote", { body: { items, ...extra } });

    // ---------- 1. access ----------
    let r = await call("GET", "/api/admin/promotions/storewide");
    const r2 = await call("PUT", "/api/admin/promotions/storewide", { token: tC, body: { active: true, percent: 20 } });
    check("1. admin endpoints: 401 without a token, 403 for a customer, and nothing is saved", r.status === 401 && r2.status === 403 && (await settingRows()) === "", [r.status, r2.status]);

    // ---------- 2. validation ----------
    const bad = [
      [{ percent: 20 }, "active"], [{ active: "true", percent: 20 }, "active"], [{ active: true }, "percent"], [{ active: true, percent: 0 }, "percent"],
      [{ active: true, percent: 91 }, "percent"], [{ active: true, percent: 12.5 }, "percent"], [{ active: true, percent: "20" }, "percent"],
      [{ active: false, percent: -1 }, "percent"], [[true, 20], "active"],
    ];
    const wrong = [];
    for (const [body, field] of bad) { const x = await call("PUT", "/api/admin/promotions/storewide", { token: tA, body }); if (x.status !== 400 || x.data.field !== field) wrong.push({ body, got: [x.status, x.data && x.data.field] }); }
    check(`2. ${bad.length} invalid saves are refused (400 with the field: non-boolean switch, missing / 0 / 91 / 12.5 / text / negative percentage, an array) and nothing is written`, wrong.length === 0 && (await settingRows()) === "", wrong);
    r = await call("GET", "/api/admin/promotions/storewide?percent=abc", { token: tA });
    check("3. a preview for an invalid percentage is refused (400, field percent)", r.status === 400 && r.data.field === "percent", r);

    // ---------- 3. preview and save ----------
    r = await call("GET", "/api/admin/promotions/storewide?percent=20", { token: tA });
    const live = Number((await q("SELECT COUNT(*) n FROM products WHERE deleted_at IS NULL"))[0].n);
    check("4. before any save: off, no percentage, max 90; the preview counts every live product (on sale + keep offer price = all), and O1 (70.00 < 80.00) keeps its offer",
      r.status === 200 && r.data.active === false && r.data.percent === null && r.data.max_percent === 90 && r.data.preview.live_products === live
      && r.data.preview.on_sale + r.data.preview.keep_offer_price === live && r.data.preview.keep_offer_price >= 1, r.data);
    r = await call("PUT", "/api/admin/promotions/storewide", { token: tA, body: { active: true, percent: 20 } });
    const audit = await q("SELECT setting_key, updated_by FROM app_settings WHERE setting_key IN (?)", [KEYS]);
    check("5. saving {on, 20%}: 200, the new state with the admin's name, both rows written with updated_by",
      r.status === 200 && r.data.active === true && r.data.percent === 20 && r.data.updated_by_name === `admin ${tag}` && r.data.preview.percent === 20
      && (await settingRows()) === "storewide_discount_active=true,storewide_discount_percent=20" && audit.length === 2 && audit.every(a => Number(a.updated_by) === ADMIN), r.data);
    r = await call("GET", "/api/promotions/storewide");
    check("6. the public flag: { active: true, percent: 20 }", r.status === 200 && JSON.stringify(r.data) === JSON.stringify({ active: true, percent: 20 }), r.data);

    // ---------- 4. display fields ----------
    r = await call("GET", "/api/products");
    const p1 = productRow(r.data, P1), p2 = productRow(r.data, P2);
    check("7. /api/products: the regular price is kept and each product carries the server's sale price (100.00 -> 80.00; 289.15 -> 231.32, 20%)",
      Number(p1.price) === 100 && p1.storewide_price === 80 && p1.storewide_percent === 20 && Number(p2.price) === 289.15 && p2.storewide_price === 231.32, [p1, p2]);
    const dbPrices = (await q("SELECT price FROM products WHERE id IN (?) ORDER BY id", [[P1, P2, P3]])).map(x => Number(x.price));
    check("8. products.price in the database is unchanged (100.00, 289.15, 50.00)", JSON.stringify(dbPrices) === "[100,289.15,50]", dbPrices);
    r = await call("GET", "/api/wishlist", { token: tC });
    const w2 = productRow(r.data, P2);
    check("9. /api/wishlist carries the same sale fields", r.status === 200 && w2 && w2.storewide_price === 231.32 && w2.storewide_percent === 20, w2);
    r = await call("GET", "/api/offers/active");
    const row1 = (r.data || []).find(o => o.id === O1), row2 = (r.data || []).find(o => o.id === O2);
    check("10. /api/offers/active: O1 keeps its own price (70.00, source offer); O2 shows what the cart charges (231.32 from 289.15, -20%, source storewide, offer price 280.00 kept as offer_sale_price)",
      row1 && row1.sale_price === 70 && row1.price_source === "offer" && row1.offer_sale_price === 70
      && row2 && row2.sale_price === 231.32 && row2.original_price === 289.15 && row2.discount_percent === 20 && row2.price_source === "storewide" && row2.offer_sale_price === 280
      && !("product_price" in row2), [row1, row2]);

    // ---------- 5. cart quote ----------
    r = await quote([{ productId: P1, qty: 1, offerId: O1 }, { productId: P2, qty: 2, offerId: O2 }, { productId: P3, qty: 1 }]);
    const ln = id => r.data.lines.find(l => l.productId === id);
    check("11. quote: best single price per line (70.00 offer; 231.32 sale beats the 280.00 offer; 40.00 sale), never stacked; totals add up",
      r.status === 200 && ln(P1).unitPrice === 70 && ln(P1).discountSource === "offer" && ln(P2).unitPrice === 231.32 && ln(P2).discountSource === "storewide"
      && ln(P3).unitPrice === 40 && ln(P3).discountSource === "storewide" && r.data.total === 70 + 462.64 + 40 && r.data.discount === 0
      && JSON.stringify(r.data.storewide) === JSON.stringify({ active: true, percent: 20 }), r.data);
    r = await quote([{ productId: P3, qty: 1 }], { couponCode: CODE });
    const used = Number((await q("SELECT times_used FROM coupons WHERE id = ?", [CP]))[0].times_used);
    check("12. a coupon while the sale is on: 400 COUPON_NOT_WITH_SALE, and the coupon is not used", r.status === 400 && r.data.code === "COUPON_NOT_WITH_SALE" && used === 0, r.data);

    // ---------- 6. payment ----------
    const pay = async (items, extra = {}) => call("POST", "/api/payments/initialize", { token: tC, body: { items, addressId: ADDR, ...extra } });
    r = await pay([{ productId: P3, qty: 1 }], { couponId: CP });
    check("13. starting a payment with a coupon during the sale is refused (COUPON_NOT_WITH_SALE); nothing reaches Paystack", r.status === 400 && r.data.code === "COUPON_NOT_WITH_SALE" && txs.size === 0, r.data);
    r = await pay([{ productId: P2, qty: 1, offerId: O2 }, { productId: P3, qty: 2 }]);
    const ref1 = r.data && r.data.reference; if (ref1) fx.refs.push(ref1);
    const tx1 = ref1 && txs.get(ref1);
    check("14. payment start: Paystack is asked for the sale total in pesewas (231.32 + 2 x 40.00 = 311.32 -> 31132)", r.status === 200 && tx1 && tx1.amount === 31132, [r.status, tx1 && tx1.amount, r.data]);
    r = await call("GET", `/api/payments/verify/${ref1}`, { token: tC });
    const order1 = r.data && r.data.orderId;
    const items1 = order1 ? (await q("SELECT product_id, quantity, price_at_purchase FROM order_items WHERE order_id = ? ORDER BY product_id", [order1])).map(x => `${x.product_id}:${x.quantity}:${Number(x.price_at_purchase)}`) : [];
    const total1 = order1 ? Number((await q("SELECT total FROM orders WHERE id = ?", [order1]))[0].total) : null;
    check("15. verification creates the order at the sale prices (order total 311.32; price_at_purchase 231.32 and 40.00)",
      r.status === 201 && total1 === 311.32 && JSON.stringify(items1) === JSON.stringify([`${P2}:1:231.32`, `${P3}:2:40`]), [r.status, total1, items1]);

    r = await pay([{ productId: P3, qty: 1 }]);
    const ref2 = r.data && r.data.reference; if (ref2) fx.refs.push(ref2);
    await call("PUT", "/api/admin/promotions/storewide", { token: tA, body: { active: false } });
    r = await call("GET", `/api/payments/verify/${ref2}`, { token: tC });
    const order2 = r.data && r.data.orderId;
    const price2 = order2 ? Number((await q("SELECT price_at_purchase FROM order_items WHERE order_id = ?", [order2]))[0].price_at_purchase) : null;
    check("16. a payment started during the sale and verified after it was switched off keeps the signed sale price (40.00, charged 4000)",
      r.status === 201 && price2 === 40 && txs.get(ref2).amount === 4000, [r.status, price2]);

    // ---------- 7. switched off ----------
    r = await call("GET", "/api/admin/promotions/storewide", { token: tA });
    check("17. switching off without a percentage keeps the saved 20% for next time", r.data.active === false && r.data.percent === 20
      && (await settingRows()) === "storewide_discount_active=false,storewide_discount_percent=20", r.data);
    r = await call("GET", "/api/promotions/storewide");
    const prods = await call("GET", "/api/products");
    const offs = await call("GET", "/api/offers/active");
    const qo = await quote([{ productId: P2, qty: 1, offerId: O2 }, { productId: P3, qty: 1 }]);
    check("18. off: public flag off, no sale fields, offers back to their own prices, the quote at offer / regular prices",
      JSON.stringify(r.data) === JSON.stringify({ active: false, percent: null }) && productRow(prods.data, P3).storewide_price === null
      && (offs.data || []).find(o => o.id === O2).sale_price === 280 && qo.data.lines[0].unitPrice === 280 && qo.data.lines[1].unitPrice === 50 && qo.data.lines[1].discountSource === null, [r.data, qo.data]);
    r = await quote([{ productId: P3, qty: 2 }], { couponCode: CODE });
    check("19. off: coupons work again (10% of 100.00)", r.status === 200 && r.data.discount === 10 && r.data.total === 90, r.data);

    // ---------- 8. archived products and malformed values ----------
    await call("PUT", "/api/admin/promotions/storewide", { token: tA, body: { active: true, percent: 30 } });
    await q("UPDATE products SET deleted_at = NOW() WHERE id = ?", [P3]);
    r = await call("GET", "/api/products");
    const qa = await quote([{ productId: P3, qty: 1 }]);
    check("20. an archived product is not listed and cannot be priced during the sale (PRODUCT_UNAVAILABLE)", !productRow(r.data, P3) && qa.status === 409 && qa.data.code === "PRODUCT_UNAVAILABLE", qa.data);
    await q("UPDATE app_settings SET setting_value = '95' WHERE setting_key = 'storewide_discount_percent'");
    r = await call("GET", "/api/promotions/storewide");
    const qm = await quote([{ productId: P1, qty: 1 }]);
    const am = await call("GET", "/api/admin/promotions/storewide", { token: tA });
    check("21. a malformed stored percentage (95) means no sale anywhere: public off, regular price, admin sees it off with no valid percentage",
      r.data.active === false && qm.data.lines[0].unitPrice === 100 && am.data.active === false && am.data.percent === null, [r.data, qm.data && qm.data.lines, am.data]);
  } catch (err) {
    console.error(err); check("suite ran without an unexpected error", false, err.message);
  } finally {
    if (server) iso.stopServer(server);
    if (mockUp) await new Promise(r => mock.close(() => r()));
    try {
      const orderIds = fx.refs.length ? (await q("SELECT id FROM orders WHERE payment_reference IN (?)", [fx.refs])).map(o => o.id) : [];
      if (fx.refs.length) await q("DELETE FROM payment_issues WHERE payment_reference IN (?)", [fx.refs]);
      if (orderIds.length) { await q("DELETE FROM order_status_history WHERE order_id IN (?)", [orderIds]); await q("DELETE FROM order_items WHERE order_id IN (?)", [orderIds]); await q("DELETE FROM orders WHERE id IN (?)", [orderIds]); }
      if (fx.users.length) { await q("DELETE FROM wishlist WHERE user_id IN (?)", [fx.users]); await q("DELETE FROM addresses WHERE user_id IN (?)", [fx.users]); }
      if (fx.offers.length) { await q("DELETE FROM offer_products WHERE offer_id IN (?)", [fx.offers]); await q("DELETE FROM offers WHERE id IN (?)", [fx.offers]); }
      if (fx.coupons.length) await q("DELETE FROM coupons WHERE id IN (?)", [fx.coupons]);
      if (fx.products.length) await q("DELETE FROM products WHERE id IN (?)", [fx.products]);
      // The settings rows reference the admin (updated_by): put them back before removing the users.
      await q("DELETE FROM app_settings WHERE setting_key IN (?)", [KEYS]);
      for (const s of savedSettings) await q("INSERT INTO app_settings (setting_key, setting_value, updated_by) VALUES (?, ?, ?)", [s.setting_key, s.setting_value, s.updated_by]);
      if (fx.users.length) { for (const t of ["reviews", "password_resets", "email_verifications"]) await q(`DELETE FROM ${t} WHERE user_id IN (?)`, [fx.users]); await q("DELETE FROM users WHERE id IN (?)", [fx.users]); }
      const now = (await q(countsSql))[0];
      const settingsNow = await q("SELECT setting_key, setting_value, updated_by FROM app_settings WHERE setting_key IN (?)", [KEYS]);
      console.log("\nbaseline:", JSON.stringify(baseline), "\nafter:   ", JSON.stringify(now));
      check("database back to baseline (row counts)", JSON.stringify(baseline) === JSON.stringify(now));
      check("the storewide_* settings rows are exactly as before the run", JSON.stringify(settingsNow.map(s => [s.setting_key, s.setting_value, s.updated_by]).sort()) === JSON.stringify(savedSettings.map(s => [s.setting_key, s.setting_value, s.updated_by]).sort()), settingsNow);
    } catch (e) { console.error(e); check("cleanup", false, e.message); }
    await pool.end().catch(() => {});
    const ok = results.filter(Boolean).length;
    console.log(`\n${ok}/${results.length} passed`);
    process.exit(ok === results.length ? 0 : 1);
  }
})();
