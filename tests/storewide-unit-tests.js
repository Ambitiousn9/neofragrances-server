// Store-wide sale (owner decisions 2026-11-27): the price rules in pricing.js, without a database.
//   priceCart(db, ...) takes its database as an argument, so it runs here against a small fake whose
//   answers each check chooses: products, live offers, coupons and the two app_settings rows.
// Rules under test: best single price wins (lowest of regular / live offer / store-wide; never both),
// a tie keeps the offer, integer-pesewa rounding, a malformed setting means no sale, coupons are
// refused while the sale is on (before the coupon is even looked up), products.price is untouched,
// and the quote shape the browser reads (discountSource, storewide).
//
// Run: node tests/storewide-unit-tests.js     (no database, no server, no network)
"use strict";
const path = require("path");
const P = require(path.join(__dirname, "..", "pricing.js"));

let passed = 0, failed = 0;
const check = (n, ok, x) => { if (ok) passed++; else failed++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${!ok && x !== undefined ? "  [" + JSON.stringify(x).slice(0, 300) + "]" : ""}`); };

// A fake database. `products`: [{id, name, price, stock_qty}]; `offers`: [{offer_id, product_id, sale_price, is_live}];
// `settings`: {key: value}; `coupons`: [{...}]. Records every SQL text it was asked.
function fakeDb({ products = [], offers = [], settings = {}, coupons = [], settingsError = null } = {}) {
  const seen = [];
  return {
    seen,
    async query(sql, params) {
      seen.push(sql);
      if (/FROM products WHERE id IN/.test(sql)) {
        const ids = params[0];
        return [products.filter(p => ids.includes(p.id) && !p.deleted).map(p => ({ ...p })), []];
      }
      if (/FROM offers o JOIN offer_products/.test(sql)) {
        const ids = params[0];
        return [offers.filter(o => ids.includes(o.offer_id)).map(o => ({ original_price: 0, ...o })), []];
      }
      if (/FROM app_settings WHERE setting_key IN/.test(sql)) {
        if (settingsError) throw settingsError;
        return [Object.entries(settings).filter(([k]) => params.includes(k)).map(([k, v]) => ({ setting_key: k, setting_value: v })), []];
      }
      if (/FROM coupons WHERE/.test(sql)) {
        const key = params[0];
        return [coupons.filter(c => c.id === key || c.code === key).map(c => ({ usage_limit: null, times_used: 0, active: 1, is_expired: 0, discount_amount: null, ...c })), []];
      }
      throw new Error("unexpected SQL in fake db: " + sql.slice(0, 80));
    },
  };
}
const ON = pct => ({ storewide_discount_active: "true", storewide_discount_percent: String(pct) });
const A = { id: 1, name: "Alpha", price: "100.00", stock_qty: 20 };
const B = { id: 2, name: "Beta", price: "289.15", stock_qty: 20 };
const C = { id: 3, name: "Gamma", price: "0.05", stock_qty: 20 };
const products = [A, B, C];
const err = async fn => { try { await fn(); return null; } catch (e) { return e; } };

(async () => {
  // ---------- settings parsing ----------
  check("U1 percentages: whole numbers 1..90 only (strings or numbers); 0, 91, decimals, signs, spaces inside, text are refused",
    [1, 10, 90, "1", "90", " 25 "].every(v => P.parseStorewidePercent(v) !== null)
    && [0, 91, 100, -5, 10.5, "0", "91", "10.5", "1e1", "+10", "-10", "ten", "", null, undefined, NaN, "1 0", true].every(v => P.parseStorewidePercent(v) === null));
  check("U2 the sale is on only with exactly 'true' (any case) AND a valid percentage",
    P.parseStorewide("true", "20").active && P.parseStorewide("TRUE", "20").active && !P.parseStorewide("yes", "20").active
    && !P.parseStorewide("1", "20").active && !P.parseStorewide("true", "95").active && !P.parseStorewide("true", null).active
    && !P.parseStorewide(undefined, "20").active && P.parseStorewide("false", "20").percent === 20);
  check("U3 rounding: integer pesewas, half up (28915 at 15% = 24577.75 -> 24578; 10000 at 33% = 6700; 5 at 90% = 0.5 -> 1)",
    P.storewideUnitPrice(28915, 15) === 24578 && P.storewideUnitPrice(10000, 33) === 6700 && P.storewideUnitPrice(5, 90) === 1 && P.storewideUnitPrice(10001, 50) === 5001);
  check("U4 display fields: null while off; cedis + percent while on",
    JSON.stringify(P.storewideFieldsFor("100.00", { active: false, percent: 20 })) === JSON.stringify({ storewide_price: null, storewide_percent: null })
    && JSON.stringify(P.storewideFieldsFor("289.15", { active: true, percent: 15 })) === JSON.stringify({ storewide_price: 245.78, storewide_percent: 15 }));

  // ---------- priceCart ----------
  let r = await P.priceCart(fakeDb({ products }), { items: [{ productId: 1, qty: 2 }] });
  check("U5 sale off (no settings rows): regular price, no discount source, storewide reported off",
    r.lines[0].unitPrice === 10000 && r.lines[0].discountSource === null && r.total === 20000 && r.storewide.active === false, r);
  r = await P.priceCart(fakeDb({ products, settings: { storewide_discount_active: "false", storewide_discount_percent: "40" } }), { items: [{ productId: 1, qty: 1 }] });
  check("U6 sale saved but switched off: regular price", r.lines[0].unitPrice === 10000 && r.storewide.active === false, r.lines[0]);
  r = await P.priceCart(fakeDb({ products, settings: ON(20) }), { items: [{ productId: 1, qty: 3 }, { productId: 2, qty: 1 }] });
  check("U7 sale on 20%: every line at the store-wide price (8000; 28915 -> 23132), source 'storewide', regular price kept",
    r.lines[0].unitPrice === 8000 && r.lines[0].regularUnitPrice === 10000 && r.lines[0].discountSource === "storewide"
    && r.lines[1].unitPrice === 23132 && r.subtotal === 3 * 8000 + 23132 && r.total === r.subtotal && r.discount === 0
    && JSON.stringify(r.storewide) === JSON.stringify({ active: true, percent: 20 }), r);
  check("U8 products.price is never changed (the fake's rows are untouched)", A.price === "100.00" && B.price === "289.15");

  const offers = [{ offer_id: 7, product_id: 1, sale_price: "70.00", is_live: 1 }, { offer_id: 8, product_id: 2, sale_price: "280.00", is_live: 1 },
    { offer_id: 9, product_id: 1, sale_price: "80.00", is_live: 1 }, { offer_id: 10, product_id: 1, sale_price: "50.00", is_live: 0 }];
  r = await P.priceCart(fakeDb({ products, offers, settings: ON(20) }), { items: [{ productId: 1, qty: 1, offerId: 7 }, { productId: 2, qty: 1, offerId: 8 }] });
  check("U9 best single price wins: offer 70.00 beats sale 80.00 (kept as offer, NOT cut a further 20%); sale 231.32 beats offer 280.00",
    r.lines[0].unitPrice === 7000 && r.lines[0].discountSource === "offer" && r.lines[1].unitPrice === 23132 && r.lines[1].discountSource === "storewide"
    && r.lines[1].offerId === 8, r.lines);
  r = await P.priceCart(fakeDb({ products, offers, settings: ON(20) }), { items: [{ productId: 1, qty: 1, offerId: 9 }] });
  check("U10 a tie (offer 80.00 = sale 80.00) keeps the offer", r.lines[0].unitPrice === 8000 && r.lines[0].discountSource === "offer", r.lines[0]);
  r = await P.priceCart(fakeDb({ products, offers, settings: ON(90) }), { items: [{ productId: 1, qty: 1, offerId: 7 }] });
  check("U11 a 90% sale beats a 70.00 offer: 10.00, never 70.00 less 90%", r.lines[0].unitPrice === 1000 && r.lines[0].discountSource === "storewide", r.lines[0]);
  let e = await err(() => P.priceCart(fakeDb({ products, offers, settings: ON(20) }), { items: [{ productId: 1, qty: 1, offerId: 10 }] }));
  check("U12 an ended offer is still refused while the sale is on (OFFER_UNAVAILABLE, unchanged)", e && e.code === "OFFER_UNAVAILABLE", e && e.code);
  r = await P.priceCart(fakeDb({ products, offers }), { items: [{ productId: 1, qty: 1, offerId: 7 }] });
  check("U13 with the sale off, an offer line is priced exactly as before (7000, source 'offer')", r.lines[0].unitPrice === 7000 && r.lines[0].discountSource === "offer", r.lines[0]);
  r = await P.priceCart(fakeDb({ products, settings: ON(90) }), { items: [{ productId: 3, qty: 1 }] });
  check("U14 the smallest price at the largest percentage never reaches zero (GH₵0.05 at 90% -> 1 pesewa)", r.lines[0].unitPrice === 1 && r.total === 1, r.lines[0]);

  // ---------- malformed settings ----------
  for (const [label, settings] of [["percent 0", ON(0)], ["percent 95", ON(95)], ["percent 12.5", ON("12.5")], ["percent text", ON("abc")], ["switch 'yes'", { storewide_discount_active: "yes", storewide_discount_percent: "20" }], ["percent missing", { storewide_discount_active: "true" }]]) {
    r = await P.priceCart(fakeDb({ products, settings }), { items: [{ productId: 1, qty: 1 }] });
    check(`U15 a malformed setting (${label}) means no sale: regular price`, r.lines[0].unitPrice === 10000 && r.storewide.active === false, r.lines[0]);
  }
  e = await err(() => P.priceCart(fakeDb({ products, settingsError: Object.assign(new Error("db down"), { code: "ECONNRESET" }) }), { items: [{ productId: 1, qty: 1 }] }));
  check("U16 if the settings cannot be read, pricing fails (nothing is charged at a guessed price)", e && e.code === "ECONNRESET", e && (e.code || e.message));

  // ---------- coupons (decision A2) ----------
  const coupons = [{ id: 5, code: "SAVE10", discount_percent: 10 }];
  for (const [label, args] of [["a coupon code", { couponCode: "SAVE10" }], ["a coupon id", { couponId: 5 }], ["an unknown code", { couponCode: "NOPE" }]]) {
    const db = fakeDb({ products, coupons, settings: ON(20) });
    e = await err(() => P.priceCart(db, { items: [{ productId: 1, qty: 1 }], ...args }));
    check(`U17 sale on + ${label}: refused with COUPON_NOT_WITH_SALE (400) before any coupon lookup`,
      e && e.code === "COUPON_NOT_WITH_SALE" && e.status === 400 && /20% store-wide sale/.test(e.message) && !db.seen.some(s => /FROM coupons/.test(s)), [e && e.code, db.seen.length]);
  }
  r = await P.priceCart(fakeDb({ products, coupons, settings: ON(20) }), { items: [{ productId: 1, qty: 1 }], couponCode: "   " });
  check("U18 a blank coupon field is not a coupon: the sale price applies", r.total === 8000 && r.coupon === null, r.total);
  r = await P.priceCart(fakeDb({ products, coupons }), { items: [{ productId: 1, qty: 2 }], couponCode: "SAVE10" });
  check("U19 with the sale off, coupons work exactly as before (10% of 200.00 = 20.00)", r.discount === 2000 && r.total === 18000 && r.coupon.code === "SAVE10", r);

  // ---------- other rules unchanged ----------
  e = await err(() => P.priceCart(fakeDb({ products: [{ ...A, deleted: true }], settings: ON(20) }), { items: [{ productId: 1, qty: 1 }] }));
  check("U20 an archived (deleted) product is still refused while the sale is on (PRODUCT_UNAVAILABLE)", e && e.code === "PRODUCT_UNAVAILABLE", e && e.code);
  e = await err(() => P.priceCart(fakeDb({ products: [{ ...A, stock_qty: 0 }], settings: ON(20) }), { items: [{ productId: 1, qty: 1 }] }));
  check("U21 an out-of-stock product still cannot be bought during the sale (INSUFFICIENT_STOCK)", e && e.code === "INSUFFICIENT_STOCK", e && e.code);

  // ---------- what the browser receives ----------
  r = await P.priceCart(fakeDb({ products, offers, settings: ON(20) }), { items: [{ productId: 1, qty: 1, offerId: 7 }, { productId: 2, qty: 2 }] });
  const qc = P.quoteForClient(r);
  check("U22 the quote carries each line's discountSource and the sale state, in cedis",
    qc.lines[0].discountSource === "offer" && qc.lines[0].unitPrice === 70 && qc.lines[1].discountSource === "storewide" && qc.lines[1].unitPrice === 231.32
    && qc.lines[1].regularUnitPrice === 289.15 && qc.lines[1].lineTotal === 462.64 && JSON.stringify(qc.storewide) === JSON.stringify({ active: true, percent: 20 })
    && qc.total === 532.64, qc);
  const snap = r.lines.map(l => ({ productId: l.productId, qty: l.qty, offerId: l.offerId, unitPrice: l.unitPrice, name: l.name }));
  check("U23 the signed payment snapshot's lines carry the sale unit price (what the order records as price_at_purchase)", snap[1].unitPrice === 23132 && snap[0].unitPrice === 7000);

  console.log(`\n${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
