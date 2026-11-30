// Phase 2A (2026-11-24): unit tests for periods.js — Ghana calendar-day periods, ?days
// validation, history coverage and change rules. DATABASE-FREE: no server, no pool, no .env.
// comparisonFigures() is exercised with a fake query function that records its SQL/params.
//
// Run: node tests/periods-unit-tests.js
"use strict";
const path = require("path");
const { execFileSync } = require("child_process");
const P = require(path.join(__dirname, "..", "periods"));

let passed = 0, failed = 0;
const check = (n, ok, x) => { if (ok) passed++; else failed++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${!ok && x !== undefined ? "  [" + String(typeof x === "string" ? x : JSON.stringify(x)).slice(0, 300) + "]" : ""}`); };
const iso = ms => new Date(ms).toISOString();

// ---------- D: ?days validation ----------
check("D1 omitted -> null (callers keep their old behaviour)", P.parseDays(undefined).days === null && !P.parseDays(undefined).error);
check("D2 exactly 7, 30, 90, 365 are accepted", ["7", "30", "90", "365"].every(v => P.parseDays(v).days === Number(v)));
const bad = ["", "0", "1", "13", "31", "030", "7.0", "+7", "-7", " 7", "7 ", "abc", "30abc", "1e3", "Infinity", "NaN", "3650"];
check(`D3 everything else is an error (${bad.length} strings)`, bad.every(v => typeof P.parseDays(v).error === "string" && P.parseDays(v).days === undefined), bad.filter(v => !P.parseDays(v).error));
check("D4 repeated ?days=7&days=30 (an array) and objects are errors", !!P.parseDays(["7", "30"]).error && !!P.parseDays({ a: 1 }).error && !!P.parseDays(7).error);

// ---------- B: boundaries ----------
const now = Date.UTC(2026, 10, 24, 13, 45, 7); // 24 Nov 2026 13:45:07 in Accra (UTC+0)
const b7 = P.periodBounds(7, now), b30 = P.periodBounds(30, now);
check("B1 7 days on 24 Nov: current 18-24 Nov, previous 11-17 Nov, both [start, end)",
  iso(b7.current.start) === "2026-11-18T00:00:00.000Z" && iso(b7.current.end) === "2026-11-25T00:00:00.000Z"
  && iso(b7.previous.start) === "2026-11-11T00:00:00.000Z" && iso(b7.previous.end) === "2026-11-18T00:00:00.000Z", b7);
check("B2 30 days on 24 Nov: current 26 Oct-24 Nov, previous 26 Sep-25 Oct",
  iso(b30.current.start) === "2026-10-26T00:00:00.000Z" && iso(b30.previous.start) === "2026-09-26T00:00:00.000Z" && b30.previous.end === b30.current.start);
const allSizes = P.PERIOD_DAYS.every(d => { const b = P.periodBounds(d, now); return b.current.end - b.current.start === d * P.DAY_MS && b.previous.end - b.previous.start === d * P.DAY_MS && b.previous.end === b.current.start; });
check("B3 every period is exactly N whole days and the previous period ends where the current one starts", allSizes);
const first = Date.UTC(2026, 10, 24, 0, 0, 0), last = Date.UTC(2026, 10, 24, 23, 59, 59, 999), next = Date.UTC(2026, 10, 25);
check("B4 00:00:00 and 23:59:59.999 on the same Accra day give identical bounds; 00:00 next day moves them by one day",
  JSON.stringify(P.periodBounds(7, first)) === JSON.stringify(P.periodBounds(7, last)) && P.periodBounds(7, next).current.start - b7.current.start === P.DAY_MS);
const y = P.periodBounds(365, Date.UTC(2028, 1, 29, 12));
check("B5 365 days across a leap day (29 Feb 2028): starts 2 Mar 2027, previous starts 2 Mar 2026 (365 days earlier)",
  iso(y.current.start) === "2027-03-02T00:00:00.000Z" && iso(y.previous.start) === "2026-03-02T00:00:00.000Z" && y.current.start - y.previous.start === 365 * P.DAY_MS, [iso(y.current.start), iso(y.previous.start)]);
check("B6 month and year roll-over: 7 days on 3 Jan 2027 starts 28 Dec 2026", iso(P.periodBounds(7, Date.UTC(2027, 0, 3, 8)).current.start) === "2026-12-28T00:00:00.000Z");
check("B7 Africa/Accra is UTC+0 in the time-zone data (no daylight saving) in Jan and Jul", P.accraOffsetMs(Date.UTC(2026, 0, 15)) === 0 && P.accraOffsetMs(Date.UTC(2026, 6, 15)) === 0);
check("B8 unsupported sizes are refused by periodBounds", (() => { try { P.periodBounds(13, now); return false; } catch (e) { return true; } })());

// The host time zone must not matter: run the same calculation in child processes with TZ set.
const script = `const P=require(${JSON.stringify(path.join(__dirname, "..", "periods"))});process.stdout.write(JSON.stringify([7,30,90,365].map(d=>P.periodBounds(d,${now}))))`;
const outs = ["UTC", "America/Los_Angeles", "Asia/Kolkata", "Pacific/Kiritimati"].map(tz => execFileSync(process.execPath, ["-e", script], { env: { ...process.env, TZ: tz } }).toString());
check("B9 identical bounds with the host clock in UTC, UTC-8, UTC+5:30 and UTC+14", outs.every(o => o === outs[0]) && outs[0] === JSON.stringify(P.PERIOD_DAYS.map(d => P.periodBounds(d, now))));

// ---------- H: history coverage ----------
check("H1 no orders ever -> none", P.historyCoverage(null, b7) === "none");
check("H2 first order inside the previous period (after its start) -> partial", P.historyCoverage(b7.previous.start + 1000, b7) === "partial");
check("H3 first order inside the current period -> partial", P.historyCoverage(b7.current.start + 1000, b7) === "partial");
check("H4 first order exactly at, or before, the previous period's start -> full", P.historyCoverage(b7.previous.start, b7) === "full" && P.historyCoverage(b7.previous.start - 1, b7) === "full");

// ---------- C: change rules ----------
const f = (revenue, orders, aov, nc) => ({ revenue, orders, average_order_value: aov, new_customers: nc });
let c = P.changeOf(f(150, 3, 50, 2), f(100, 2, 50, 4), "full", "full");
check("C1 normal case: differences and one-decimal percents", c.revenue.difference === 50 && c.revenue.percent === 50 && c.orders.difference === 1 && c.orders.percent === 50 && c.average_order_value.percent === 0 && c.new_customers.percent === -50, c);
c = P.changeOf(f(500, 2, 250, 1), f(0, 0, null, 0), "full", "full");
check("C2 previous value 0 -> difference shown, percent null (never Infinity); AOV change null when either AOV is null",
  c.revenue.difference === 500 && c.revenue.percent === null && c.orders.percent === null && c.average_order_value.difference === null && c.average_order_value.percent === null, c);
c = P.changeOf(f(0, 0, null, 0), f(0, 0, null, 0), "full", "full");
check("C3 no orders in either period -> zero differences, null percents, null AOV change", c.revenue.difference === 0 && c.revenue.percent === null && c.orders.difference === 0 && c.average_order_value.difference === null, c);
c = P.changeOf(f(5100, 51, 100, 0), f(100, 1, 100, 0), "full", "full");
check("C4 no cap and no minimum-order threshold: +5000% is reported as 5000", c.revenue.percent === 5000 && c.orders.percent === 5000, c);
c = P.changeOf(f(150, 3, 50, 2), f(100, 2, 50, 1), "partial", "partial");
check("C5 partial or no history -> percents null (differences still exact)", c.revenue.percent === null && c.revenue.difference === 50 && P.changeOf(f(1, 1, 1, 1), f(1, 1, 1, 1), "none", "none").orders.percent === null && P.changeOf(f(1, 1, 1, 1), f(1, 1, 1, 1), "none", "none").new_customers.percent === null);
c = P.changeOf(f(10.1, 1, 10.1, 0), f(20.2, 1, 20.2, 0), "full", "full");
check("C6 money rounding to 2 decimals, percents to 1 decimal", c.revenue.difference === -10.1 && c.revenue.percent === -50, c);

c = P.changeOf(f(150, 3, 50, 6), f(100, 2, 50, 4), "partial", "full");
check("C7 order history gates revenue/orders/AOV only; customer history gates new customers only (partial orders + full customers)",
  c.revenue.percent === null && c.orders.percent === null && c.average_order_value.percent === null && c.new_customers.percent === 50, c);
c = P.changeOf(f(150, 3, 50, 6), f(100, 2, 50, 4), "full", "partial");
check("C8 ...and the reverse (full orders + partial customers)", c.revenue.percent === 50 && c.orders.percent === 50 && c.new_customers.percent === null && c.new_customers.difference === 2, c);

// ---------- Q: comparisonFigures with a fake database ----------
(async () => {
  const calls = [];
  const fake = async (sql, params) => {
    calls.push({ sql, params });
    if (/MIN\(created_at\)/.test(sql)) return [{ first_order: String(b7.previous.start / 1000 - 86400), first_customer: String(b7.previous.start / 1000 - 2 * 86400) }];
    if (/FROM orders\s+WHERE status <> 'Cancelled'/.test(sql)) return [{ cur_revenue: "1200.50", cur_orders: 3, prev_revenue: "0.00", prev_orders: 0 }];
    if (/FROM users/.test(sql)) return [{ cur_n: 2, prev_n: "1" }];
    throw new Error("unexpected SQL " + sql);
  };
  const r = await P.comparisonFigures(fake, b7);
  check("Q1 figures: revenue/orders/AOV/new customers, AOV null when the period has no orders",
    r.current.revenue === 1200.5 && r.current.orders === 3 && r.current.average_order_value === 400.17 && r.current.new_customers === 2
    && r.previous.revenue === 0 && r.previous.orders === 0 && r.previous.average_order_value === null && r.previous.new_customers === 1, r);
  check("Q2 period block: days, Africa/Accra, ISO bounds, first order, history", r.period.days === 7 && r.period.timezone === "Africa/Accra"
    && r.period.current.start === "2026-11-18T00:00:00.000Z" && r.period.previous.start === "2026-11-11T00:00:00.000Z" && r.period.history === "full" && r.period.first_order_at === "2026-11-10T00:00:00.000Z"
    && r.period.first_customer_at === "2026-11-09T00:00:00.000Z" && r.period.customer_history === "full", r.period);
  const o = calls[0];
  const cs = b7.current.start / 1000, ce = b7.current.end / 1000, ps = b7.previous.start / 1000;
  check("Q3 orders query: one pass, cancelled excluded, epoch params only (no CURDATE/NOW/date strings)",
    /status <> 'Cancelled'/.test(o.sql) && /SUM\(total\)|THEN total END/.test(o.sql) && !/CURDATE|NOW\(\)|INTERVAL/.test(calls.map(x => x.sql).join(" "))
    && JSON.stringify(o.params) === JSON.stringify([cs, cs, cs, cs, ps, ce]), o.params);
  check("Q4 users query counts customers only, same boundaries", /role = 'customer'/.test(calls[1].sql) && JSON.stringify(calls[1].params) === JSON.stringify([cs, cs, ps, ce]));
  check("Q3b the first-dates query takes the earliest ORDER and the earliest CUSTOMER registration (role = 'customer', admins excluded)",
    /SELECT UNIX_TIMESTAMP\(MIN\(created_at\)\) FROM orders\)/.test(calls[2].sql) && /SELECT UNIX_TIMESTAMP\(MIN\(created_at\)\) FROM users WHERE role = 'customer'\)/.test(calls[2].sql));
  check("Q5 exactly three queries", calls.length === 3, calls.length);
  const none = await P.comparisonFigures(async (sql) => /MIN/.test(sql) ? [{ first_order: null, first_customer: null }] : /users/.test(sql) ? [{ cur_n: 0, prev_n: 0 }] : [{ cur_revenue: 0, cur_orders: 0, prev_revenue: 0, prev_orders: 0 }], b7);
  check("Q6 empty store: history none, first_order_at null, all percents null", none.period.history === "none" && none.period.first_order_at === null && none.period.customer_history === "none" && none.period.first_customer_at === null && Object.values(none.change).every(v => v.percent === null));

  // ---------- X: audit cases A, B, C (2026-11-24) ----------
  const now7 = P.periodBounds(7, Date.UTC(2026, 10, 24, 13)); // previous period 11-17 Nov
  const fakeDb = (firstOrderMs, firstCustomerMs, ord, cust) => async (sql) => {
    if (/MIN\(created_at\)/.test(sql)) return [{ first_order: firstOrderMs === null ? null : String(firstOrderMs / 1000), first_customer: firstCustomerMs === null ? null : String(firstCustomerMs / 1000) }];
    if (/FROM users/.test(sql)) return [cust];
    return [ord];
  };
  const A = await P.comparisonFigures(fakeDb(Date.UTC(2026, 10, 20, 9), Date.UTC(2026, 8, 1), { cur_revenue: "900", cur_orders: 3, prev_revenue: 0, prev_orders: 0 }, { cur_n: 6, prev_n: 4 }), now7);
  check("X1 case A: customers since 1 Sep, first order 20 Nov -> order history partial, customer history full; new customers 6 vs 4 = +50%",
    A.period.history === "partial" && A.period.customer_history === "full" && A.change.new_customers.percent === 50 && A.change.new_customers.difference === 2 && A.change.revenue.percent === null, A);
  const B = await P.comparisonFigures(fakeDb(null, Date.UTC(2026, 5, 1), { cur_revenue: 0, cur_orders: 0, prev_revenue: 0, prev_orders: 0 }, { cur_n: 5, prev_n: 2 }), now7);
  check("X2 case B: registered customers, no orders ever -> history none (revenue/orders/AOV percents null, AOV null), customer history full; +150% new customers",
    B.period.history === "none" && B.period.first_order_at === null && B.period.customer_history === "full" && B.change.new_customers.percent === 150
    && B.change.revenue.percent === null && B.change.orders.percent === null && B.current.average_order_value === null && B.change.average_order_value.difference === null, B);
  const C = await P.comparisonFigures(fakeDb(Date.UTC(2026, 8, 1), Date.UTC(2026, 10, 15), { cur_revenue: "500", cur_orders: 2, prev_revenue: "250", prev_orders: 1 }, { cur_n: 3, prev_n: 1 }), now7);
  check("X3 case C: orders since 1 Sep but customer rows only from 15 Nov -> revenue +100% kept, new-customer percent null (difference still 2)",
    C.period.history === "full" && C.period.customer_history === "partial" && C.change.revenue.percent === 100 && C.change.new_customers.percent === null && C.change.new_customers.difference === 2, C);

  console.log(`\n${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
})();
