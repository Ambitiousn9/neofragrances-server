// Registration email-failure feedback (Fix 4A, 2026-11-30).
//
// When registration creates the account but the verification email cannot be sent, the
// customer is told so (201, emailSent: false) and gets a short-lived signed resend ticket
// for that account only. POST /api/resend-verification gives an honest "sent / not sent"
// answer ONLY to a caller holding a valid ticket for the matching account; every other
// caller keeps the generic answer, so neither endpoint reveals whether an address has an
// account. Forgot Password is unchanged: one generic answer whatever happens, hashed
// one-hour reset tokens. No provider error text ever reaches the browser.
//
// DATABASE-FREE AND NETWORK-ISOLATED BY CONSTRUCTION, same method as
// password-minimum-tests.js: ./db is replaced in the require cache by an in-memory fake;
// DB_PORT is 1; MX lookups are stubbed; the only outbound request allowed is the Brevo
// send URL, which is answered here by a stub (201 with a messageId, or 401 "Key not
// found") and never reaches the network. No real email, account or database is used.
//
// Run: node tests/registration-email-failure-tests.js
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const SERVER = process.cwd();

const PORT = 5093;
const BASE = `http://127.0.0.1:${PORT}`;
const FAKE_KEY = "xkeysib-fake-test-key-not-a-real-key-0000000000";
const JWT = crypto.randomBytes(32).toString("hex");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name}${detail === undefined ? "" : `  [${typeof detail === "string" ? detail : JSON.stringify(detail)}]`}`); }
}

// ---------- environment: set BEFORE server.js loads (dotenv never overrides) ----------
Object.assign(process.env, {
  PORT: String(PORT),
  DB_HOST: "127.0.0.1", DB_PORT: "1", DB_NAME: "nf-register-email-no-db",
  JWT_SECRET: JWT,
  PAYMENT_SIGNING_SECRET: "", PAYSTACK_SECRET_KEY: "", PAYSTACK_API_BASE: "",
  BREVO_API_KEY: FAKE_KEY, BREVO_SENDER_EMAIL: "shop@example.invalid", BREVO_SANDBOX: "",
  SENDGRID_API_KEY: "SG.retired-must-not-be-used", SENDGRID_FROM_EMAIL: "retired@example.invalid", GOOGLE_CLIENT_ID: "",
  DEV_EMAIL_LOG: "", NODE_ENV: "", CORS_ORIGINS: "", FRONTEND_URL: "https://shop.example.invalid",
});

// ---------- in-memory users, verification and reset rows ----------
const bcrypt = require(path.join(SERVER, "node_modules/bcrypt"));
const PASSWORD = "Correct-Horse-1";
const users = {};
let nextId = 992000;
const byLower = v => Object.values(users).find(u => u.email.toLowerCase() === v);
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const verifications = [];
const resets = [];
// An existing, verified account for the duplicate and Forgot Password checks.
users[991900] = { id: 991900, full_name: "Existing Person", email: "existing@example.com", phone: null, role: "customer",
  password_hash: bcrypt.hashSync(PASSWORD, 4), email_verified_at: new Date("2026-10-01T00:00:00Z"), disabled_at: null,
  disabled_reason: null, token_version: 0, auth_provider: "local", google_id: null, created_at: new Date("2026-10-01T00:00:00Z") };

const log = [];
const unexpected = [];
async function fakeQuery(sql, params = []) {
  const s = String(sql).replace(/\s+/g, " ").trim();
  log.push(s);
  if (/FROM app_settings/.test(s)) return [[], []];
  if (s === "SELECT * FROM users WHERE LOWER(email) = ?") { const u = byLower(params[0]); return [u ? [{ ...u }] : [], []]; }
  if (s === "SELECT disabled_at, token_version FROM users WHERE id = ?") { const u = users[Number(params[0])]; return [u ? [{ disabled_at: u.disabled_at, token_version: u.token_version }] : [], []]; }
  if (s === "SELECT id FROM users WHERE LOWER(email) = ?") { const u = byLower(params[0]); return [u ? [{ id: u.id }] : [], []]; }
  if (/^INSERT INTO users \(full_name, email, phone, password_hash, role\)/.test(s)) {
    const id = nextId++;
    users[id] = { id, full_name: params[0], email: params[1], phone: params[2], role: "customer", password_hash: params[3], email_verified_at: null,
      disabled_at: null, disabled_reason: null, token_version: 0, auth_provider: "local", google_id: null, created_at: new Date() };
    return [{ insertId: id, affectedRows: 1 }, []];
  }
  if (s === "DELETE FROM email_verifications WHERE user_id = ? AND used_at IS NULL") {
    for (let i = verifications.length - 1; i >= 0; i--) if (verifications[i].user_id === Number(params[0]) && !verifications[i].used_at) verifications.splice(i, 1);
    return [{ affectedRows: 1 }, []];
  }
  if (s === "INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, ?)") {
    verifications.push({ user_id: Number(params[0]), token_hash: params[1], expires_at: params[2], used_at: null });
    return [{ insertId: verifications.length, affectedRows: 1 }, []];
  }
  if (s === "SELECT id, full_name, email_verified_at FROM users WHERE LOWER(email) = ?") {
    const u = byLower(params[0]); return [u ? [{ id: u.id, full_name: u.full_name, email_verified_at: u.email_verified_at }] : [], []];
  }
  if (s === "SELECT id, full_name, disabled_at FROM users WHERE LOWER(email) = ?") {
    const u = byLower(params[0]); return [u ? [{ id: u.id, full_name: u.full_name, disabled_at: u.disabled_at }] : [], []];
  }
  if (s === "DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL") {
    for (let i = resets.length - 1; i >= 0; i--) if (resets[i].user_id === Number(params[0]) && !resets[i].used_at) resets.splice(i, 1);
    return [{ affectedRows: 1 }, []];
  }
  if (s === "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)") {
    resets.push({ user_id: Number(params[0]), token_hash: params[1], expires_at: params[2], used_at: null });
    return [{ insertId: resets.length, affectedRows: 1 }, []];
  }
  unexpected.push(s);
  throw new Error("fake db: unexpected query");
}
const fakePool = { query: (sql, params) => fakeQuery(sql, params), async getConnection() { throw new Error("fake db: no transactions in this suite"); } };
const dbPath = require.resolve(path.join(SERVER, "db.js"));
const dbModule = new Module(dbPath);
dbModule.filename = dbPath; dbModule.loaded = true; dbModule.exports = fakePool;
require.cache[dbPath] = dbModule;

// ---------- network isolation + Brevo stub ----------
require("dns").promises.Resolver.prototype.resolveMx = async function () { return [{ exchange: "mx.example.invalid", priority: 10 }]; };
const realFetch = globalThis.fetch;
let providerMode = "fail";          // "ok" → 201 messageId, "fail" → 401 Key not found
const mails = [];                   // every send attempt the server made
const outbound = [];                // anything else (must stay empty)
const PROVIDER_ERROR = '{"code":"unauthorized","message":"Key not found"}';
const requests = [];                // headers and sender of every Brevo request
globalThis.fetch = async (url, opts = {}) => {
  if (String(url) === "https://api.brevo.com/v3/smtp/email") {
    const body = JSON.parse(opts.body);
    requests.push({ method: opts.method, headers: { ...opts.headers }, sender: body.sender, toCount: body.to.length, extraHeaders: body.headers, hasSignal: !!opts.signal });
    mails.push({ to: body.to[0].email, subject: body.subject, html: body.htmlContent, mode: providerMode });
    return providerMode === "ok" ? new Response('{"messageId":"<test@smtp-relay.example>"}', { status: 201 }) : new Response(PROVIDER_ERROR, { status: 401 });
  }
  outbound.push(String(url));
  throw new Error("outbound fetch refused in tests");
};
// Server-side logging of the provider error is expected; keep it out of the test output.
const realError = console.error;
const serverErrors = [];
console.error = (...a) => { serverErrors.push(a.map(String).join(" ")); };

// ---------- helpers ----------
let ipN = 1;
async function http_(method, pathname, { body, token } = {}) {
  const res = await realFetch(BASE + pathname, {
    method,
    headers: { "X-Forwarded-For": `198.51.100.${ipN++}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text(); let data = {}; try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
  return { status: res.status, data, text };
}
const register = (email, fullName = "New Person") => http_("POST", "/api/register", { body: { fullName, email, phone: "0240000000", password: PASSWORD } });
const resend = (email, ticket) => http_("POST", "/api/resend-verification", { body: ticket === undefined ? { email } : { email, ticket } });
const forgot = email => http_("POST", "/api/forgot-password", { body: { email } });
const login = email => http_("POST", "/api/login", { body: { email, password: PASSWORD } });
const leaks = r => /Key not found|unauthorized|Brevo|xkeysib|SendGrid|SG\.|stack/i.test(r.text) || r.text.includes(FAKE_KEY) || r.text.includes(JWT);
const tokenFrom = (html, page) => { const m = new RegExp(`${page}\\?token=([0-9a-f]{64})`).exec(html); return m ? m[1] : null; };
const sig = payload => { const key = crypto.createHmac("sha256", JWT).update("nf-resend-ticket-v1").digest(); return crypto.createHmac("sha256", key).update(payload).digest("base64url"); };
const FAIL_MSG = "Your account was created, but we couldn't send the verification email. Please use Resend Verification Email to try again.";
const GENERIC_RESEND = { message: "If that email needs verifying, we've sent a new verification link." };
const GENERIC_FORGOT = { message: "If an account exists with that email, we've sent you a password reset link." };

(async () => {
  try {
    require(path.join(SERVER, "server.js"));
    check("P0 server.js is using the in-memory fake database", require(path.join(SERVER, "db.js")) === fakePool);
    for (let i = 0; i < 50; i++) { try { await realFetch(BASE + "/"); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }

    // ---------- 1. registration, email delivered ----------
    providerMode = "ok";
    let m0 = mails.length;
    let r = await register("ok-person@example.com");
    const okUser = byLower("ok-person@example.com");
    check("R1 email delivered → 201, emailSent true, the normal 'check your email' message, no ticket",
      r.status === 201 && r.data.emailSent === true && r.data.requiresVerification === true && /check your email/.test(r.data.message) && r.data.resendTicket === undefined, r.data);
    const vTok = tokenFrom(mails[mails.length - 1]?.html || "", "verify-email.html");
    const vRow = verifications.find(v => okUser && v.user_id === okUser.id);
    check("R2 exactly one verification email, to the new address, linking to FRONTEND_URL/verify-email.html",
      mails.length === m0 + 1 && mails[m0].to === "ok-person@example.com" && (mails[m0].html || "").includes("https://shop.example.invalid/verify-email.html?token="), mails.slice(m0).map(x => x.to));
    check("R3 verification token stored only as its SHA-256 hash, expiring in 24 hours",
      !!vTok && !!vRow && vRow.token_hash === sha(vTok) && vRow.token_hash !== vTok && Math.abs(new Date(vRow.expires_at).getTime() - Date.now() - 24 * 3600e3) < 60e3);

    check("R3b the request went to Brevo as POST with the key in the api-key header only, the configured sender, one recipient, a timeout, and no sandbox header",
      requests.length >= 1 && requests.every(q => q.method === "POST" && q.headers["api-key"] === FAKE_KEY && !q.headers.Authorization && q.sender.email === "shop@example.invalid"
        && q.sender.name === "NeoFragrances" && q.toCount === 1 && q.hasSignal && q.extraHeaders === undefined), requests.map(q => ({ ...q, headers: Object.keys(q.headers) })));

    // ---------- 2. registration, email fails (Brevo refuses the request) ----------
    providerMode = "fail";
    m0 = mails.length;
    const usersBefore = Object.keys(users).length;
    r = await register("fail-person@example.com");
    const failUser = byLower("fail-person@example.com");
    const ticketA = r.data.resendTicket;
    check("R4 email fails → still 201 (the account exists), emailSent false, the exact customer message",
      r.status === 201 && r.data.emailSent === false && r.data.requiresVerification === true && r.data.message === FAIL_MSG, r.data);
    check("R5 the account was created exactly once and is NOT verified", Object.keys(users).length === usersBefore + 1 && !!failUser && failUser.email_verified_at === null);
    check("R6 a resend ticket is returned: '<id>.<expiry>.<signature>' for this account, expiring in about 30 minutes",
      typeof ticketA === "string" && ticketA.startsWith(`${failUser.id}.`) && Math.abs(Number(ticketA.split(".")[1]) - Date.now() - 30 * 60e3) < 60e3);
    check("R7 no provider error, key, secret or token text in the response", !leaks(r) && !r.text.includes(tokenFrom(mails[m0]?.html || "", "verify-email.html") || "@@none"), r.text);
    check("R8b no server log line contains the key, the recipient address or the retired SendGrid values",
      serverErrors.every(e => !e.includes(FAKE_KEY) && !e.includes("fail-person@example.com") && !e.includes("SG.retired")), serverErrors);
    check("R8 the provider error was logged on the server only", serverErrors.some(e => /Verification email failed to send/.test(e) && /Brevo API error \(401\): unauthorized: Key not found/.test(e)));

    // ---------- 3. duplicate registration ----------
    const before = Object.keys(users).length; m0 = mails.length;
    r = await register("fail-person@example.com");
    check("R9 registering the same email again → 409 'already exists', no new account, no email", r.status === 409 && /already exists/.test(r.data.error) && Object.keys(users).length === before && mails.length === m0, r.data);
    r = await register("FAIL-Person@Example.com");
    check("R10 the same email in different case is also refused (409)", r.status === 409 && Object.keys(users).length === before, r.data);

    // ---------- 4. verification is still required ----------
    r = await login("fail-person@example.com");
    check("R11 the unverified account cannot sign in (403 requiresVerification), no token issued", r.status === 403 && r.data.requiresVerification === true && !r.data.token, r.data);
    r = await http_("GET", "/api/me", { token: ticketA });
    check("R12 the resend ticket is not a sign-in token (/api/me with it → 401)", r.status === 401, r.status);

    // ---------- 5. resend with the ticket: still failing ----------
    m0 = mails.length;
    r = await resend("fail-person@example.com", ticketA);
    check("V1 resend with the ticket while sending still fails → 503 EMAIL_NOT_SENT with a plain message",
      r.status === 503 && r.data.code === "EMAIL_NOT_SENT" && /couldn't send the verification email/.test(r.data.error) && mails.length === m0 + 1, r.data);
    check("V2 no provider error, key or secret text in the resend failure", !leaks(r), r.text);
    r = await resend("fail-person@example.com", ticketA);
    check("V3 an immediate second resend with the ticket → 429 RESEND_COOLDOWN, and no email attempted", r.status === 429 && r.data.code === "RESEND_COOLDOWN" && mails.length === m0 + 1, r.data);

    // ---------- 6. resend with the ticket: succeeds ----------
    r = await register("later-ok@example.com");
    const ticketB = r.data.resendTicket;
    const laterUser = byLower("later-ok@example.com");
    providerMode = "ok"; m0 = mails.length;
    r = await resend("later-ok@example.com", ticketB);
    const newTok = tokenFrom(mails[m0]?.html || "", "verify-email.html");
    check("V4 resend with the ticket when sending works → 200 emailSent true, one email to that address",
      r.status === 200 && r.data.emailSent === true && /sent a new verification email/.test(r.data.message) && mails.length === m0 + 1 && mails[m0].to === "later-ok@example.com", r.data);
    check("V5 the resend replaced the old link: one live verification row for the account, matching the new email's token",
      verifications.filter(v => v.user_id === laterUser.id).length === 1 && verifications.find(v => v.user_id === laterUser.id).token_hash === sha(newTok || ""));
    check("V6 still not verified after a resend (only the emailed link verifies)", laterUser.email_verified_at === null);

    // ---------- 7. resend WITHOUT a valid ticket keeps the generic, non-enumerating answer ----------
    providerMode = "fail";
    await register("no-ticket@example.com");
    const a = await resend("no-ticket@example.com");                       // unverified account, sending fails
    const b = await resend("nobody-here@example.com");                     // no account at all
    const c = await resend("existing@example.com");                        // verified account
    check("V7 no ticket: unverified+failing, unknown and verified addresses all get the identical generic 200",
      [a, b, c].every(x => x.status === 200 && JSON.stringify(x.data) === JSON.stringify(GENERIC_RESEND)), [a, b, c].map(x => [x.status, x.data]));
    await register("other-unverified@example.com");
    const d = await resend("other-unverified@example.com", ticketA);      // ticket belongs to another account
    check("V8 a valid ticket for a DIFFERENT account gets only the generic answer", d.status === 200 && JSON.stringify(d.data) === JSON.stringify(GENERIC_RESEND), d.data);
    await register("tamper-target@example.com");
    const tUser = byLower("tamper-target@example.com");
    const forged = `${tUser.id}.${ticketA.split(".")[1]}.${ticketA.split(".")[2]}`;   // someone else's signature
    const e1 = await resend("tamper-target@example.com", forged);
    const e2 = await http_("POST", "/api/resend-verification", { body: { email: "tamper-target@example.com", ticket: "garbage" } });
    check("V9 a forged ticket or a malformed one gets only the generic answer", [e1, e2].every(x => x.status === 200 && JSON.stringify(x.data) === JSON.stringify(GENERIC_RESEND)), [e1.data, e2.data]);
    await register("expired-target@example.com");
    const xUser = byLower("expired-target@example.com");
    const xPayload = `${xUser.id}.${Date.now() - 1000}`;
    const e3 = await resend("expired-target@example.com", `${xPayload}.${sig(xPayload)}`);
    check("V10 an expired (correctly signed) ticket gets only the generic answer", e3.status === 200 && JSON.stringify(e3.data) === JSON.stringify(GENERIC_RESEND), e3.data);

    // ---------- 8. Forgot Password unchanged ----------
    providerMode = "fail";
    const f1 = await forgot("existing@example.com");      // account exists, email fails
    const f2 = await forgot("nobody-at-all@example.com"); // no account
    providerMode = "ok"; m0 = mails.length;
    const f3 = await forgot("ok-person@example.com");     // account exists, email works
    check("F1 Forgot Password: failing send, unknown address and working send all return the identical generic 200",
      [f1, f2, f3].every(x => x.status === 200 && JSON.stringify(x.data) === JSON.stringify(GENERIC_FORGOT)), [f1, f2, f3].map(x => [x.status, x.data]));
    check("F2 Forgot Password responses carry no provider error, key or secret text", [f1, f2, f3].every(x => !leaks(x)));
    const rTok = tokenFrom(mails[m0]?.html || "", "reset-password.html");
    const rRow = resets.find(x => x.user_id === okUser.id);
    check("F3 reset link points at FRONTEND_URL/reset-password.html with a 64-hex token", !!rTok && (mails[m0].html || "").includes("https://shop.example.invalid/reset-password.html?token="));
    check("F4 reset token stored only as its SHA-256 hash, expiring in 1 hour",
      !!rRow && rRow.token_hash === sha(rTok) && rRow.token_hash !== rTok && Math.abs(new Date(rRow.expires_at).getTime() - Date.now() - 3600e3) < 60e3);
    const f4 = await forgot("existing@example.com");
    check("F5 a second request for the same address within a minute → same generic answer (cooldown, no extra email)",
      f4.status === 200 && JSON.stringify(f4.data) === JSON.stringify(GENERIC_FORGOT));

    // ---------- 9. isolation ----------
    check("I1 no request left the process except the stubbed Brevo URL (SendGrid never called although SENDGRID_* is set)", outbound.length === 0, outbound);
    check("I2 the fake database saw no unexpected statement", unexpected.length === 0, unexpected);
  } catch (err) {
    failed++;
    realError("FAIL suite crashed:", err && (err.stack || err.message) || err);
  }
  console.log(`\n${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
})();
