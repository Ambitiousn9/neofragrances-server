// mailer.js — sends verification, password-reset, order confirmation and order status emails
// through the Brevo transactional email HTTP API (2026-11-30; replaces SendGrid, which never
// delivered an email for this project and is no longer used anywhere).
//
//   BREVO_API_KEY       the Brevo API key (sent only in the "api-key" header, never logged)
//   BREVO_SENDER_EMAIL  the From address; it must be a sender verified in the Brevo account
//   BREVO_SANDBOX=true  local testing only: Brevo validates the request but delivers nothing
//                       (X-Sib-Sandbox: drop). Ignored when NODE_ENV=production or on Render.
//
// Both settings are read when each email is sent, not when this file loads. There is one
// provider and no fallback. Without domain authentication (SPF/DKIM for a domain you own) mail
// from a free-mail sender address is more likely to land in spam.
//
// No npm dependency: it uses the global fetch(), like the Paystack calls in server.js.

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const FROM_NAME = "NeoFragrances";
const SEND_TIMEOUT_MS = 10000;

const envValue = name => (typeof process.env[name] === "string" ? process.env[name].trim() : "");

// Escapes user-controlled values (names, product names, links) before
// they are interpolated into email HTML.
function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------- Local development email log (DEV_EMAIL_LOG) ----------
   For local development without Brevo: when DEV_EMAIL_LOG=true, emails are
   printed to this server's console instead of being sent, so verification and
   password-reset links can be followed locally. Links are never returned to the
   browser. It can never activate in production: it is ignored when
   NODE_ENV=production or on Render (which sets RENDER=true), and it only takes
   over when Brevo is not configured. */
function isProduction() {
  return process.env.NODE_ENV === "production" || !!process.env.RENDER;
}

function devEmailLogRequested() {
  return process.env.DEV_EMAIL_LOG === "true";
}

function devEmailLogEnabled() {
  if (!devEmailLogRequested()) return false;
  if (isProduction()) return false;
  return true;
}

function brevoConfigured() {
  return !!(envValue("BREVO_API_KEY") && envValue("BREVO_SENDER_EMAIL"));
}

function brevoSandboxRequested() {
  return process.env.BREVO_SANDBOX === "true";
}

function brevoSandboxEnabled() {
  return brevoSandboxRequested() && !isProduction();
}

function shouldLogInsteadOfSend() {
  return devEmailLogEnabled() && !brevoConfigured();
}

function logDevEmail(kind, to, lines) {
  console.log(`\n[DEV_EMAIL_LOG] ${kind} email for ${to} (not sent — local development)\n  ${lines.join("\n  ")}\n`);
}

// One-line startup notice so it's obvious which email mode is active.
function emailModeNotice() {
  if (devEmailLogRequested() && !devEmailLogEnabled()) return "DEV_EMAIL_LOG is set but ignored in production.";
  if (shouldLogInsteadOfSend()) return "DEV_EMAIL_LOG is ON: verification/reset links are printed to this console, not emailed.";
  if (!brevoConfigured()) return "Brevo is not configured (BREVO_API_KEY and BREVO_SENDER_EMAIL): emails will not be sent.";
  if (brevoSandboxRequested() && !brevoSandboxEnabled()) return "BREVO_SANDBOX is set but ignored in production.";
  if (brevoSandboxEnabled()) return "BREVO_SANDBOX is ON: Brevo checks each email but delivers nothing.";
  return null;
}

// Brevo's error text is logged on the server only. Anything shaped like an email address or
// the key is removed first, and the text is shortened, so a log line never carries either.
function safeProviderText(value, key) {
  let text = String(value || "");
  if (key) text = text.split(key).join("[key]");
  return text.replace(/[^\s"'<>@,;:]+@[^\s"'<>@,;:]+/g, "[address]").replace(/\s+/g, " ").trim().slice(0, 200);
}

async function sendViaBrevo({ to, subject, html }) {
  const key = envValue("BREVO_API_KEY");
  const sender = envValue("BREVO_SENDER_EMAIL");
  if (!key) throw new Error("BREVO_API_KEY is not configured.");
  if (!sender) throw new Error("BREVO_SENDER_EMAIL is not configured: set it to a sender verified in Brevo.");

  const payload = {
    sender: { name: FROM_NAME, email: sender },
    to: [{ email: to }],
    subject,
    htmlContent: html,
  };
  if (brevoSandboxEnabled()) payload.headers = { "X-Sib-Sandbox": "drop" };

  let res;
  try {
    res = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new Error(timedOut ? `Brevo API request timed out after ${SEND_TIMEOUT_MS / 1000} s` : `Brevo API request failed: ${safeProviderText(err && err.message, key)}`);
  }

  // Brevo answers 201 with {"messageId": ...} on success; an error carries {"code", "message"}.
  const bodyText = await res.text().catch(() => "");
  if (!res.ok) {
    let code = "", message = "";
    try { const parsed = JSON.parse(bodyText); code = parsed.code || ""; message = parsed.message || ""; } catch (e) { message = bodyText; }
    const detail = [safeProviderText(code, key), safeProviderText(message, key)].filter(Boolean).join(": ");
    throw new Error(`Brevo API error (${res.status})${detail ? `: ${detail}` : ""}`);
  }
}

// Formats an amount in Ghana cedis for emails, e.g. GH₵1,250.00
const ghs = amount => `GH₵${Number(amount).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Product-only payments: the delivery fee is agreed with the customer after the order and is
// never part of the online payment. deliveryChargedOnline is > 0 only for a payment started
// before that change, which did include a flat delivery charge.
const DELIVERY_SEPARATE_TEXT = "This payment covers your products only. Delivery is not included: our team will contact you to agree the delivery fee for your location before delivery is arranged.";

async function sendOrderConfirmation({ to, customerName, orderId, items, subtotal, discount, deliveryChargedOnline = 0, total }) {
  const legacyDelivery = Number(deliveryChargedOnline) > 0;
  if (shouldLogInsteadOfSend()) {
    logDevEmail("Order confirmation", to, [`Order #${orderId}`, ...items.map(i => `${i.qty} × ${i.name}`), `Total paid: ${ghs(total)}`,
      legacyDelivery ? `Delivery (included): ${ghs(deliveryChargedOnline)}` : DELIVERY_SEPARATE_TEXT]);
    return;
  }
  const itemRows = items.map(item => `
    <tr>
      <td style="padding:10px 0; border-bottom:1px solid #E4DAD0;">${escapeHtml(item.name)} &times; ${escapeHtml(item.qty)}</td>
      <td style="padding:10px 0; border-bottom:1px solid #E4DAD0; text-align:right;">${ghs(item.price * item.qty)}</td>
    </tr>`).join("");

  const html = `
  <div style="font-family: Arial, sans-serif; max-width:520px; margin:0 auto; color:#2B1B2E;">
    <div style="background:#2B1B2E; padding:24px; text-align:center;">
      <span style="font-size:22px; font-weight:bold; color:#fff;">Neo<span style="color:#B8935F;">Fragrances</span></span>
    </div>
    <div style="padding:30px 24px;">
      <h2 style="margin-top:0;">Thank you, ${escapeHtml(customerName)}!</h2>
      <p style="color:#5C4A5E;">Your order has been confirmed and is now being processed.</p>
      <p style="font-weight:bold; margin-top:20px;">Order #${escapeHtml(orderId)}</p>
      <table style="width:100%; border-collapse:collapse; margin-top:10px;">
        ${itemRows}
      </table>
      <table style="width:100%; padding-top:16px; font-size:14px; color:#5C4A5E;">
        ${subtotal !== undefined ? `<tr><td style="padding:3px 0;">Subtotal</td><td style="padding:3px 0; text-align:right;">${ghs(subtotal)}</td></tr>` : ""}
        ${discount ? `<tr><td style="padding:3px 0;">Discount</td><td style="padding:3px 0; text-align:right;">−${ghs(discount)}</td></tr>` : ""}
        ${legacyDelivery ? `<tr><td style="padding:3px 0;">Delivery</td><td style="padding:3px 0; text-align:right;">${ghs(deliveryChargedOnline)}</td></tr>` : ""}
        <tr>
          <td style="font-weight:bold; font-size:16px; color:#2B1B2E; padding-top:8px;">Total paid</td>
          <td style="font-weight:bold; font-size:16px; color:#2B1B2E; padding-top:8px; text-align:right;">${ghs(total)}</td>
        </tr>
      </table>
      ${legacyDelivery ? "" : `<p style="color:#2B1B2E; background:#FAF6F0; border-left:3px solid #B8935F; padding:12px 14px; margin-top:22px; font-size:14px;">${DELIVERY_SEPARATE_TEXT}</p>`}
      <p style="color:#5C4A5E; margin-top:30px; font-size:13px;">You can track this order anytime from your account under "My Orders."</p>
    </div>
    <div style="background:#FAF6F0; padding:16px; text-align:center; font-size:12px; color:#5C4A5E;">
      &copy; 2026 NeoFragrances. All rights reserved.
    </div>
  </div>`;

  await sendViaBrevo({
    to,
    subject: `Order Confirmation — #${orderId}`,
    html,
  });
}

/**
 * Sends the password-reset email. The reset link is only ever sent here —
 * it is never returned in an API response or rendered in the frontend.
 */
async function sendPasswordResetEmail({ to, customerName, resetUrl }) {
  if (shouldLogInsteadOfSend()) {
    logDevEmail("Password reset", to, [`Reset link (valid 1 hour): ${resetUrl}`]);
    return;
  }
  const html = `
  <div style="font-family: Arial, sans-serif; max-width:520px; margin:0 auto; color:#2B1B2E;">
    <div style="background:#2B1B2E; padding:24px; text-align:center;">
      <span style="font-size:22px; font-weight:bold; color:#fff;">Neo<span style="color:#B8935F;">Fragrances</span></span>
    </div>
    <div style="padding:32px 28px;">
      <h2 style="margin-top:0; font-family: Georgia, serif;">Reset Your Password</h2>
      <p style="color:#5C4A5E; line-height:1.6;">
        Hi ${escapeHtml(customerName || "there")}, we received a request to reset the password for your NeoFragrances
        account. Click the button below to choose a new password. This link will expire in
        <strong>1 hour</strong>.
      </p>
      <div style="text-align:center; margin:32px 0;">
        <a href="${escapeHtml(resetUrl)}"
           style="background:#6B2737; color:#ffffff; text-decoration:none; font-weight:bold; font-size:15px; padding:14px 34px; border-radius:6px; display:inline-block;">
          Reset Password
        </a>
      </div>
      <p style="color:#5C4A5E; font-size:13px; line-height:1.6;">
        If the button above doesn't work, copy and paste this link into your browser:<br>
        <a href="${escapeHtml(resetUrl)}" style="color:#6B2737; word-break:break-all;">${escapeHtml(resetUrl)}</a>
      </p>
      <p style="color:#5C4A5E; font-size:13px; margin-top:28px; padding-top:20px; border-top:1px solid #E4DAD0;">
        If you didn't request a password reset, you can safely ignore this email — your password will
        remain unchanged.
      </p>
    </div>
    <div style="background:#FAF6F0; padding:16px; text-align:center; font-size:12px; color:#5C4A5E;">
      &copy; 2026 NeoFragrances. All rights reserved.
    </div>
  </div>`;

  await sendViaBrevo({
    to,
    subject: "Reset Your NeoFragrances Password",
    html,
  });
}

/**
 * Sends the "verify your email" link shown right after registration.
 * Like the password-reset email, the link is only ever sent here — never
 * returned in an API response or rendered on screen.
 */
async function sendVerificationEmail({ to, customerName, verifyUrl }) {
  if (shouldLogInsteadOfSend()) {
    logDevEmail("Email verification", to, [`Verification link (valid 24 hours): ${verifyUrl}`]);
    return;
  }
  const html = `
  <div style="font-family: Arial, sans-serif; max-width:520px; margin:0 auto; color:#2B1B2E;">
    <div style="background:#2B1B2E; padding:24px; text-align:center;">
      <span style="font-size:22px; font-weight:bold; color:#fff;">Neo<span style="color:#B8935F;">Fragrances</span></span>
    </div>
    <div style="padding:32px 28px;">
      <h2 style="margin-top:0; font-family: Georgia, serif;">Verify Your Email</h2>
      <p style="color:#5C4A5E; line-height:1.6;">
        Hi ${escapeHtml(customerName || "there")}, thanks for creating a NeoFragrances account! Please confirm this is your
        email address by clicking the button below. This link will expire in <strong>24 hours</strong>.
      </p>
      <div style="text-align:center; margin:32px 0;">
        <a href="${escapeHtml(verifyUrl)}"
           style="background:#6B2737; color:#ffffff; text-decoration:none; font-weight:bold; font-size:15px; padding:14px 34px; border-radius:6px; display:inline-block;">
          Verify Email
        </a>
      </div>
      <p style="color:#5C4A5E; font-size:13px; line-height:1.6;">
        If the button above doesn't work, copy and paste this link into your browser:<br>
        <a href="${escapeHtml(verifyUrl)}" style="color:#6B2737; word-break:break-all;">${escapeHtml(verifyUrl)}</a>
      </p>
      <p style="color:#5C4A5E; font-size:13px; margin-top:28px; padding-top:20px; border-top:1px solid #E4DAD0;">
        If you didn't create a NeoFragrances account, you can safely ignore this email.
      </p>
    </div>
    <div style="background:#FAF6F0; padding:16px; text-align:center; font-size:12px; color:#5C4A5E;">
      &copy; 2026 NeoFragrances. All rights reserved.
    </div>
  </div>`;

  await sendViaBrevo({
    to,
    subject: "Verify Your NeoFragrances Email",
    html,
  });
}

/* ---------- Order status emails (storefront roadmap R7) ----------
   Sent when an admin changes an order's status. Only the statuses listed here send an email
   ("Pending" is the starting state and never does). The wording makes no delivery-time, refund or
   remedy promises: it repeats only what the owner-approved Shipping & Delivery and No Refund
   policies already say. The admin's status note is internal and is never included. */
const SUPPORT_EMAIL = "Neofragrances001@gmail.com";
const SUPPORT_PHONE = "0505731824";

const ORDER_STATUS_EMAILS = {
  Processing: {
    subject: "is being prepared",
    heading: "Your order is being prepared",
    body: "We have started preparing your order. Our team will contact you to agree the delivery fee for your location before delivery is arranged, if we have not done so already.",
  },
  Shipped: {
    subject: "is on its way",
    heading: "Your order is on its way",
    body: "Your order has been sent out for delivery. Our rider or courier will call you before delivery, so please keep your phone nearby.",
  },
  Delivered: {
    subject: "has been delivered",
    heading: "Your order has been delivered",
    body: "Your order has been marked as delivered. If an item is damaged or incorrect, please report it within 24 hours of delivery with clear photo or video evidence, as explained in our No Refund Policy.",
  },
  Cancelled: {
    subject: "has been cancelled",
    heading: "Your order has been cancelled",
    body: "Your order has been cancelled. If you have any questions about this, please contact us.",
  },
};

const ORDER_STATUS_EMAIL_STATUSES = Object.freeze(Object.keys(ORDER_STATUS_EMAILS));

// Builds the email for one status change. Returns null for a status that sends no email.
// Pure (no I/O), so the wording and escaping can be tested directly.
function orderStatusEmailContent({ customerName, orderId, status, frontendUrl }) {
  const copy = Object.prototype.hasOwnProperty.call(ORDER_STATUS_EMAILS, status) ? ORDER_STATUS_EMAILS[status] : null;
  if (!copy) return null;
  const base = String(frontendUrl || "").replace(/\/+$/, "");
  const trackUrl = base ? `${base}/track-order.html` : "";
  const ordersUrl = base ? `${base}/my-account.html#orders` : "";
  const name = String(customerName || "").trim() || "there";
  const subject = `Your NeoFragrances order #${orderId} ${copy.subject}`;
  const links = base
    ? `<p style="color:#5C4A5E; margin-top:22px; font-size:14px;">You can check your order at any time under
        <a href="${escapeHtml(ordersUrl)}" style="color:#6B2737;">My Orders</a> or on the
        <a href="${escapeHtml(trackUrl)}" style="color:#6B2737;">Track Order</a> page.</p>`
    : `<p style="color:#5C4A5E; margin-top:22px; font-size:14px;">You can check your order at any time under "My Orders" in your account.</p>`;
  const html = `
  <div style="font-family: Arial, sans-serif; max-width:520px; margin:0 auto; color:#2B1B2E;">
    <div style="background:#2B1B2E; padding:24px; text-align:center;">
      <span style="font-size:22px; font-weight:bold; color:#fff;">Neo<span style="color:#B8935F;">Fragrances</span></span>
    </div>
    <div style="padding:30px 24px;">
      <h2 style="margin-top:0;">${escapeHtml(copy.heading)}</h2>
      <p style="color:#5C4A5E;">Hello ${escapeHtml(name)},</p>
      <p style="color:#5C4A5E;">${escapeHtml(copy.body)}</p>
      <p style="font-weight:bold; margin-top:20px;">Order #${escapeHtml(orderId)} &middot; ${escapeHtml(status)}</p>
      ${links}
      <p style="color:#5C4A5E; margin-top:22px; font-size:13px;">Questions? Contact us at
        <a href="mailto:${SUPPORT_EMAIL}" style="color:#6B2737;">${SUPPORT_EMAIL}</a> or call / WhatsApp ${SUPPORT_PHONE}.</p>
    </div>
    <div style="background:#FAF6F0; padding:16px; text-align:center; font-size:12px; color:#5C4A5E;">
      &copy; 2026 NeoFragrances. All rights reserved.
    </div>
  </div>`;
  const lines = [`Order #${orderId}: ${status}`, copy.body, ...(base ? [`Track: ${trackUrl}`, `My Orders: ${ordersUrl}`] : [])];
  return { subject, html, lines };
}

async function sendOrderStatusEmail({ to, customerName, orderId, status, frontendUrl }) {
  const content = orderStatusEmailContent({ customerName, orderId, status, frontendUrl });
  if (!content) return false;
  if (shouldLogInsteadOfSend()) {
    logDevEmail(`Order status (${status})`, to, content.lines);
    return true;
  }
  await sendViaBrevo({ to, subject: content.subject, html: content.html });
  return true;
}

module.exports = { sendOrderConfirmation, sendOrderStatusEmail, orderStatusEmailContent, ORDER_STATUS_EMAIL_STATUSES, sendPasswordResetEmail, sendVerificationEmail, emailModeNotice };
