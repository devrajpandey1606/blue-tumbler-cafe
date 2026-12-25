/* Where orders and bookings go. Three ways, picked automatically:
   1. Your own server (server/server.js): set BACKEND.server to true.
   2. On claude.ai: the page's private database. Only the owner and Editors can read what customers send.
   3. Neither available: kept in this browser only, and the page says so. */
const BACKEND = { server: false, url: "" };   // url: leave empty when the server also serves this page

/* Online payment. Turn this on only after server/payments.js is filled in.
   The customer is sent to the payment company's own page, and only that company's
   signed message to the server can mark an order as paid. */
const PAYMENT = { enabled: false, label: "Pay online (UPI or card)" };

const Store = (() => {
  const newId = () => crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const site = { MENU, HOURS, ZONE, SERVE }, KEY = "blue-tumbler-";
  const trouble = (message, status) => Object.assign(new Error(message), { customer: true, status });
  let staffCode = "";

  const cloud = (async () => {
    if (BACKEND.server || !window.claude?.use) return null;
    const wait = new Promise((r) => setTimeout(r, 12000, null));
    const both = Promise.all([window.claude.use("db"), window.claude.use("user")]).then(async ([db, user]) => {
      const me = db && user ? await user.id() : null;
      return me ? { db, me } : null;
    });
    return Promise.race([both, wait]);
  })().catch(() => null);
  const mode = async () => (BACKEND.server ? "server" : (await cloud) ? "cloud" : "device");

  async function call(path, method = "GET", body) {
    const headers = { "content-type": "application/json" };
    if (staffCode) headers["x-staff-code"] = staffCode;
    const r = await fetch(BACKEND.url + path, { method, headers, body: body && JSON.stringify(body) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw trouble(out.error || "The cafe's server didn't answer. Please try again.", r.status);
    return out;
  }
  const local = {
    read(kind) { try { return JSON.parse(localStorage.getItem(KEY + kind)) || []; } catch { return []; } },
    write(kind, list) { try { localStorage.setItem(KEY + kind, JSON.stringify(list.slice(0, 100))); return true; } catch { return false; } }
  };

  // kind is "orders" or "bookings". Gives back { doc, where }
  async function send(kind, input) {
    const doc = CORE[kind === "orders" ? "order" : "booking"](input, site, newId()), where = await mode();
    if (where === "server") return { doc: await call("/api/" + kind, "POST", input), where };
    if (where === "cloud") {
      const { db, me } = await cloud, ref = db.doc(kind + "/" + me), had = await ref.get();
      if (had.exists) await ref.update({ list: { [doc.id]: doc } }); else await ref.set({ list: { [doc.id]: doc } });
      return { doc, where };
    }
    if (!local.write(kind, [doc, ...local.read(kind)])) throw trouble("This browser won't let the page save anything, so nothing was sent.");
    return { doc, where };
  }

  // For staff: calls next with the full list, newest first, whenever it changes. Gives back a function that stops it
  async function watch(kind, next, error) {
    const where = await mode(), sorted = (l) => l.sort((a, b) => (a.created < b.created ? 1 : -1));
    if (where === "cloud") {
      const { db } = await cloud;
      return db.collection(kind).onSnapshot((snap) => next(sorted(snap.docs.flatMap((s) => Object.values(s.data()?.list || {}).map((d) => ({ ...d, owner: s.id }))))), error);
    }
    const look = async () => { try { next(sorted(where === "server" ? await call("/api/staff/" + kind) : local.read(kind))); } catch (e) { error(e); } };
    await look();
    const timer = setInterval(look, where === "server" ? 10000 : 2000);
    return () => clearInterval(timer);
  }
  async function update(kind, doc, input) {
    const where = await mode();
    if (where === "server") return call(`/api/staff/${kind}/${doc.id}`, "PATCH", input);
    const part = CORE.change(kind, doc, input);
    if (where === "cloud") return (await cloud).db.doc(kind + "/" + doc.owner).update({ list: { [doc.id]: part } });
    local.write(kind, local.read(kind).map((d) => (d.id === doc.id ? { ...d, ...part } : d)));
  }
  async function payOnline(doc) {
    const { url } = await call("/api/payments/start", "POST", { id: doc.id });
    if (!/^https:\/\//.test(url)) throw trouble("The payment page didn't open.");
    location.assign(url);
  }
  return { send, watch, update, payOnline, mode, setStaffCode(c) { staffCode = c; } };
})();
