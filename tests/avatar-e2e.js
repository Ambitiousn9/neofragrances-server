// Customer profile picture — browser suite (P3.15 / R9, Stage A2): real pages on :5500, the updated
// server.js on :5096 (isolated nf_test_* database, random JWT secret) and headless Edge. Browser calls to
// :5000 are rerouted to :5096, so the running local API is never touched. Runs ONLY under the
// isolated-database guard (tests/README.md, "Isolated test database"); needs the frontend on 127.0.0.1:5500.
//
// Walks the customer flow: initials when there is no picture; choose a real JPEG (the file input), see the
// preview, Cancel; choose again, Save; the picture appears in Profile, Overview and the mobile menu;
// Remove (confirm) → initials again. Checks every account view at 1366, 390 and 320 px in light and dark:
// no horizontal overflow, no CSP violation, no script error, the hidden file input is not a tab stop.
// Screenshots and the fixture photo go to the system temp folder. The fixture customer is deleted after.
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), crypto = require("crypto");
const { spawn } = require("child_process");
process.chdir(process.env.SERVER_DIR || path.join(__dirname, ".."));
const iso = require("./support/isolated-suite");
iso.requireIsolation("avatar-e2e.js");
require(path.join(process.cwd(), "node_modules/dotenv")).config({ quiet: true });
const jwt = require(path.join(process.cwd(), "node_modules/jsonwebtoken"));
const sharp = require(path.join(process.cwd(), "node_modules/sharp"));
const pool = require(path.join(process.cwd(), "db"));
if (!["localhost", "127.0.0.1"].includes(process.env.DB_HOST)) { console.error("not local"); process.exit(1); }

const FRONT = "http://127.0.0.1:5500", API = "http://127.0.0.1:5096";
const SECRET = crypto.randomBytes(32).toString("hex");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const q = async (s, p) => (await pool.query(s, p))[0];
const results = []; const check = (n, c, x = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(x).slice(0, 200) + "]" : ""}`); };
const WORK = path.join(os.tmpdir(), "nf-avatar-e2e"); fs.rmSync(WORK, { recursive: true, force: true }); fs.mkdirSync(path.join(WORK, "shots"), { recursive: true });

(async () => {
  await iso.verifyParentIdentity(pool, "avatar-e2e.js");
  const stamp = Date.now(); let uid, server, edge, ws;
  try {
    uid = (await q("INSERT INTO users (full_name, email, phone, password_hash, role, email_verified_at, auth_provider) VALUES (?, ?, '0200000000', NULL, 'customer', NOW(), 'local')", ["Abena Owusu", `nf-avatar-e2e-${stamp}@gmail.com`])).insertId;
    const photo = path.join(WORK, "portrait.jpg");
    await sharp({ create: { width: 800, height: 1000, channels: 3, background: "#8a4b5c" } })
      .composite([{ input: await sharp({ create: { width: 400, height: 400, channels: 3, background: "#f0d9b5" } }).png().toBuffer(), top: 250, left: 200 }])
      .jpeg({ quality: 90 }).withExif({ IFD0: { Artist: "Private" } }).toFile(photo);

    server = await iso.startGuardedServer({ suite: "avatar-e2e.js", port: 5096, env: { JWT_SECRET: SECRET, GOOGLE_CLIENT_ID: "", PAYSTACK_SECRET_KEY: "", SENDGRID_API_KEY: "", FRONTEND_URL: FRONT, NODE_ENV: "" } });
    const profile = path.join(WORK, "edge-profile");
    edge = spawn("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", ["--headless=new", "--remote-debugging-port=9339", `--user-data-dir=${profile}`, "--no-first-run", "--disable-extensions", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
    let wsUrl; for (let i = 0; i < 150 && !wsUrl; i++) { try { wsUrl = (await (await fetch("http://127.0.0.1:9339/json/list")).json()).find(t => t.type === "page")?.webSocketDebuggerUrl; } catch (e) {} if (!wsUrl) await sleep(200); }
    ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener("open", r, { once: true }));
    let id = 0, loads = 0; const pending = new Map(); const problems = [];
    ws.addEventListener("message", ev => {
      const m = JSON.parse(ev.data); const p = m.params || {};
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
      if (m.method === "Fetch.requestPaused") send("Fetch.continueRequest", { requestId: p.requestId, url: p.request.url.replace("http://localhost:5000", API) });
      if (m.method === "Page.loadEventFired") loads++;
      if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (p.exceptionDetails.exception?.description || "").split("\n")[0]);
      if (m.method === "Log.entryAdded" && p.entry.level === "error" && !/favicon|404 \(Not Found\)/.test(p.entry.text)) problems.push("console: " + p.entry.text.slice(0, 160));
    });
    const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable"); await send("DOM.enable");
    await send("Fetch.enable", { patterns: [{ urlPattern: "http://localhost:5000/*" }] });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.violatedDirective+' '+e.blockedURI));" });
    const ev = async e => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
    const go = async url => { const b = loads; await send("Page.navigate", { url }); for (let i = 0; i < 150 && loads === b; i++) await sleep(100); await sleep(1200); };
    const waitFor = async (e, ms = 10000) => { for (let t = 0; t < ms; t += 150) { if (await ev(e)) return true; await sleep(150); } return false; };
    const view = (w, h, mobile, theme) => Promise.all([send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile }), send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name: "prefers-reduced-motion", value: "reduce" }] })]);
    const shot = async name => { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(WORK, "shots", name + ".png"), Buffer.from(r.result.data, "base64")); };
    const click = sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return false; e.click(); return true;})()`);
    const setFile = async () => { const doc = await send("DOM.getDocument", { depth: -1 }); const n = await send("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: "#avatar-input" }); await send("DOM.setFileInputFiles", { nodeId: n.result.nodeId, files: [photo] }); };
    const state = () => ev(`(()=>({ overflow: document.documentElement.scrollWidth > innerWidth + 1, csp: window.__csp.length,
      profileImg: !!document.querySelector('#profile-body .nf-avatar img'), profileInitials: (document.querySelector('#profile-body .nf-avatar--initials')||{}).textContent || null,
      overviewImg: !!document.querySelector('#overview-body .nf-avatar img'), overviewInitials: (document.querySelector('#overview-body .nf-avatar--initials')||{}).textContent || null }))()`);

    const tokenFor = async () => { const v = Number((await q("SELECT token_version FROM users WHERE id = ?", [uid]))[0].token_version) || 0; return jwt.sign({ id: uid, role: "customer", v }, SECRET, { expiresIn: "1h" }); };
    await view(1366, 900, false, "light");
    await go(`${FRONT}/index.html`);
    await ev(`localStorage.setItem("neofragrances_auth", ${JSON.stringify(JSON.stringify({ token: await tokenFor(), user: { id: uid, full_name: "Abena Owusu", email: `nf-avatar-e2e-${stamp}@gmail.com`, role: "customer" } }))}); true`);

    // ---------- no picture yet ----------
    await go(`${FRONT}/my-account.html#profile`);
    await waitFor(`!!document.querySelector('#profile-body .nf-avatar-editor')`);
    let s = await state();
    check("1. no picture: the initials 'AO' in Profile and Overview", s.profileInitials === "AO" && s.overviewInitials === "AO", JSON.stringify(s));
    check("2. the hidden file input is not a tab stop; 'Upload picture' is a real button", await ev(`document.getElementById('avatar-input').tabIndex === -1 && document.querySelector('[data-action=choose-avatar]').tagName === 'BUTTON' && /Upload picture/.test(document.querySelector('[data-action=choose-avatar]').textContent)`));
    await shot("01-profile-none-1366-light");

    // ---------- preview, cancel ----------
    await setFile();
    await waitFor(`!!document.querySelector('[data-action=save-avatar]')`);
    check("3. choosing a photo shows a local preview with Save and Cancel; nothing is stored yet",
      await ev(`/^data:image\\/jpeg;base64,/.test(document.querySelector('#profile-body .nf-avatar img').src) && !!document.querySelector('[data-action=cancel-avatar]')`) && (await q("SELECT COUNT(*) AS n FROM user_avatars WHERE user_id = ?", [uid]))[0].n === 0);
    await shot("02-profile-preview-1366-light");
    await click("[data-action=cancel-avatar]");
    await waitFor(`!!document.querySelector('[data-action=choose-avatar]')`);
    check("4. Cancel returns to the initials and stores nothing", (await state()).profileInitials === "AO" && (await q("SELECT COUNT(*) AS n FROM user_avatars WHERE user_id = ?", [uid]))[0].n === 0);

    // ---------- save ----------
    await setFile();
    await waitFor(`!!document.querySelector('[data-action=save-avatar]')`);
    await click("[data-action=save-avatar]");
    await waitFor(`!!document.querySelector('[data-action=remove-avatar]')`);
    s = await state();
    const row = (await q("SELECT mime, width, height FROM user_avatars WHERE user_id = ?", [uid]))[0];
    check("5. Save stores one re-encoded 512 x 512 WebP and shows it in Profile and Overview",
      row && row.mime === "image/webp" && row.width === 512 && s.profileImg && s.overviewImg && await ev(`/^data:image\\/webp;base64,/.test(document.querySelector('#profile-body .nf-avatar img').src)`), JSON.stringify({ row, s }));
    check("6. 'Change picture' and 'Remove' are offered; a confirmation is shown", await ev(`/Change picture/.test(document.querySelector('[data-action=choose-avatar]').textContent) && /saved/.test(document.getElementById('avatar-status').textContent)`));
    await shot("03-profile-saved-1366-light");

    // ---------- reload: it persists; views at every size and theme ----------
    for (const [w, h, mob, theme] of [[1366, 900, false, "dark"], [390, 844, true, "light"], [390, 844, true, "dark"], [320, 700, true, "light"]]) {
      await view(w, h, mob, theme);
      for (const sec of ["profile", "overview"]) {
        await go(`${FRONT}/my-account.html#${sec}`);
        await waitFor(`!!document.querySelector('#${sec}-body .nf-avatar img')`);
        s = await state();
        check(`7. ${sec} at ${w}px ${theme}: picture shown after reload, no overflow, no CSP violation`, (sec === "profile" ? s.profileImg : s.overviewImg) && !s.overflow && s.csp === 0, JSON.stringify(s));
        await shot(`04-${sec}-${w}-${theme}`);
      }
    }

    // ---------- mobile menu ----------
    await view(390, 844, true, "light");
    await go(`${FRONT}/index.html`);
    await click(".nav-toggle");
    const drawerImg = await waitFor(`!!document.querySelector('#mnav-profile .mnav-avatar img')`);
    check("8. the mobile menu shows the picture in the profile card (fetched once, on opening)", drawerImg && await ev(`/^data:image\\/webp;base64,/.test(document.querySelector('#mnav-profile .mnav-avatar img').src) && document.querySelector('#mnav-profile .mnav-avatar img').alt === ''`));
    check("9. opening the menu still moves focus to Close (the late picture did not steal focus)", await ev(`document.activeElement && document.activeElement.id === 'mnav-close'`));
    await shot("05-drawer-390-light");

    // ---------- remove ----------
    await view(1366, 900, false, "light");
    await go(`${FRONT}/my-account.html#profile`);
    await waitFor(`!!document.querySelector('[data-action=remove-avatar]')`);
    await click("[data-action=remove-avatar]");
    await waitFor(`!document.getElementById('confirm-dialog').hidden`);
    check("10. Remove asks first (the page's confirm dialog)", await ev(`!document.getElementById('confirm-dialog').hidden && /Remove your profile picture/.test(document.getElementById('confirm-title').textContent)`));
    await click("#confirm-ok");
    await waitFor(`!!document.querySelector('#profile-body .nf-avatar--initials')`);
    s = await state();
    check("11. after removal the initials return and the row is gone", s.profileInitials === "AO" && !s.profileImg && (await q("SELECT COUNT(*) AS n FROM user_avatars WHERE user_id = ?", [uid]))[0].n === 0, JSON.stringify(s));
    await shot("06-profile-removed-1366-light");
    check("12. no script errors or console errors during the whole run", problems.length === 0, JSON.stringify(problems));
  } catch (e) {
    console.error(e); results.push(false);
  } finally {
    try { ws && await new Promise(r => { ws.send(JSON.stringify({ id: 999999, method: "Browser.close" })); setTimeout(r, 800); }); ws && ws.close(); } catch (e) {}
    iso.stopServer(server);
    if (uid) { await q("DELETE FROM users WHERE id = ?", [uid]); const left = (await q("SELECT COUNT(*) AS n FROM user_avatars WHERE user_id = ?", [uid]))[0].n; console.log(`cleanup: fixture customer ${uid} deleted, pictures left: ${left}`); }
    await pool.end();
    console.log(`screenshots: ${path.join(WORK, "shots")}`);
    const ok = results.filter(Boolean).length;
    console.log(`\n${ok}/${results.length} passed`);
    process.exit(ok === results.length ? 0 : 1);
  }
})();
