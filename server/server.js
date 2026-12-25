/* Blue Tumbler server. Needs Node 18 or newer and nothing else.
   Set STAFF_CODE to a secret of at least 12 characters, then run: node server/server.js */
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const CORE = require("../core.js"), site = require("../menu.js"), payments = require("./payments.js");

const PORT = Number(process.env.PORT) || 3000, STAFF = process.env.STAFF_CODE || "";
const SITE = path.join(__dirname, ".."), DATA = process.env.DATA_DIR || path.join(__dirname, "data");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png", ".woff2": "font/woff2" };

// ---------- Storage: one JSON file per list, swapped in one go so a crash can't leave half a file ----------
const lists = {}, saving = {};
fs.mkdirSync(DATA, { recursive: true });
for (const kind of ["orders", "bookings"]) {
  const file = path.join(DATA, kind + ".json");
  lists[kind] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
}
function save(kind) {
  const file = path.join(DATA, kind + ".json");
  saving[kind] = (saving[kind] || Promise.resolve()).catch(() => {}).then(async () => {
    await fs.promises.writeFile(file + ".new", JSON.stringify(lists[kind]));
    await fs.promises.rename(file + ".new", file);
  });
  return saving[kind];
}

// ---------- Helpers ----------
const no = (status, message) => Object.assign(new Error(message), { status });
function reply(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(JSON.stringify(body));
}
async function raw(req) {
  const parts = []; let size = 0;
  for await (const p of req) { size += p.length; if (size > 50000) throw no(413, "That is too large."); parts.push(p); }
  return Buffer.concat(parts);
}
async function json(req) {
  if (!String(req.headers["content-type"]).startsWith("application/json")) throw no(415, "Please send JSON.");
  const body = await raw(req); let v;
  try { v = JSON.parse(body.toString("utf8")); } catch { throw no(400, "That could not be read."); }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw no(400, "That could not be read.");
  return v;
}
// Slows down spam and code guessing: 20 tries per visitor every 10 minutes
const tries = new Map();
function limit(req, what) {
  const key = what + req.socket.remoteAddress, now = Date.now(), recent = (tries.get(key) || []).filter((t) => now - t < 6e5);
  if (recent.length >= 20) throw no(429, "Too many tries. Please wait a few minutes.");
  recent.push(now); tries.set(key, recent);
  if (tries.size > 5000) for (const [k, v] of tries) if (now - v[v.length - 1] > 6e5) tries.delete(k);
}
const digest = (s) => crypto.createHash("sha256").update(String(s)).digest();
function staffOnly(req) {
  if (STAFF.length < 12) throw no(503, "Set STAFF_CODE to at least 12 characters to use the staff screen.");
  if (!crypto.timingSafeEqual(digest(req.headers["x-staff-code"] || ""), digest(STAFF))) { limit(req, "code"); throw no(401, "Wrong staff code."); }
}

// ---------- Requests ----------
async function api(req, res, url) {
  const [, , a, b, c] = url.split("/"), is = (m) => req.method === m;
  if (is("POST") && (a === "orders" || a === "bookings") && !b) {
    limit(req, a);
    const input = await json(req);
    if (a === "orders" && input.pay === "online" && !payments.enabled) throw no(400, "Online payment isn't available yet. Please pay at the counter.");
    const doc = CORE[a === "orders" ? "order" : "booking"](input, site, crypto.randomUUID());
    lists[a].unshift(doc); await save(a);
    return reply(res, 201, doc);
  }
  if (a === "staff" && (b === "orders" || b === "bookings")) {
    staffOnly(req);
    if (is("GET") && !c) return reply(res, 200, lists[b].slice(0, 200));
    const doc = lists[b].find((d) => d.id === c);
    if (is("PATCH") && doc) { Object.assign(doc, CORE.change(b, doc, await json(req))); await save(b); return reply(res, 200, doc); }
  }
  if (is("POST") && a === "payments" && payments.enabled) {
    if (b === "start") {
      limit(req, "pay");
      const { id } = await json(req), doc = lists.orders.find((d) => d.id === id);
      if (!doc || doc.payment.method !== "online" || doc.payment.state === "paid") throw no(404, "There is nothing to pay for this order.");
      return reply(res, 200, { url: (await payments.start(doc)).url });
    }
    if (b === "webhook") {
      const paid = await payments.readWebhook(req.headers, await raw(req)), doc = paid && lists.orders.find((d) => d.id === paid.orderId);
      if (doc && doc.payment.method === "online" && Number(paid.amount) === doc.total) {
        doc.payment = { method: "online", state: "paid", reference: String(paid.reference) }; await save("orders");
      }
      return reply(res, 200, { ok: true });
    }
  }
  throw no(404, "Not found.");
}
// Only the page's own files are served, never this folder, its data or the notes
function file(req, res, url) {
  const name = url === "/" ? "/index.html" : url, type = TYPES[path.extname(name)];
  const open = /^\/(?:[\w-]+\.(?:html|js)|photos\/[\w-]+\.(?:jpg|png)|fonts\/[\w-]+\.woff2)$/.test(name);
  if (!type || !open || !["GET", "HEAD"].includes(req.method)) throw no(404, "Not found.");
  fs.readFile(path.join(SITE, name), (err, data) => {
    if (err) return reply(res, 404, { error: "Not found." });
    res.writeHead(200, { "content-type": type, "cache-control": /^\/(photos|fonts)/.test(name) ? "public, max-age=604800" : "no-cache", "x-content-type-options": "nosniff" });
    res.end(req.method === "HEAD" ? undefined : data);
  });
}
async function handler(req, res) {
  const url = req.url.split("?")[0];
  try { if (url.startsWith("/api/")) await api(req, res, url); else file(req, res, url); }
  catch (e) {
    const status = e.status || (e.customer ? 400 : 500);
    if (status === 500) console.error(e);
    if (!res.headersSent) reply(res, status, { error: status === 500 ? "Something went wrong at our end. Please try again." : e.message });
  }
}
module.exports = { handler, lists };
if (require.main === module) http.createServer(handler).listen(PORT, () => console.log(`Blue Tumbler is open at http://localhost:${PORT}`));
