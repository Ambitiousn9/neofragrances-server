// Profile-picture processing (avatar.js) and the routes' shape in server.js — P3.15 / R9, Stage A2.
// DB-free: no server, no database, no network. Builds its test images in memory with sharp.
//
// Asserts: JPEG/PNG/WebP are recognised from their bytes and re-encoded to a 512 x 512 WebP with no
// EXIF/GPS/ICC/XMP; camera orientation is applied, not kept; empty, oversized, unsupported (text, SVG, GIF,
// HTML renamed as an image), mismatched (bytes claim one format, content is another), truncated and
// decompression-bomb inputs are refused with the right status; if sharp cannot load, uploads get a 503 and
// nothing else breaks. server.js: the three routes are signed-in only, take no user id, rate-limit before
// reading the body, cap the body, upsert atomically and delete only the caller's row.
//
// Run: node tests/avatar-unit-tests.js
"use strict";
const path = require("path");
const fs = require("fs");
const Module = require("module");
process.chdir(path.join(__dirname, ".."));
const sharp = require("sharp");
const avatar = require("../avatar");
const SERVER = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");

let passed = 0, failed = 0;
const check = (n, c, x = "") => { if (c) passed++; else failed++; console.log(`${c ? "PASS" : "FAIL"} ${n}${!c && x !== "" ? "  [" + String(x).slice(0, 240) + "]" : ""}`); };
const rejects = async (buf) => { try { await avatar.processUpload(buf); return null; } catch (e) { return e; } };
const solid = (w, h, bg = "#c8806a") => sharp({ create: { width: w, height: h, channels: 3, background: bg } });

(async () => {
  // ---------- accepted formats ----------
  const jpegExif = await solid(900, 600).jpeg().withExif({ IFD0: { Artist: "Private Person", Copyright: "x" }, GPS: { GPSLatitudeRef: "N", GPSLongitudeRef: "W" } }).withIccProfile("srgb").toBuffer();
  const meta0 = await sharp(jpegExif).metadata();
  check("I0 the JPEG fixture really carries EXIF (incl. GPS) and an ICC profile", !!meta0.exif && !!meta0.icc);
  const r1 = await avatar.processUpload(jpegExif);
  const m1 = await sharp(r1.image).metadata();
  check("A1 a JPEG becomes a 512 x 512 WebP", r1.mime === "image/webp" && m1.format === "webp" && m1.width === 512 && m1.height === 512 && r1.width === 512 && r1.height === 512, JSON.stringify({ mime: r1.mime, f: m1.format, w: m1.width }));
  check("A2 no EXIF, GPS, ICC or XMP survives re-encoding", !m1.exif && !m1.icc && !m1.xmp && !m1.iptc, JSON.stringify({ exif: !!m1.exif, icc: !!m1.icc, xmp: !!m1.xmp }));
  check("A3 byteSize is the stored image's real length", r1.byteSize === r1.image.length && r1.byteSize > 0);
  const png = await solid(300, 800, "#334455").png().withMetadata({}).toBuffer();
  const r2 = await avatar.processUpload(png); const m2 = await sharp(r2.image).metadata();
  check("A4 a PNG (portrait) becomes a 512 x 512 WebP", m2.format === "webp" && m2.width === 512 && m2.height === 512);
  const webp = await solid(512, 512, "#aa3366").webp().toBuffer();
  const r3 = await avatar.processUpload(webp);
  check("A5 a WebP is decoded and re-encoded too (never stored as uploaded)", (await sharp(r3.image).metadata()).format === "webp" && !r3.image.equals(webp));
  // Orientation 6 = rotate 90° clockwise: a 600 x 300 sensor image is a 300 x 600 portrait.
  const rotated = await solid(600, 300).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const r4 = await avatar.processUpload(rotated); const m4 = await sharp(r4.image).metadata();
  check("A6 camera orientation is applied, then dropped (no orientation tag left)", m4.width === 512 && m4.height === 512 && (m4.orientation === undefined || m4.orientation === 1));

  // ---------- refused inputs ----------
  const e1 = await rejects(Buffer.alloc(0));
  check("R1 an empty upload → 400 EMPTY", e1 && e1.status === 400 && e1.code === "EMPTY");
  const e2 = await rejects(Buffer.alloc(avatar.MAX_UPLOAD_BYTES + 1, 0xff));
  check("R2 an upload over 5 MB → 413 TOO_LARGE (before any decoding)", e2 && e2.status === 413 && e2.code === "TOO_LARGE");
  const e3 = await rejects(Buffer.from("<html><script>alert(1)</script></html>  padding"));
  check("R3 HTML renamed as an image → 415 UNSUPPORTED (the bytes decide, not the name)", e3 && e3.status === 415);
  const e4 = await rejects(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'));
  check("R4 SVG (can carry script) → 415 UNSUPPORTED", e4 && e4.status === 415);
  const gif = await solid(40, 40).gif().toBuffer();
  const e5 = await rejects(gif);
  check("R5 GIF → 415 UNSUPPORTED (JPEG, PNG and WebP only)", e5 && e5.status === 415);
  const e6 = await rejects(jpegExif.subarray(0, 400));
  check("R6 a truncated JPEG → 422 INVALID_IMAGE", e6 && e6.status === 422 && e6.code === "INVALID_IMAGE");
  const bomb = await solid(6000, 6000, "#ffffff").png({ compressionLevel: 9 }).toBuffer();
  const e7 = await rejects(bomb);
  check(`R7 a decompression bomb (6000 x 6000 in ${bomb.length} bytes) → 422, refused by the pixel limit`, e7 && e7.status === 422 && bomb.length < avatar.MAX_UPLOAD_BYTES);
  const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("this is not really a jpeg at all, just text after a magic number")]);
  const e8 = await rejects(fake);
  check("R8 a JPEG magic number followed by garbage → 422 INVALID_IMAGE", e8 && e8.status === 422);
  const pngAsJpegHeader = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), png.subarray(3)]);
  const e9 = await rejects(pngAsJpegHeader);
  check("R9 bytes that start like a JPEG but are a PNG inside → refused (format must match the content)", e9 && [415, 422].includes(e9.status));
  check("R10 sniffFormat recognises only JPEG, PNG and WebP", avatar.sniffFormat(jpegExif) === "jpeg" && avatar.sniffFormat(png) === "png" && avatar.sniffFormat(webp) === "webp" && avatar.sniffFormat(gif) === null && avatar.sniffFormat(Buffer.from("RIFF0000AVI LIST")) === null);

  // ---------- sharp unavailable ----------
  const realLoad = Module._load;
  Module._load = function (req, ...rest) { if (req === "sharp") throw new Error("simulated: sharp missing"); return realLoad.call(this, req, ...rest); };
  delete require.cache[require.resolve("../avatar")];
  const fresh = require("../avatar");
  const origErr = console.error; console.error = () => {};
  let e10; try { await fresh.processUpload(webp); } catch (e) { e10 = e; }
  console.error = origErr; Module._load = realLoad;
  check("U1 if sharp cannot load, uploads get 503 UNAVAILABLE (the module itself still loads)", e10 && e10.status === 503 && e10.code === "UNAVAILABLE");
  check("U2 sharp is required lazily (only inside loadSharp), so server.js starts without it", /function loadSharp\(\)[\s\S]*?require\("sharp"\)/.test(fs.readFileSync(path.join(__dirname, "..", "avatar.js"), "utf8")) && !/^const .*require\("sharp"\)/m.test(fs.readFileSync(path.join(__dirname, "..", "avatar.js"), "utf8")));

  // ---------- server.js route shape ----------
  check("S1 GET, PUT and DELETE /api/me/avatar all require a signed-in customer", /app\.get\("\/api\/me\/avatar", requireAuth,/.test(SERVER) && /app\.put\(\s*"\/api\/me\/avatar",\s*requireAuth,/.test(SERVER) && /app\.delete\("\/api\/me\/avatar", requireAuth,/.test(SERVER));
  const block = SERVER.slice(SERVER.indexOf("Profile picture (P3.15"), SERVER.indexOf('app.post("/api/me/password"'));
  const avatarPaths = [...SERVER.matchAll(/app\.(?:get|put|post|patch|delete)\(\s*"([^"]*avatar[^"]*)"/g)].map(m => m[1]);
  // 2026-11-23: + PUT /api/me/avatar/visibility (the customer's own "show on my reviews" switch).
  check("S2 no avatar route takes a user id: the account is always the token's (exact paths, no req.params/req.query)",
    avatarPaths.length === 4 && avatarPaths.filter(p => p === "/api/me/avatar").length === 3 && avatarPaths.filter(p => p === "/api/me/avatar/visibility").length === 1
    && !/req\.(params|query)/.test(block), JSON.stringify(avatarPaths));
  check("S3 the rate limit runs before the body is read; the body is capped at avatar.MAX_UPLOAD_BYTES",
    block.indexOf("avatarUploadLimiter.limited") < block.indexOf("express.raw(") && /express\.raw\(\{ type: \(\) => true, limit: avatar\.MAX_UPLOAD_BYTES \}\)/.test(block));
  check("S4 saving is one atomic upsert keyed by req.user.id (a failure leaves the old picture)", /INSERT INTO user_avatars[\s\S]*?ON DUPLICATE KEY UPDATE[\s\S]*?\[req\.user\.id, processed\.mime/.test(block));
  check("S5 removal deletes only the caller's row", /DELETE FROM user_avatars WHERE user_id = \?", \[req\.user\.id\]/.test(block) && (block.match(/DELETE FROM user_avatars/g) || []).length === 1);
  check("S6 storage failures are answered with 500 STORAGE_FAILED, not a stack trace (upload, switch, removal)", (block.match(/code: "STORAGE_FAILED"/g) || []).length === 3);
  check("S7 pictures are returned only as data: URLs of the stored type", /`data:\$\{row\.mime\};base64,/.test(block));
  check("S8 /api/me/avatar responses are never cached (security-headers no-store covers /api/me/*)", require("../security-headers").isNoStorePath("/api/me/avatar"));

  // ---------- review pictures (migration 012, 2026-11-23) ----------
  const big = (await avatar.processUpload(await solid(800, 800, "#225588").jpeg().toBuffer())).image;
  avatar._reviewThumbCache.clear();
  const t1 = await avatar.reviewThumbDataUrl(41, big, new Date("2026-11-23T10:00:00Z"));
  const tm = t1 && await sharp(Buffer.from(t1.split(",")[1], "base64")).metadata();
  check("V1 a review thumbnail is a 96 x 96 WebP data: URL with no metadata, a few KB",
    /^data:image\/webp;base64,[A-Za-z0-9+/]+=*$/.test(t1 || "") && tm.width === 96 && tm.height === 96 && !tm.exif && !tm.icc && t1.length < 12000, t1 && t1.length);
  check("V2 the same picture version is served from the cache", avatar.cachedReviewThumb(41, new Date("2026-11-23T10:00:00Z")) === t1);
  const other = (await avatar.processUpload(await solid(800, 800, "#bb3311").jpeg().toBuffer())).image;
  const t2 = await avatar.reviewThumbDataUrl(41, other, new Date("2026-11-23T11:00:00Z"));
  check("V3 a replaced picture (new updated_at) gives a new thumbnail and drops the old version from the cache",
    t2 && t2 !== t1 && avatar.cachedReviewThumb(41, new Date("2026-11-23T10:00:00Z")) === undefined && avatar.cachedReviewThumb(41, new Date("2026-11-23T11:00:00Z")) === t2);
  const origErr2 = console.error; console.error = () => {};
  const t3 = await avatar.reviewThumbDataUrl(42, Buffer.from("not an image"), new Date());
  console.error = origErr2;
  check("V4 a corrupt stored image gives null (the page shows initials) and is not cached", t3 === null && avatar.cachedReviewThumb(42, new Date()) === undefined);
  const pub = SERVER.slice(SERVER.indexOf("async function reviewAuthorAvatars"), SERVER.indexOf('app.get("/api/reviews/highlights"'));
  check("V5 only authors who turned the switch on: every picture query filters show_on_reviews = 1",
    (pub.match(/FROM user_avatars WHERE show_on_reviews = 1 AND user_id IN \(\?\)/g) || []).length === 2 && !/FROM user_avatars WHERE (?!show_on_reviews = 1)/.test(pub));
  check("V6 a picture failure never breaks the review list (caught; initials instead)", /\} catch \(err\) \{\n    console\.error\("review pictures unavailable:", err\.message\);/.test(pub));
  const hl = SERVER.slice(SERVER.indexOf('app.get("/api/reviews/highlights"'), SERVER.indexOf("// The signed-in customer's own review of a product"));
  check("V7 homepage highlights: avatar per review, user_id read but never sent, no email/account fields",
    /avatar: pictures\.get\(r\.user_id\) \|\| null,/.test(hl) && !/\buser_id:|userId:|email/.test(hl.slice(hl.indexOf("res.json(")) ));
  const pdp = SERVER.slice(SERVER.indexOf('app.get("/api/products/:id/reviews"'), SERVER.indexOf("// ---------- Review integrity")).replace(/^\s*\/\/.*$/gm, "");
  check("V8 product reviews: explicit columns (no reviews.*), user_id stripped from every row, pictures only for an active product",
    !/reviews\.\*/.test(pdp) && /res\.json\(rows\.map\(\(\{ user_id, \.\.\.review \}\) => \(\{ \.\.\.review, avatar: pictures\.get\(user_id\) \|\| null \}\)\)\);/.test(pdp)
    && /SELECT id FROM products WHERE id = \? AND deleted_at IS NULL/.test(pdp) && /WHERE reviews\.product_id = \? AND reviews\.hidden = 0/.test(pdp));
  const vis = SERVER.slice(SERVER.indexOf('app.put("/api/me/avatar/visibility"'), SERVER.indexOf('app.delete("/api/me/avatar"'));
  check("V9 the switch: signed-in only, a real boolean, own row only, 404 without a picture",
    /app\.put\("\/api\/me\/avatar\/visibility", requireAuth,/.test(vis) && /if \(typeof value !== "boolean"\)/.test(vis)
    && /UPDATE user_avatars SET show_on_reviews = \? WHERE user_id = \?", \[value \? 1 : 0, req\.user\.id\]/.test(vis) && /code: "NO_PICTURE"/.test(vis));
  check("V10 replacing a picture keeps the choice (the upsert never touches show_on_reviews)",
    !/ON DUPLICATE KEY UPDATE[^;]*show_on_reviews/.test(block) && /INSERT INTO user_avatars \(user_id, mime, image, width, height, byte_size\)/.test(block));

  console.log(`\n${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
