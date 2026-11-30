// Reviewer pictures on published reviews, in a real browser (migration 012, owner decision 2026-11-23).
// Real pages on :5500, the updated server.js on :5098 (isolated nf_test_* database, random JWT secret),
// headless Edge; browser calls to :5000 are rerouted to :5098, so the running local API is never used.
// Runs ONLY under the isolated-database guard; needs the frontend on 127.0.0.1:5500.
//
// Customer A uploads a picture on the account page and turns on "Show my picture on my published
// reviews" there; A's published review then shows that picture on the homepage review cards AND on the
// product page; replacing the picture updates both; turning the switch off or removing the picture brings
// the initials back. Checked at 1366 and 390 px, light and dark: circular, cover-cropped, aligned with
// the name, no overflow, no CSP violation, no uncaught exception (incl. promise rejections).
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), crypto = require("crypto");
const { spawn } = require("child_process");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const iso = require("./support/isolated-suite");
iso.requireIsolation("review-avatars-e2e.js");
require(path.join(process.cwd(), "node_modules/dotenv")).config({ quiet: true });
const jwt = require(path.join(process.cwd(), "node_modules/jsonwebtoken"));
const sharp = require(path.join(process.cwd(), "node_modules/sharp"));
const pool = require(path.join(process.cwd(), "db"));
if (!["localhost", "127.0.0.1"].includes(process.env.DB_HOST)) { console.error("not local"); process.exit(1); }

const FRONT = "http://127.0.0.1:5500", API = "http://127.0.0.1:5098";
const SECRET = crypto.randomBytes(32).toString("hex");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = async (s, p) => (await pool.query(s, p))[0];
const results = []; const check = (n, c, x = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(x).slice(0, 240) + "]" : ""}`); };
const WORK = path.join(os.tmpdir(), "nf-review-avatars-e2e"); fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(path.join(WORK, "shots"), { recursive: true });

(async () => {
  await iso.verifyParentIdentity(pool, "review-avatars-e2e.js");
  const stamp = Date.now(); const users = []; let server, edge, ws;
  try {
    const mk = async name => { const id = (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider) VALUES (?, ?, '0200000000', NULL, 'customer', NOW(), 'local')", [name, `nf-revpic-e2e-${users.length}-${stamp}@gmail.com`])).insertId; users.push(id); return id; };
    const A = await mk("Ama Mensah"), B = await mk("Kofi Owusu");
    const [P1] = (await q("SELECT id FROM products WHERE deleted_at IS NULL AND id NOT IN (SELECT product_id FROM reviews) ORDER BY id LIMIT 1")).map(r => r.id);
    const P2 = (await q("SELECT id FROM products WHERE deleted_at IS NULL AND id NOT IN (SELECT product_id FROM reviews) AND id <> ? ORDER BY id LIMIT 1", [P1]))[0].id;
    const rA = (await q("INSERT INTO reviews (product_id, user_id, rating, comment, is_verified_purchase) VALUES (?, ?, 5, ?, 1)", [P1, A, `Lovely long-lasting scent ${stamp}`])).insertId;
    await q("INSERT INTO reviews (product_id, user_id, rating, comment, is_verified_purchase) VALUES (?, ?, 4, ?, 0)", [P1, B, `Nice for the evening ${stamp}`]);
    await q("INSERT INTO reviews (product_id, user_id, rating, comment, is_verified_purchase) VALUES (?, ?, 5, ?, 0)", [P2, B, `Great gift ${stamp}`]);
    const photo = path.join(WORK, "portrait.jpg"), photo2 = path.join(WORK, "portrait2.jpg");
    await sharp({ create: { width: 800, height: 1000, channels: 3, background: "#b03a2e" } }).jpeg({ quality: 90 }).toFile(photo);   // red
    await sharp({ create: { width: 800, height: 800, channels: 3, background: "#1f5fa8" } }).jpeg({ quality: 90 }).toFile(photo2);    // blue

    server = await iso.startGuardedServer({ suite: "review-avatars-e2e.js", port: 5098, env: { JWT_SECRET: SECRET, GOOGLE_CLIENT_ID: "", PAYSTACK_SECRET_KEY: "", SENDGRID_API_KEY: "", FRONTEND_URL: FRONT, NODE_ENV: "" } });
    edge = spawn("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--remote-debugging-port=9343", `--user-data-dir=${path.join(WORK, "edge-profile")}`, "--no-first-run", "--disable-extensions", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
    let wsUrl; for (let i = 0; i < 150 && !wsUrl; i++) { try { wsUrl = (await (await fetch("http://127.0.0.1:9343/json/list")).json()).find(t => t.type === "page")?.webSocketDebuggerUrl; } catch (e) {} if (!wsUrl) await sleep(200); }
    ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener("open", r, { once: true }));
    let id = 0, loads = 0; const pending = new Map(); const problems = [];
    const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    ws.addEventListener("message", ev => {
      const m = JSON.parse(ev.data); const p = m.params || {};
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
      if (m.method === "Fetch.requestPaused") send("Fetch.continueRequest", { requestId: p.requestId, url: p.request.url.replace("http://localhost:5000", API) });
      if (m.method === "Page.loadEventFired") loads++;
      if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + ((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text || "").split("\n")[0]);
      if (m.method === "Log.entryAdded" && p.entry.level === "error" && !/favicon|404 \(Not Found\)/.test(p.entry.text)) problems.push("console: " + p.entry.text.slice(0, 160));
    });
    await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable"); await send("DOM.enable");
    await send("Fetch.enable", { patterns: [{ urlPattern: "http://localhost:5000/*" }] });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.violatedDirective+' '+e.blockedURI));" });
    const ev = async e => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
    const go = async url => { const b = loads; await send("Page.navigate", { url }); for (let i = 0; i < 150 && loads === b; i++) await sleep(100); await sleep(900); };
    const waitFor = async (e, ms = 10000) => { for (let t = 0; t < ms; t += 150) { if (await ev(e)) return true; await sleep(150); } return false; };
    const view = (w, h, mobile, theme) => Promise.all([send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }), send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] })]);
    const shot = async name => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(WORK, "shots", name + ".png"), Buffer.from(r.result.data, "base64")); };
    const setFile = async f => { const doc = await send("DOM.getDocument", { depth: -1 }); const n = await send("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: "#avatar-input" }); await send("DOM.setFileInputFiles", { nodeId: n.result.nodeId, files: [f] }); };
    const colourOf = src => ev(`new Promise(res => { const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 8; const x = c.getContext("2d"); x.drawImage(i, 0, 0, 8, 8); const d = x.getImageData(4, 4, 1, 1).data; res([d[0], d[1], d[2]]); }; i.onerror = () => res(null); i.src = ${JSON.stringify(src)}; })`);
    const isRed = c => c && c[0] > 140 && c[2] < 90, isBlue = c => c && c[2] > 130 && c[0] < 80;

    await view(1366, 900, false, "light");
    await go(`${FRONT}/index.html`);
    await ev(`localStorage.setItem("neofragrances_auth", ${JSON.stringify(JSON.stringify({ token: jwt.sign({ id: A, role: "customer", v: 0 }, SECRET, { expiresIn: "1h" }), user: { id: A, full_name: "Ama Mensah", email: `nf-revpic-e2e-0-${stamp}@gmail.com`, role: "customer" } }))}); true`);

    // ---------- account page: upload, then opt in with the switch ----------
    await go(`${FRONT}/my-account.html#profile`);
    await waitFor(`!!document.querySelector('[data-action=choose-avatar]')`);
    check("1. before a picture is saved there is no review switch", await ev(`!document.getElementById('avatar-share')`));
    await setFile(photo); await waitFor(`!!document.querySelector('[data-action=save-avatar]')`);
    await ev(`document.querySelector('[data-action=save-avatar]').click(); true`);
    await waitFor(`!!document.getElementById('avatar-share')`);
    check("2. after saving, the switch appears, OFF, labelled 'Show my picture on my published reviews'",
      await ev(`(() => { const s = document.getElementById('avatar-share'); return s && !s.checked && s.getAttribute('role') === 'switch' && document.querySelector('label[for=avatar-share]').textContent === 'Show my picture on my published reviews'; })()`));
    await go(`${FRONT}/index.html`);
    await waitFor(`!!document.querySelector('.nf-review-card')`);
    check("3. with the switch OFF, A's homepage review shows initials (the picture stays private)",
      await ev(`(() => { const c = [...document.querySelectorAll('.nf-review-card')].find(c => /Ama M\\./.test(c.textContent)); return !!c && !c.querySelector('.nf-review-avatar img') && c.querySelector('.nf-review-avatar').textContent.trim() === 'AM'; })()`));
    await go(`${FRONT}/my-account.html#profile`);
    await waitFor(`!!document.getElementById('avatar-share')`);
    await ev(`document.getElementById('avatar-share').click(); true`);
    await waitFor(`(() => { const s = document.getElementById('avatar-share'); return s && s.checked && !s.disabled; })()`);
    check("4. turning the switch on is saved (server row = 1) and confirmed on the page",
      (await q("SELECT show_on_reviews FROM user_avatars WHERE user_id = ?", [A]))[0].show_on_reviews === 1 && /now shown on your published reviews/.test(await ev(`document.getElementById('avatar-status').textContent`)));
    await shot("01-account-switch-on-1366-light");

    // ---------- the picture on both review displays, every size and theme ----------
    const homeCard = `[...document.querySelectorAll('.nf-review-card')].find(c => /Ama M\\./.test(c.textContent) && !c.closest('[aria-hidden="true"]'))`;
    for (const [w, h, mob, theme] of [[1366, 900, false, "light"], [1366, 900, false, "dark"], [390, 844, true, "light"], [390, 844, true, "dark"]]) {
      await view(w, h, mob, theme);
      await go(`${FRONT}/index.html`);
      await waitFor(`!!(${homeCard}) && !!(${homeCard}).querySelector('.nf-review-avatar img')`);
      const hc = await ev(`(() => { const c = ${homeCard}; if (!c) return null; const img = c.querySelector('.nf-review-avatar img'); const box = c.querySelector('.nf-review-avatar').getBoundingClientRect(); const name = c.querySelector('.nf-review-who strong').getBoundingClientRect(); const cs = img && getComputedStyle(img);
        return { src: img && img.src, w: Math.round(box.width), h: Math.round(box.height), radius: getComputedStyle(c.querySelector('.nf-review-avatar')).borderRadius, fit: cs && cs.objectFit, loaded: img && img.complete && img.naturalWidth > 0, centred: Math.abs((box.top + box.bottom) / 2 - (name.top + name.bottom) / 2) < 14, beside: box.right <= name.left, overflow: document.documentElement.scrollWidth > innerWidth + 1, csp: window.__csp.length }; })()`);
      check(`5. homepage ${w}px ${theme}: A's review shows A's picture, a 44px cover-cropped circle beside the name`,
        hc && hc.loaded && hc.w === 44 && hc.h === 44 && hc.radius === "50%" && hc.fit === "cover" && hc.beside && hc.centred && !hc.overflow && hc.csp === 0 && isRed(await colourOf(hc.src)), JSON.stringify(hc && { ...hc, src: hc.src && hc.src.slice(0, 30) }));
      if (w === 390) await ev(`document.getElementById('reviews').scrollIntoView({ block: 'center' }); true`);
      await sleep(400); await shot(`02-home-${w}-${theme}`);
      await go(`${FRONT}/product-details.html?id=${P1}#review-${rA}`);
      await waitFor(`!!document.querySelector('#review-${rA} .nf-pd-review-avatar img')`);
      const pc = await ev(`(() => { const r = document.getElementById('review-${rA}'); const img = r && r.querySelector('.nf-pd-review-avatar img'); if (!img) return null; const box = r.querySelector('.nf-pd-review-avatar').getBoundingClientRect(); const name = r.querySelector('.nf-pd-reviewer strong').getBoundingClientRect();
        const other = [...document.querySelectorAll('.nf-pd-review')].find(x => /Kofi Owusu/.test(x.textContent));
        return { src: img.src, w: Math.round(box.width), fit: getComputedStyle(img).objectFit, loaded: img.complete && img.naturalWidth > 0, beside: box.right <= name.left, centred: Math.abs((box.top + box.bottom) / 2 - (name.top + name.bottom) / 2) < 12, otherInitials: other && !other.querySelector('img') && other.querySelector('.nf-pd-review-avatar').textContent.trim(), overflow: document.documentElement.scrollWidth > innerWidth + 1, csp: window.__csp.length }; })()`);
      check(`6. product page ${w}px ${theme}: the same picture beside A's name; B (no picture) shows initials`,
        pc && pc.loaded && pc.w === 36 && pc.fit === "cover" && pc.beside && pc.centred && pc.otherInitials === "KO" && !pc.overflow && pc.csp === 0 && isRed(await colourOf(pc.src)), JSON.stringify(pc && { ...pc, src: pc.src.slice(0, 30) }));
      await sleep(300); await shot(`03-pdp-${w}-${theme}`);
    }

    // ---------- replace, opt out, remove ----------
    await view(1366, 900, false, "light");
    await go(`${FRONT}/my-account.html#profile`);
    await waitFor(`!!document.querySelector('[data-action=choose-avatar]')`);
    await setFile(photo2); await waitFor(`!!document.querySelector('[data-action=save-avatar]')`);
    await ev(`document.querySelector('[data-action=save-avatar]').click(); true`);
    await waitFor(`!!document.getElementById('avatar-share')`);
    await go(`${FRONT}/index.html`); await waitFor(`!!(${homeCard}) && !!(${homeCard}).querySelector('img')`);
    const homeBlue = isBlue(await colourOf(await ev(`(${homeCard}).querySelector('img').src`)));
    await go(`${FRONT}/product-details.html?id=${P1}`); await waitFor(`!!document.querySelector('#review-${rA} img')`);
    const pdpBlue = isBlue(await colourOf(await ev(`document.querySelector('#review-${rA} img').src`)));
    check("7. after A replaces the picture (switch still on) both displays show the new picture, no new review needed", homeBlue && pdpBlue, JSON.stringify({ homeBlue, pdpBlue }));
    await go(`${FRONT}/my-account.html#profile`); await waitFor(`!!document.getElementById('avatar-share')`);
    check("8. the switch stayed on through the replacement", await ev(`document.getElementById('avatar-share').checked`));
    await ev(`document.getElementById('avatar-share').click(); true`);
    await waitFor(`(() => { const s = document.getElementById('avatar-share'); return s && !s.checked && !s.disabled; })()`);
    await go(`${FRONT}/index.html`); await waitFor(`!!(${homeCard})`);
    const offHome = await ev(`!(${homeCard}).querySelector('img') && (${homeCard}).querySelector('.nf-review-avatar').textContent.trim() === 'AM'`);
    await go(`${FRONT}/product-details.html?id=${P1}`); await waitFor(`!!document.getElementById('review-${rA}')`);
    const offPdp = await ev(`!document.querySelector('#review-${rA} img') && document.querySelector('#review-${rA} .nf-pd-review-avatar').textContent.trim() === 'AM'`);
    check("9. switch off: both displays fall back to initials", offHome && offPdp, JSON.stringify({ offHome, offPdp }));
    await go(`${FRONT}/my-account.html#profile`); await waitFor(`!!document.getElementById('avatar-share')`);
    await ev(`document.getElementById('avatar-share').click(); true`);
    await waitFor(`(() => { const s = document.getElementById('avatar-share'); return s && s.checked && !s.disabled; })()`);
    await ev(`document.querySelector('[data-action=remove-avatar]').click(); true`);
    await waitFor(`!document.getElementById('confirm-dialog').hidden`);
    await ev(`document.getElementById('confirm-ok').click(); true`);
    await waitFor(`!document.querySelector('[data-action=remove-avatar]')`);
    await go(`${FRONT}/index.html`); await waitFor(`!!(${homeCard})`);
    const rmHome = await ev(`!(${homeCard}).querySelector('img')`);
    await go(`${FRONT}/product-details.html?id=${P1}`); await waitFor(`!!document.getElementById('review-${rA}')`);
    const rmPdp = await ev(`!document.querySelector('#review-${rA} img') && document.querySelector('#review-${rA} .nf-pd-review-avatar').textContent.trim() === 'AM'`);
    check("10. after removing the picture (it was on): both displays show initials", rmHome && rmPdp, JSON.stringify({ rmHome, rmPdp }));
    check("11. no uncaught exception (incl. promise rejections), console error or CSP violation during the whole run", problems.length === 0, JSON.stringify(problems));
  } catch (e) {
    console.error(e); results.push(false);
  } finally {
    try { ws && await new Promise(r => { ws.send(JSON.stringify({ id: 999999, method: "Browser.close" })); setTimeout(r, 800); }); ws && ws.close(); } catch (e) {}
    try { edge && edge.kill(); } catch (e) {}
    iso.stopServer(server);
    if (users.length) {
      await q("DELETE FROM reviews WHERE user_id IN (?)", [users]);
      await q("DELETE FROM users WHERE id IN (?)", [users]);
      const left = await q("SELECT (SELECT COUNT(*) FROM users WHERE id IN (?)) u, (SELECT COUNT(*) FROM user_avatars WHERE user_id IN (?)) a, (SELECT COUNT(*) FROM reviews WHERE user_id IN (?)) r", [users, users, users]);
      console.log(`cleanup: ${JSON.stringify(left[0])}`);
    }
    await pool.end();
    console.log(`screenshots: ${path.join(WORK, "shots")}`);
    const ok = results.filter(Boolean).length;
    console.log(`\n${ok}/${results.length} passed`);
    process.exit(ok === results.length ? 0 : 1);
  }
})();
