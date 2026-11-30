// Brevo mailer unit tests (email provider migration, 2026-11-30).
//
// Exercises mailer.js directly: the request each of the four emails sends to the Brevo
// transactional email API, when settings are read, provider-error handling and redaction,
// timeouts, the local-only sandbox switch, DEV_EMAIL_LOG precedence, the startup notice, and
// that SendGrid is never used any more.
//
// NETWORK-FREE BY CONSTRUCTION: global fetch is replaced before mailer.js is loaded; every
// call is recorded and answered here, and any URL other than the Brevo send URL fails the run.
// dotenv is not loaded, no server is started and no database is used. No real email is sent.
//
// Run: node tests/brevo-mailer-tests.js
"use strict";
const path = require("path");
const fs = require("fs");
const SERVER = process.env.SERVER_DIR || path.join(__dirname, "..");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name}${detail === undefined ? "" : `  [${typeof detail === "string" ? detail : JSON.stringify(detail)}]`}`); }
}

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";
const KEY = "xkeysib-unit-test-key-0123456789abcdef";
const SENDER = "shop@example.invalid";
const TO = "customer@example.com";

// ---------- environment: only what these tests set ----------
const EMAIL_VARS = ["BREVO_API_KEY", "BREVO_SENDER_EMAIL", "BREVO_SANDBOX", "DEV_EMAIL_LOG", "NODE_ENV", "RENDER",
  "SENDGRID_API_KEY", "SENDGRID_FROM_EMAIL", "EMAIL_USER", "EMAIL_APP_PASSWORD"];
function setEnv(vars) {
  for (const k of EMAIL_VARS) delete process.env[k];
  Object.assign(process.env, vars);
}
setEnv({});

// ---------- fetch stub ----------
const calls = [];
const outbound = [];
let reply = () => new Response('{"messageId":"<unit@smtp-relay.example>"}', { status: 201 });
globalThis.fetch = async (url, init = {}) => {
  if (String(url) !== BREVO_URL) { outbound.push(String(url)); throw new Error("outbound fetch refused in tests"); }
  calls.push({ url: String(url), method: init.method, headers: { ...init.headers }, body: JSON.parse(init.body), signal: init.signal });
  return reply();
};

// ---------- console capture (DEV_EMAIL_LOG output) ----------
const logs = [];
const realLog = console.log;
const captureLog = on => { console.log = on ? (...a) => logs.push(a.map(String).join(" ")) : realLog; };

const mailer = require(path.join(SERVER, "mailer.js"));
const SAMPLE_ORDER = { to: TO, customerName: "Ama Kusi", orderId: 77, items: [{ name: "Oud Rose", qty: 2, price: 150 }], subtotal: 300, discount: 0, total: 300 };
const errorOf = async fn => { try { await fn(); return null; } catch (e) { return e; } };

(async () => {
  try {
    // ---------- 1. the four emails ----------
    setEnv({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER });
    calls.length = 0;
    await mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://shop.example.invalid/verify-email.html?token=abc" });
    await mailer.sendPasswordResetEmail({ to: TO, customerName: "Ama", resetUrl: "https://shop.example.invalid/reset-password.html?token=def" });
    await mailer.sendOrderConfirmation(SAMPLE_ORDER);
    const statusSent = await mailer.sendOrderStatusEmail({ to: TO, customerName: "Ama", orderId: 77, status: "Shipped", frontendUrl: "https://shop.example.invalid" });
    check("B1 each of the four emails sends exactly one request, to the Brevo send URL, as POST", calls.length === 4 && statusSent === true && calls.every(c => c.url === BREVO_URL && c.method === "POST"), calls.length);
    check("B2 the key travels only in the api-key header; JSON in and out; no Authorization header",
      calls.every(c => c.headers["api-key"] === KEY && c.headers["Content-Type"] === "application/json" && c.headers.Accept === "application/json" && !c.headers.Authorization));
    check("B3 the body has the Brevo shape: sender {name NeoFragrances, email}, one recipient, subject, htmlContent; nothing else",
      calls.every(c => JSON.stringify(Object.keys(c.body).sort()) === JSON.stringify(["htmlContent", "sender", "subject", "to"])
        && c.body.sender.name === "NeoFragrances" && c.body.sender.email === SENDER && c.body.to.length === 1 && c.body.to[0].email === TO
        && typeof c.body.subject === "string" && c.body.subject.length > 0 && typeof c.body.htmlContent === "string"), calls.map(c => Object.keys(c.body)));
    check("B4 subjects are unchanged from the SendGrid version",
      calls[0].body.subject === "Verify Your NeoFragrances Email" && calls[1].body.subject === "Reset Your NeoFragrances Password"
        && calls[2].body.subject === "Order Confirmation — #77" && calls[3].body.subject === "Your NeoFragrances order #77 is on its way", calls.map(c => c.body.subject));
    check("B5 the links reach the email body unchanged (verify 24 h, reset 1 h wording kept)",
      calls[0].body.htmlContent.includes("https://shop.example.invalid/verify-email.html?token=abc") && /24 hours/.test(calls[0].body.htmlContent)
        && calls[1].body.htmlContent.includes("https://shop.example.invalid/reset-password.html?token=def") && /1 hour/.test(calls[1].body.htmlContent));
    check("B6 every request carries a timeout signal", calls.every(c => c.signal && typeof c.signal.aborted === "boolean"));

    calls.length = 0;
    await mailer.sendVerificationEmail({ to: TO, customerName: "<script>alert(1)</script>", verifyUrl: "https://x.invalid/v?token=1&a=\"b\"" });
    check("B7 names and links are still HTML-escaped", calls.length === 1 && !calls[0].body.htmlContent.includes("<script>") && calls[0].body.htmlContent.includes("&lt;script&gt;") && calls[0].body.htmlContent.includes("&amp;a=&quot;b&quot;"));

    calls.length = 0;
    const pending = await mailer.sendOrderStatusEmail({ to: TO, customerName: "Ama", orderId: 77, status: "Pending", frontendUrl: "" });
    check("B8 a status with no email (Pending) sends nothing", pending === false && calls.length === 0);

    // ---------- 2. settings are read at send time ----------
    calls.length = 0;
    setEnv({ BREVO_API_KEY: "  " + KEY + "  ", BREVO_SENDER_EMAIL: " other@example.invalid " });
    await mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" });
    check("B9 key and sender are read when the email is sent (changed after load) and trimmed",
      calls.length === 1 && calls[0].headers["api-key"] === KEY && calls[0].body.sender.email === "other@example.invalid", calls[0] && { sender: calls[0].body.sender });

    // ---------- 3. missing settings ----------
    calls.length = 0;
    setEnv({ BREVO_SENDER_EMAIL: SENDER });
    let e = await errorOf(() => mailer.sendPasswordResetEmail({ to: TO, customerName: "Ama", resetUrl: "https://x.invalid/r" }));
    check("B10 no BREVO_API_KEY → throws 'BREVO_API_KEY is not configured', no request", e && /BREVO_API_KEY is not configured/.test(e.message) && calls.length === 0, e && e.message);
    setEnv({ BREVO_API_KEY: KEY });
    e = await errorOf(() => mailer.sendPasswordResetEmail({ to: TO, customerName: "Ama", resetUrl: "https://x.invalid/r" }));
    check("B11 no BREVO_SENDER_EMAIL → throws naming BREVO_SENDER_EMAIL, no request, key not in the message",
      e && /BREVO_SENDER_EMAIL is not configured/.test(e.message) && !e.message.includes(KEY) && calls.length === 0, e && e.message);
    setEnv({ SENDGRID_API_KEY: "SG.old-key", SENDGRID_FROM_EMAIL: "old@example.invalid", EMAIL_USER: "old@example.invalid", EMAIL_APP_PASSWORD: "app-pass" });
    e = await errorOf(() => mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" }));
    check("B12 retired SENDGRID_* / EMAIL_USER settings alone do not send anything (no fallback provider)", e && /BREVO_API_KEY/.test(e.message) && calls.length === 0 && outbound.length === 0, outbound);

    // ---------- 4. provider errors ----------
    setEnv({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER });
    reply = () => new Response(JSON.stringify({ code: "unauthorized", message: `Key ${KEY} not found for ${TO}` }), { status: 401 });
    e = await errorOf(() => mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" }));
    check("B13 a refused request throws 'Brevo API error (401): unauthorized: …'", e && /^Brevo API error \(401\): unauthorized: /.test(e.message), e && e.message);
    check("B14 the key and any email address in Brevo's error text are removed from the error message",
      e && !e.message.includes(KEY) && !e.message.includes(TO) && e.message.includes("[key]") && e.message.includes("[address]"), e && e.message);
    reply = () => new Response("<html>" + "x".repeat(5000) + "</html>", { status: 502 });
    e = await errorOf(() => mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" }));
    check("B15 a non-JSON error body is handled and shortened (status kept, message ≤ 240 chars)", e && /^Brevo API error \(502\)/.test(e.message) && e.message.length <= 240, e && e.message.length);
    reply = () => new Response(JSON.stringify({ code: "not_enough_credits", message: "Not enough credits" }), { status: 402 });
    e = await errorOf(() => mailer.sendOrderConfirmation(SAMPLE_ORDER));
    check("B16 an out-of-credits answer (402) is an error, not a silent success", e && /\(402\): not_enough_credits: Not enough credits/.test(e.message), e && e.message);
    reply = () => { const err = new Error("The operation was aborted due to timeout"); err.name = "TimeoutError"; throw err; };
    e = await errorOf(() => mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" }));
    check("B17 a timeout becomes 'Brevo API request timed out after 10 s'", e && e.message === "Brevo API request timed out after 10 s", e && e.message);
    reply = () => { throw new Error(`connect ECONNREFUSED while sending as ${KEY} to ${TO}`); };
    e = await errorOf(() => mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" }));
    check("B18 a network failure is reported without the key or the address", e && /^Brevo API request failed: /.test(e.message) && !e.message.includes(KEY) && !e.message.includes(TO), e && e.message);
    reply = () => new Response('{"messageId":"<unit@smtp-relay.example>"}', { status: 201 });

    // ---------- 5. sandbox (local only) ----------
    calls.length = 0;
    setEnv({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER, BREVO_SANDBOX: "true" });
    await mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" });
    setEnv({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER, BREVO_SANDBOX: "true", NODE_ENV: "production" });
    await mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" });
    setEnv({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER, BREVO_SANDBOX: "true", RENDER: "true" });
    await mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" });
    setEnv({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER, BREVO_SANDBOX: "1" });
    await mailer.sendVerificationEmail({ to: TO, customerName: "Ama", verifyUrl: "https://x.invalid/v" });
    check("B19 BREVO_SANDBOX=true outside production adds the X-Sib-Sandbox: drop header",
      calls[0] && JSON.stringify(calls[0].body.headers) === JSON.stringify({ "X-Sib-Sandbox": "drop" }), calls[0] && calls[0].body.headers);
    check("B20 sandbox is ignored with NODE_ENV=production, on Render, and for any value other than \"true\"",
      calls.length === 4 && [1, 2, 3].every(i => calls[i].body.headers === undefined), calls.map(c => c.body.headers));

    // ---------- 6. DEV_EMAIL_LOG precedence ----------
    calls.length = 0; logs.length = 0; captureLog(true);
    setEnv({ DEV_EMAIL_LOG: "true" });
    await mailer.sendPasswordResetEmail({ to: TO, customerName: "Ama", resetUrl: "https://x.invalid/r?token=log" });
    captureLog(false);
    check("B21 DEV_EMAIL_LOG=true and Brevo not configured → the link is printed locally, nothing is sent",
      calls.length === 0 && logs.some(l => l.includes("[DEV_EMAIL_LOG] Password reset") && l.includes("https://x.invalid/r?token=log")));
    logs.length = 0; captureLog(true);
    setEnv({ DEV_EMAIL_LOG: "true", BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER });
    await mailer.sendPasswordResetEmail({ to: TO, customerName: "Ama", resetUrl: "https://x.invalid/r" });
    captureLog(false);
    check("B22 DEV_EMAIL_LOG=true with Brevo configured → Brevo sends, nothing printed", calls.length === 1 && logs.length === 0);
    calls.length = 0; logs.length = 0; captureLog(true);
    setEnv({ DEV_EMAIL_LOG: "true", RENDER: "true", NODE_ENV: "production" });
    e = await errorOf(() => mailer.sendPasswordResetEmail({ to: TO, customerName: "Ama", resetUrl: "https://x.invalid/r?token=prod" }));
    captureLog(false);
    check("B23 in production DEV_EMAIL_LOG is ignored: no link printed, no request, the send fails as not configured",
      e && /BREVO_API_KEY is not configured/.test(e.message) && calls.length === 0 && !logs.some(l => l.includes("token=prod")));

    // ---------- 7. startup notice ----------
    const notice = vars => { setEnv(vars); return mailer.emailModeNotice(); };
    check("B24 startup notice: Brevo configured → none", notice({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER }) === null);
    check("B25 startup notice: Brevo missing → names BREVO_API_KEY and BREVO_SENDER_EMAIL", /Brevo is not configured \(BREVO_API_KEY and BREVO_SENDER_EMAIL\)/.test(notice({ NODE_ENV: "production" }) || ""));
    check("B26 startup notice: DEV_EMAIL_LOG on locally / ignored in production", /DEV_EMAIL_LOG is ON/.test(notice({ DEV_EMAIL_LOG: "true" }) || "") && /ignored in production/.test(notice({ DEV_EMAIL_LOG: "true", RENDER: "true" }) || ""));
    check("B27 startup notice: sandbox on locally / ignored in production",
      /BREVO_SANDBOX is ON/.test(notice({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER, BREVO_SANDBOX: "true" }) || "")
        && /BREVO_SANDBOX is set but ignored in production/.test(notice({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER, BREVO_SANDBOX: "true", NODE_ENV: "production" }) || ""));
    check("B28 no notice ever contains the key", [notice({ BREVO_API_KEY: KEY }), notice({ BREVO_API_KEY: KEY, BREVO_SENDER_EMAIL: SENDER, BREVO_SANDBOX: "true" })].every(n => !String(n).includes(KEY)));

    // ---------- 8. source hygiene ----------
    const src = fs.readFileSync(path.join(SERVER, "mailer.js"), "utf8");
    const code = src.split(/\r?\n/).filter(l => !/^\s*\/\//.test(l)).join("\n");
    check("B29 mailer.js code has no SendGrid reference and calls exactly one external URL (Brevo)",
      !/sendgrid/i.test(code) && (code.match(/https:\/\/api\.[a-z.]+/g) || []).every(u => u === "https://api.brevo.com"), code.match(/https:\/\/api\.[a-z.]+/g));
    check("B30 nothing but the Brevo send URL was ever requested", outbound.length === 0, outbound);
  } catch (err) {
    failed++;
    console.log = realLog;
    console.log("FAIL suite crashed:", err && (err.stack || err.message));
  }
  console.log = realLog;
  console.log(`\n${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
})();
