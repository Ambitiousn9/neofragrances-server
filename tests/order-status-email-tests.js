// Order status emails (storefront roadmap R7).
//
// DATABASE-FREE AND NETWORK-ISOLATED BY CONSTRUCTION — same method as admin-session-tests.js:
//   * ./db is replaced in the require cache, before server.js loads, by an in-memory fake that
//     implements only the statements the admin order-status route and the status email use.
//     Transactions keep an undo log, so a failed commit really rolls back. Any other statement
//     fails the run. DB_PORT is 1.
//   * DEV_EMAIL_LOG=true and SendGrid unset: the real mailer prints each email to the console instead
//     of sending it, so every email is counted from the captured console lines. One check then sets
//     SENDGRID_API_KEY at run time to drive the real SendGrid code path, whose request is refused.
//   * Outbound fetch and MX lookups are refused and recorded.
//
// Covers: the email content for each status (and none for Pending or unknown statuses), escaping,
// the admin note never reaching the customer, links from FRONTEND_URL, wording that promises no
// delivery time, refund or remedy, exactly one email per committed change, none for a repeated,
// rejected, invalid, unauthorised or rolled-back change, and that a failing or slow email never
// fails or delays the status change.
//
// Run: node tests/order-status-email-tests.js
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const SERVER = process.cwd();

const PORT = 5094;
const BASE = `http://127.0.0.1:${PORT}`;
const JWT_SECRET = crypto.randomBytes(32).toString("hex");
const SENDGRID_KEY = "SG.test-" + crypto.randomBytes(12).toString("hex");

// ---------- console capture ----------
const logLines = [];
for (const m of ["log", "warn", "error", "info"]) {
  const real = console[m].bind(console);
  console[m] = (...a) => { logLines.push(a.map(String).join(" ")); real(...a); };
}
const emailLines = () => logLines.filter((l) => l.includes("[DEV_EMAIL_LOG] Order status"));

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name}${detail === undefined ? "" : `  [${typeof detail === "string" ? detail : JSON.stringify(detail)}]`}`); }
}

// ---------- environment (before server.js loads; dotenv never overrides) ----------
Object.assign(process.env, {
  PORT: String(PORT),
  DB_HOST: "127.0.0.1", DB_PORT: "1", DB_NAME: "nf-order-status-email-no-db",
  JWT_SECRET, PAYMENT_SIGNING_SECRET: "", PAYSTACK_SECRET_KEY: "", PAYSTACK_API_BASE: "",
  SENDGRID_API_KEY: "", SENDGRID_FROM_EMAIL: "shop@example.invalid", GOOGLE_CLIENT_ID: "nf-test-client.apps.googleusercontent.com",
  DEV_EMAIL_LOG: "true", NODE_ENV: "", CORS_ORIGINS: "", FRONTEND_URL: "http://127.0.0.1:5500/",
});

// ---------- in-memory data ----------
const ADMIN = 991001, CUST = 991002, CUST2 = 991003;
const users = {
  [ADMIN]: { id: ADMIN, role: "admin", email: "status-admin@example.invalid", full_name: "Status Admin", disabled_at: null, token_version: 0 },
  [CUST]: { id: CUST, role: "customer", email: "status-cust@example.invalid", full_name: "Ama <b>Kusi</b>", disabled_at: null, token_version: 0 },
  [CUST2]: { id: CUST2, role: "customer", email: "status-cust2@example.invalid", full_name: "Kofi Mensah", disabled_at: null, token_version: 0 },
};
const orders = {};
let nextOrder = 7001;
const newOrder = (status, userId = CUST) => { const id = nextOrder++; orders[id] = { id, status, user_id: userId }; return id; };
const fake = { unexpected: [], history: [], restocks: 0, failCommitFor: null, failLookup: false, lookupDelayMs: 0, lookups: 0 };

async function fakeQuery(sql, params = [], tx) {
  const s = String(sql).replace(/\s+/g, " ").trim();
  if (/FROM app_settings/.test(s)) return [[], []];
  if (s === "SELECT disabled_at, token_version FROM users WHERE id = ?") {
    const u = users[Number(params[0])]; return [u ? [{ disabled_at: u.disabled_at, token_version: u.token_version }] : [], []];
  }
  if (s === "SELECT role FROM users WHERE id = ?") { const u = users[Number(params[0])]; return [u ? [{ role: u.role }] : [], []]; }
  if (s === "SELECT status FROM orders WHERE id = ? FOR UPDATE") {
    if (!tx || !tx.open) throw new Error("fake db: FOR UPDATE outside a transaction");
    const o = orders[Number(params[0])]; return [o ? [{ status: o.status }] : [], []];
  }
  if (/^UPDATE products p JOIN \(SELECT product_id, SUM\(quantity\) AS qty FROM order_items WHERE order_id = \? GROUP BY product_id\) x/.test(s)) {
    if (!tx || !tx.open) throw new Error("fake db: restock outside a transaction");
    fake.restocks++; tx.undo.push(() => { fake.restocks--; }); return [{ affectedRows: 1 }, []];
  }
  if (s === "UPDATE orders SET status = ? WHERE id = ?") {
    if (!tx || !tx.open) throw new Error("fake db: order update outside a transaction");
    const o = orders[Number(params[1])]; const prev = o.status; o.status = params[0]; tx.undo.push(() => { o.status = prev; });
    return [{ affectedRows: 1 }, []];
  }
  if (s.startsWith("INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, source, note) VALUES (?, ?, ?, ?, 'admin', ?)")) {
    if (!tx || !tx.open) throw new Error("fake db: history insert outside a transaction");
    fake.history.push(params); tx.undo.push(() => { fake.history.pop(); }); return [{ insertId: fake.history.length }, []];
  }
  if (s === "SELECT u.email, u.full_name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ?") {
    fake.lookups++;
    if (tx) throw new Error("fake db: the email lookup must run after the transaction, on the pool");
    if (fake.lookupDelayMs) await new Promise((r) => setTimeout(r, fake.lookupDelayMs));
    if (fake.failLookup) throw Object.assign(new Error("simulated lookup failure"), { code: "ECONNRESET" });
    const o = orders[Number(params[0])]; const u = o && users[o.user_id];
    return [u ? [{ email: u.email, full_name: u.full_name }] : [], []];
  }
  fake.unexpected.push(s);
  throw new Error("fake db: unexpected query");
}
const fakePool = {
  query: (sql, params) => fakeQuery(sql, params, null),
  async getConnection() {
    const tx = { open: false, undo: [], id: null };
    return {
      query: (sql, params) => { if (/FOR UPDATE$/.test(String(sql).trim())) tx.id = Number(params[0]); return fakeQuery(sql, params, tx); },
      async beginTransaction() { tx.open = true; tx.undo = []; },
      async commit() {
        if (fake.failCommitFor !== null && tx.id === fake.failCommitFor) throw Object.assign(new Error("simulated commit failure"), { code: "ER_LOCK_DEADLOCK" });
        tx.open = false; tx.undo = [];
      },
      async rollback() { while (tx.undo.length) tx.undo.pop()(); tx.open = false; },
      release() {},
    };
  },
};
const dbPath = require.resolve(path.join(SERVER, "db.js"));
const dbModule = new Module(dbPath);
dbModule.filename = dbPath; dbModule.loaded = true; dbModule.exports = fakePool;
require.cache[dbPath] = dbModule;

// ---------- network isolation ----------
const net = { refused: [], mx: 0 };
require("dns").promises.Resolver.prototype.resolveMx = async function () { net.mx++; throw Object.assign(new Error("MX refused"), { code: "ENOTFOUND" }); };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => { net.refused.push(String(url)); throw new Error("outbound fetch refused in tests"); };

// ---------- helpers ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function http_(method, pathname, { token, body } = {}) {
  const t0 = Date.now();
  const res = await realFetch(BASE + pathname, {
    method, headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text(); let data = {}; try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
  return { status: res.status, data, ms: Date.now() - t0 };
}
let adminToken, custToken;
async function setStatus(id, status, note, token = adminToken) {
  const before = emailLines().length;
  const r = await http_("PATCH", `/api/admin/orders/${id}/status`, { token, body: note === undefined ? { status } : { status, note } });
  await sleep(250); // the email is sent after the response; give it time to run
  return { ...r, emails: emailLines().slice(before) };
}
const NOTE = "INTERNAL-NOTE-" + crypto.randomBytes(4).toString("hex");

(async () => {
  try {
    const mailer = require(path.join(SERVER, "mailer.js"));
    require(path.join(SERVER, "server.js"));
    const jwt = require(path.join(SERVER, "node_modules/jsonwebtoken"));
    adminToken = jwt.sign({ id: ADMIN, role: "admin", v: 0 }, JWT_SECRET, { expiresIn: "12h" });
    custToken = jwt.sign({ id: CUST, role: "customer", v: 0 }, JWT_SECRET, { expiresIn: "7d" });
    check("I0 server.js is using the in-memory fake database", require(path.join(SERVER, "db.js")) === fakePool);
    for (let i = 0; i < 50; i++) { try { await realFetch(BASE + "/"); break; } catch (e) { await sleep(100); } }

    // ---------- C: email content (pure builder) ----------
    const build = (status, extra = {}) => mailer.orderStatusEmailContent({ customerName: "Ama Kusi", orderId: 527, status, frontendUrl: "https://shop.example/", ...extra });
    check("C1 exactly four statuses send an email: Processing, Shipped, Delivered, Cancelled",
      JSON.stringify(mailer.ORDER_STATUS_EMAIL_STATUSES) === JSON.stringify(["Processing", "Shipped", "Delivered", "Cancelled"]));
    check("C2 Pending, an unknown status and an inherited property name send no email",
      build("Pending") === null && build("Refunded") === null && build("toString") === null && build("constructor") === null);
    const subjects = Object.fromEntries(["Processing", "Shipped", "Delivered", "Cancelled"].map((s) => [s, build(s).subject]));
    check("C3 each subject names the order and its status",
      subjects.Processing === "Your NeoFragrances order #527 is being prepared" && subjects.Shipped === "Your NeoFragrances order #527 is on its way"
      && subjects.Delivered === "Your NeoFragrances order #527 has been delivered" && subjects.Cancelled === "Your NeoFragrances order #527 has been cancelled", subjects);
    const esc = mailer.orderStatusEmailContent({ customerName: "<img src=x onerror=alert(1)>", orderId: "9<b>", status: "Shipped", frontendUrl: "https://shop.example" });
    check("C4 the customer name and order id are HTML-escaped", !/<img|<b>/.test(esc.html) && esc.html.includes("&lt;img") && esc.html.includes("9&lt;b&gt;"));
    const linked = build("Shipped");
    check("C5 links come from FRONTEND_URL (trailing slash trimmed): My Orders and Track Order",
      linked.html.includes('href="https://shop.example/my-account.html#orders"') && linked.html.includes('href="https://shop.example/track-order.html"') && !linked.html.includes("example//"));
    const unlinked = build("Shipped", { frontendUrl: "" });
    check("C6 without FRONTEND_URL the email has no broken links", !/href="\/|href="undefined|href=""/.test(unlinked.html) && !unlinked.html.includes("track-order.html"));
    check("C7 an empty customer name falls back to a neutral greeting", /Hello there,/.test(build("Shipped", { customerName: "  " }).html));
    const all = ["Processing", "Shipped", "Delivered", "Cancelled"].map((s) => build(s).html.replace(/<[^>]+>/g, " ")).join(" ");
    check("C8 the wording promises no delivery time and no refund or remedy",
      !/\b(today|tomorrow|same.day|business days?|within \d+ (minutes|days))\b/i.test(all.replace("within 24 hours of delivery", ""))
      && !/\b(refund(ed)?|money back|reimburs|compensat|credit)\b/i.test(all.replace("No Refund Policy", "")), all.match(/refund|today|tomorrow|business day/gi));
    const cancelText = build("Cancelled").html.replace(/<[^>]+>/g, " ");
    check("C9 the Cancelled email says only that the order was cancelled and to contact us", /has been cancelled/.test(cancelText) && /please contact us/i.test(cancelText) && !/because|reason/i.test(cancelText));
    check("C10 the Delivered email repeats the No Refund Policy's 24-hour rule for damaged or incorrect items",
      /within 24 hours of delivery with clear photo or video evidence/.test(build("Delivered").html) && /No Refund Policy/.test(build("Delivered").html));
    check("C11 every email gives the approved support contacts", ["Processing", "Shipped", "Delivered", "Cancelled"].every((s) => build(s).html.includes("Neofragrances001@gmail.com") && build(s).html.includes("0505731824")));

    // ---------- R: the admin status route ----------
    const o1 = newOrder("Pending");
    let r = await setStatus(o1, "Processing");
    check("R1 Pending → Processing: 200, and exactly one Processing email to the order's customer",
      r.status === 200 && r.data.success === true && r.emails.length === 1 && r.emails[0].includes("Order status (Processing)") && r.emails[0].includes(users[CUST].email), { status: r.status, emails: r.emails.length });
    r = await setStatus(o1, "Processing");
    check("R2 setting the same status again → 200 and no email", r.status === 200 && r.emails.length === 0, { emails: r.emails.length });
    r = await setStatus(o1, "Shipped");
    const r3b = await setStatus(o1, "Delivered");
    check("R3 Processing → Shipped → Delivered: one email each, with the matching status",
      r.emails.length === 1 && r.emails[0].includes("(Shipped)") && r3b.emails.length === 1 && r3b.emails[0].includes("(Delivered)"), [r.emails.length, r3b.emails.length]);
    r = await setStatus(o1, "Shipped", NOTE);
    check("R4 a correction backwards (Delivered → Shipped, with a note) sends one email describing the new status, without the note",
      r.status === 200 && r.emails.length === 1 && r.emails[0].includes("(Shipped)") && !logLines.some((l) => l.includes("[DEV_EMAIL_LOG]") && l.includes(NOTE)), { status: r.status });
    const o2 = newOrder("Processing", CUST2);
    const restocks0 = fake.restocks;
    r = await setStatus(o2, "Cancelled", NOTE);
    check("R5 cancelling (with the required note): 200, stock restored, one Cancelled email to that order's customer, the note never in any email",
      r.status === 200 && fake.restocks === restocks0 + 1 && r.emails.length === 1 && r.emails[0].includes("(Cancelled)") && r.emails[0].includes(users[CUST2].email)
      && !emailLines().some((l) => l.includes(NOTE)), { status: r.status, emails: r.emails.length });
    const o3 = newOrder("Processing");
    r = await setStatus(o3, "Pending", NOTE);
    check("R6 a change back to Pending → 200 and no email (Pending has no email)", r.status === 200 && r.emails.length === 0, { status: r.status, emails: r.emails.length });
    r = await setStatus(o2, "Processing", NOTE);
    check("R7 a rejected change (a cancelled order is final) → 409 and no email", r.status === 409 && r.emails.length === 0, { status: r.status, emails: r.emails.length });
    const o4 = newOrder("Shipped");
    r = await setStatus(o4, "Cancelled", NOTE);
    check("R8 a disallowed cancellation (already shipped) → 409 and no email", r.status === 409 && r.emails.length === 0, { status: r.status });
    r = await setStatus(o4, "Refunded");
    const rNote = await setStatus(o4, "Delivered", 12345);
    check("R9 an invalid status or a non-text note → 400 and no email", r.status === 400 && rNote.status === 400 && r.emails.length === 0 && rNote.emails.length === 0, [r.status, rNote.status]);
    r = await setStatus(o4, "Delivered", undefined, custToken);
    const rNone = await setStatus(o4, "Delivered", undefined, null);
    check("R10 a customer (403) or no token (401) cannot change the status, and no email is sent", r.status === 403 && rNone.status === 401 && r.emails.length === 0 && rNone.emails.length === 0, [r.status, rNone.status]);
    r = await setStatus(999999, "Shipped");
    check("R11 an unknown order → 404 and no email", r.status === 404 && r.emails.length === 0, r.status);
    const o5 = newOrder("Pending");
    fake.failCommitFor = o5;
    const lookups0 = fake.lookups;
    r = await setStatus(o5, "Processing");
    fake.failCommitFor = null;
    check("R12 a failed commit → 500, the status is rolled back, and no email (and no lookup) happens",
      r.status === 500 && orders[o5].status === "Pending" && r.emails.length === 0 && fake.lookups === lookups0, { status: r.status, st: orders[o5].status });

    // ---------- F: failures and timing never affect the status change ----------
    const o6 = newOrder("Pending");
    fake.failLookup = true;
    const errBefore = logLines.length;
    r = await setStatus(o6, "Processing");
    fake.failLookup = false;
    const errLines = logLines.slice(errBefore).filter((l) => l.includes("Order status email failed"));
    check("F1 if the customer lookup fails, the status change still succeeds (200, committed) and the failure is logged with the order number",
      r.status === 200 && orders[o6].status === "Processing" && r.emails.length === 0 && errLines.length === 1 && errLines[0].includes(`#${o6}`), { status: r.status, errLines });
    check("F2 that log line names no email address", !errLines.some((l) => /@/.test(l)), errLines);
    const o7 = newOrder("Pending");
    fake.lookupDelayMs = 1500;
    const slow = await http_("PATCH", `/api/admin/orders/${o7}/status`, { token: adminToken, body: { status: "Processing" } });
    const answeredIn = slow.ms;
    await sleep(1800);
    fake.lookupDelayMs = 0;
    check("F3 the admin's answer does not wait for the email (a 1.5 s email step; answer well under 1 s), and the email still goes out",
      slow.status === 200 && answeredIn < 1000 && emailLines().some((l) => l.includes("(Processing)") && l.includes(users[CUST].email)), { status: slow.status, answeredIn });
    const o8 = newOrder("Pending", 424242); // user row missing
    r = await setStatus(o8, "Processing");
    check("F4 an order whose customer has no account row → 200 and no email, no crash", r.status === 200 && r.emails.length === 0, r.status);
    // Real SendGrid code path: key set at run time (FROM was set before load), the request is refused.
    process.env.SENDGRID_API_KEY = SENDGRID_KEY;
    const refused0 = net.refused.length, errBefore2 = logLines.length;
    const o9 = newOrder("Pending");
    r = await setStatus(o9, "Processing");
    delete process.env.SENDGRID_API_KEY;
    const sgErr = logLines.slice(errBefore2).filter((l) => l.includes("Order status email failed"));
    const sgCalls = net.refused.slice(refused0);
    check("F5 with SendGrid configured, exactly one request goes to SendGrid; when it fails the status change still succeeds and the failure is logged",
      r.status === 200 && orders[o9].status === "Processing" && sgCalls.length === 1 && sgCalls[0] === "https://api.sendgrid.com/v3/mail/send" && sgErr.length === 1, { status: r.status, sgCalls, sgErr });
    check("F6 the SendGrid key, the customer's address and the admin note never appear in any log line",
      !logLines.some((l) => l.includes(SENDGRID_KEY)) && !sgErr.some((l) => /@/.test(l)) && !logLines.some((l) => l.includes(NOTE)), { leaks: logLines.filter((l) => l.includes(SENDGRID_KEY) || l.includes(NOTE)).length });

    // ---------- H: history and hygiene ----------
    // Committed changes: R1, R3 (×2), R4, R5, R6, F1, F3, F4, F5 = 10. R2 (same status) and every refused change write nothing.
    check("H1 every committed change still writes its status-history row (10 committed changes)", fake.history.length === 10, fake.history.length);
    check("H2 no unexpected database statement", fake.unexpected.length === 0, fake.unexpected);
    check("H3 no other outbound request and no MX lookup", net.refused.length === 1 && net.mx === 0, net);
  } catch (err) {
    failed++;
    console.log("FAIL suite crashed:", err && (err.stack || err.message) || err);
  }
  console.log(`\n${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
})();
