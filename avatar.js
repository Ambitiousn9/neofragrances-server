// avatar.js — customer profile-picture processing (P3.15 / R9, Stage A2, 2026-11-23).
//
// Every upload is fully decoded and re-encoded by sharp (owner decision: server-side processing), so
// what is stored is always a fresh 512 x 512 WebP with NO metadata (EXIF/GPS/ICC/XMP are not copied).
// The accepted input formats are recognised from the file's own bytes (magic numbers), never from a
// file name or a browser-supplied MIME type. sharp is loaded lazily: if it cannot load on a host, only
// the picture routes report "temporarily unavailable" — the rest of the API keeps running.

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;      // raw upload cap (checked before decoding)
const MAX_INPUT_PIXELS = 24 * 1000 * 1000;     // decompression-bomb guard (e.g. 6000 x 4000)
const OUTPUT_SIZE = 512;                        // stored picture: square, this many pixels a side
const OUTPUT_QUALITY = 82;
const STORED_MIME = "image/webp";

let sharpModule; // undefined = not tried yet, null = failed to load
function loadSharp() {
  if (sharpModule === undefined) {
    try { sharpModule = require("sharp"); } catch (err) { console.error("sharp could not be loaded:", err.message); sharpModule = null; }
  }
  return sharpModule;
}

// Content sniffing: JPEG, PNG and WebP only (what phone cameras and browsers produce).
function sniffFormat(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

class AvatarError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

// Returns { image, mime, width, height, byteSize } or throws AvatarError.
async function processUpload(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) throw new AvatarError(400, "EMPTY", "Please choose an image to upload.");
  if (buf.length > MAX_UPLOAD_BYTES) throw new AvatarError(413, "TOO_LARGE", "That image is too large. Please choose one under 5 MB.");
  const format = sniffFormat(buf);
  if (!format) throw new AvatarError(415, "UNSUPPORTED", "Please upload a JPEG, PNG or WebP image.");
  const sharp = loadSharp();
  if (!sharp) throw new AvatarError(503, "UNAVAILABLE", "Profile pictures are temporarily unavailable. Please try again later.");
  try {
    const input = sharp(buf, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error", animated: false });
    const meta = await input.metadata();
    if (meta.format !== format) throw new AvatarError(415, "UNSUPPORTED", "Please upload a JPEG, PNG or WebP image.");
    const image = await input
      .rotate() // apply the camera's orientation, then drop it with the rest of the metadata
      .resize(OUTPUT_SIZE, OUTPUT_SIZE, { fit: "cover", position: "attention" })
      .webp({ quality: OUTPUT_QUALITY })
      .toBuffer();
    return { image, mime: STORED_MIME, width: OUTPUT_SIZE, height: OUTPUT_SIZE, byteSize: image.length };
  } catch (err) {
    if (err instanceof AvatarError) throw err;
    // sharp could not decode it: corrupt, truncated, over the pixel limit, or not really an image.
    throw new AvatarError(422, "INVALID_IMAGE", "We couldn't read that image. Please try a different photo.");
  }
}

// ---------- Review thumbnails (2026-11-23, migration 012) ----------
// Published reviews show a small copy of the author's picture, only when the author has turned on
// "Show my picture on my published reviews". The stored 512 x 512 WebP is shrunk to 96 x 96 (about
// 2-4 KB) so the public review lists stay light, and returned as a data: URL (no image URL, no account
// id, nothing cross-origin: the storefront CSP already allows data: images). Results are cached per
// (user, picture version); a replaced picture has a new updated_at, so the cache never serves an old
// one. Any failure (sharp missing, corrupt image) gives null and the page shows the initials.
const REVIEW_THUMB_SIZE = 96;
const REVIEW_THUMB_QUALITY = 78;
const REVIEW_THUMB_CACHE_MAX = 500;
const reviewThumbCache = new Map();

const reviewThumbKey = (userId, updatedAt) => `${userId}:${updatedAt instanceof Date ? updatedAt.getTime() : String(updatedAt)}`;
// The cached thumbnail for this picture version, or undefined (so callers can skip reading the image).
const cachedReviewThumb = (userId, updatedAt) => reviewThumbCache.get(reviewThumbKey(userId, updatedAt));

async function reviewThumbDataUrl(userId, image, updatedAt) {
  const key = reviewThumbKey(userId, updatedAt);
  if (reviewThumbCache.has(key)) return reviewThumbCache.get(key);
  const sharp = loadSharp();
  if (!sharp) return null;
  let url = null;
  try {
    const out = await sharp(Buffer.from(image), { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" })
      .resize(REVIEW_THUMB_SIZE, REVIEW_THUMB_SIZE, { fit: "cover" })
      .webp({ quality: REVIEW_THUMB_QUALITY })
      .toBuffer();
    url = `data:image/webp;base64,${out.toString("base64")}`;
  } catch (err) {
    console.error("review thumbnail failed:", err.message);
    return null; // not cached: a later request may succeed
  }
  for (const k of reviewThumbCache.keys()) if (k.startsWith(`${userId}:`)) reviewThumbCache.delete(k); // older versions
  if (reviewThumbCache.size >= REVIEW_THUMB_CACHE_MAX) reviewThumbCache.delete(reviewThumbCache.keys().next().value);
  reviewThumbCache.set(key, url);
  return url;
}

module.exports = { processUpload, sniffFormat, AvatarError, MAX_UPLOAD_BYTES, MAX_INPUT_PIXELS, OUTPUT_SIZE, STORED_MIME, _loadSharp: loadSharp,
  reviewThumbDataUrl, cachedReviewThumb, REVIEW_THUMB_SIZE, _reviewThumbCache: reviewThumbCache };
