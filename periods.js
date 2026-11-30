// periods.js — Ghana calendar-day periods and previous-period comparisons for the admin
// dashboard and reports (Phase 2A, owner-approved 2026-11-24).
//
// Decisions (owner-approved):
//  - A period of N days is today plus the previous N-1 calendar days in Africa/Accra; the
//    previous period is the N days immediately before it. Boundaries are calculated HERE, in
//    Node, and passed to SQL as epoch seconds (created_at >= FROM_UNIXTIME(?)). Both sides of
//    that comparison are read in the same session time zone, so the result is the same
//    whatever the database or connection time zone is. No database or connection time-zone
//    setting is changed.
//  - Revenue keeps the existing definition: SUM(orders.total) for orders created in the
//    period whose CURRENT status is not 'Cancelled'. Refunds made outside the system are
//    not known here and are not excluded.
//  - Average order value is null when the period has no qualifying orders.
//  - Percent change is null (never a cap, never a minimum-order threshold) when the previous
//    value is 0 or missing, or when the previous period starts before that metric's data
//    begins ("partial" history). Each metric is judged against its own source:
//      revenue, orders, average order value -> `history`, from the first order (orders);
//      new customers -> `customer_history`, from the first customer registration
//      (users WHERE role = 'customer'; admin accounts are not counted as new customers).
//    The earliest row is a proxy for "data starts here": if old rows were removed, the check
//    errs towards no percent rather than a misleading one.
"use strict";

const BUSINESS_TZ = "Africa/Accra";
const PERIOD_DAYS = [7, 30, 90, 365];
const DAY_MS = 86400000;

// Calendar date [y, m, d] of an instant in Africa/Accra, independent of the host time zone.
function accraDate(ms) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(ms));
  const get = t => Number(parts.find(p => p.type === t).value);
  return [get("year"), get("month"), get("day")];
}

// Africa/Accra's offset from UTC at an instant, in ms (computed from the time-zone data, not assumed).
function accraOffsetMs(ms) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(ms));
  const g = t => Number(parts.find(p => p.type === t).value);
  return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(ms / 1000) * 1000;
}

// Epoch ms of 00:00 on an Accra calendar day (day overflow/underflow is normalised by Date.UTC).
function accraMidnight(y, m, d) {
  const guess = Date.UTC(y, m - 1, d);
  return guess - accraOffsetMs(guess);
}

// The ?days= value. Omitted -> { days: null } (callers keep their old behaviour).
// Anything other than exactly "7", "30", "90" or "365" -> { error }.
function parseDays(raw) {
  if (raw === undefined) return { days: null };
  if (typeof raw !== "string" || !PERIOD_DAYS.map(String).includes(raw)) {
    return { error: `days must be one of ${PERIOD_DAYS.join(", ")}.` };
  }
  return { days: Number(raw) };
}

// Current and previous periods for N days at instant nowMs. Ranges are [start, end).
function periodBounds(days, nowMs = Date.now()) {
  if (!PERIOD_DAYS.includes(days)) throw new Error(`unsupported period: ${days}`);
  const [y, m, d] = accraDate(nowMs);
  const end = accraMidnight(y, m, d + 1);
  const start = accraMidnight(y, m, d - (days - 1));
  const prevStart = accraMidnight(y, m, d - (2 * days - 1));
  return { days, timezone: BUSINESS_TZ, current: { start, end }, previous: { start: prevStart, end: start } };
}

const secs = ms => Math.floor(ms / 1000);
const round2 = v => Math.round(Number(v) * 100) / 100;
const round1 = v => Math.round(Number(v) * 10) / 10;

// Coverage of one data source, given its earliest row: "none" (no rows ever); "partial" (the
// previous period starts before the first row); "full" (rows cover the whole previous period).
function historyCoverage(firstMs, bounds) {
  if (firstMs === null || firstMs === undefined || !Number.isFinite(firstMs)) return "none";
  return firstMs > bounds.previous.start ? "partial" : "full";
}

// history: order history (revenue, orders, AOV); customerHistory: customer registrations (new customers).
function changeOf(cur, prev, history, customerHistory) {
  const one = (c, p, round, h) => ({
    difference: c === null || p === null ? null : round(c - p),
    percent: h === "full" && c !== null && p !== null && p > 0 ? round1(((c - p) / p) * 100) : null,
  });
  return {
    revenue: one(cur.revenue, prev.revenue, round2, history),
    orders: one(cur.orders, prev.orders, v => v, history),
    average_order_value: one(cur.average_order_value, prev.average_order_value, round2, history),
    new_customers: one(cur.new_customers, prev.new_customers, v => v, customerHistory),
  };
}

// One pass per table, current and previous side by side. `query(sql, params)` resolves to rows.
async function comparisonFigures(query, bounds) {
  const cs = secs(bounds.current.start), ce = secs(bounds.current.end), ps = secs(bounds.previous.start);
  const [o] = await query(
    `SELECT COALESCE(SUM(CASE WHEN created_at >= FROM_UNIXTIME(?) THEN total END), 0) AS cur_revenue,
            COALESCE(SUM(created_at >= FROM_UNIXTIME(?)), 0) AS cur_orders,
            COALESCE(SUM(CASE WHEN created_at < FROM_UNIXTIME(?) THEN total END), 0) AS prev_revenue,
            COALESCE(SUM(created_at < FROM_UNIXTIME(?)), 0) AS prev_orders
       FROM orders
      WHERE status <> 'Cancelled' AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?)`,
    [cs, cs, cs, cs, ps, ce]);
  const [u] = await query(
    `SELECT COALESCE(SUM(created_at >= FROM_UNIXTIME(?)), 0) AS cur_n,
            COALESCE(SUM(created_at < FROM_UNIXTIME(?)), 0) AS prev_n
       FROM users
      WHERE role = 'customer' AND created_at >= FROM_UNIXTIME(?) AND created_at < FROM_UNIXTIME(?)`,
    [cs, cs, ps, ce]);
  const [f] = await query(
    `SELECT (SELECT UNIX_TIMESTAMP(MIN(created_at)) FROM orders) AS first_order,
            (SELECT UNIX_TIMESTAMP(MIN(created_at)) FROM users WHERE role = 'customer') AS first_customer`);
  const toMs = v => (v === null || v === undefined ? null : Math.round(Number(v) * 1000));
  const firstMs = toMs(f.first_order), firstCustomerMs = toMs(f.first_customer);

  const fig = (revenue, orders, customers) => {
    const n = Number(orders) || 0;
    return { revenue: round2(revenue), orders: n, average_order_value: n ? round2(Number(revenue) / n) : null, new_customers: Number(customers) || 0 };
  };
  const current = fig(o.cur_revenue, o.cur_orders, u.cur_n);
  const previous = fig(o.prev_revenue, o.prev_orders, u.prev_n);
  const history = historyCoverage(firstMs, bounds);
  const customerHistory = historyCoverage(firstCustomerMs, bounds);
  const iso = ms => new Date(ms).toISOString();
  return {
    period: {
      days: bounds.days, timezone: bounds.timezone,
      current: { start: iso(bounds.current.start), end: iso(bounds.current.end) },
      previous: { start: iso(bounds.previous.start), end: iso(bounds.previous.end) },
      first_order_at: firstMs === null ? null : iso(firstMs),
      history,
      first_customer_at: firstCustomerMs === null ? null : iso(firstCustomerMs),
      customer_history: customerHistory,
    },
    current, previous, change: changeOf(current, previous, history, customerHistory),
  };
}

module.exports = { BUSINESS_TZ, PERIOD_DAYS, DAY_MS, accraDate, accraOffsetMs, accraMidnight, parseDays, periodBounds, historyCoverage, changeOf, comparisonFigures };
