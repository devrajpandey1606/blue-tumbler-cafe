/* The rules for a valid order and booking. The page and the server both use this file,
   so prices and totals are always worked out from menu.js, never from what a browser sends. */
const CORE = (() => {
  const ORDER_STEPS = ["new", "preparing", "ready", "collected", "cancelled"];
  const BOOKING_STEPS = ["new", "confirmed", "declined"];
  const clean = (s, most) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, most);
  const fail = (message) => { const e = new Error(message); e.customer = true; throw e; };

  function person(input) {
    const name = clean(input.name, 60), phone = clean(input.phone, 20);
    if (name.length < 2) fail("Please add your name.");
    if (!/^\+?[\d\s()-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ""))) fail("Please add a phone number with 7 to 15 digits.");
    return { name, phone };
  }
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z")) && new Date(s + "T12:00:00Z").toISOString().startsWith(s);
  function within(date, minutes, hours, spare) {
    const day = new Date(date + "T12:00:00Z").getUTCDay(), [a, b] = day === 0 || day === 6 ? hours.weekend : hours.week;
    return minutes >= a * 60 && minutes <= b * 60 - spare;
  }
  // The cafe's own clock, wherever the customer or the server is
  function clockAt(zone, when) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(when).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, minutes: +p.hour * 60 + +p.minute };
  }
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const code = (start, id) => start + id.replace(/[^a-z0-9]/gi, "").slice(0, 5).toUpperCase();

  // One line of an order. Food is just its name; a drink is "name|size|vessel|extra+extra"
  function line(key, { MENU, SERVE }) {
    const [name, size = "small", vessel = "glass", more = "", ...rest] = String(key).split("|");
    const section = Object.keys(MENU).find((s) => MENU[s].some((i) => i[0] === name));
    if (!section) fail("Something in this order is no longer on the menu.");
    const price = MENU[section].find((i) => i[0] === name)[1], has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    if (!SERVE.drinks.includes(section)) { if (key !== name) fail("Something in this order could not be read."); return { name, detail: "", text: name, price }; }
    const extras = more ? more.split("+") : [];
    if (rest.length || !has(SERVE.sizes, size) || !has(SERVE.vessels, vessel) || new Set(extras).size !== extras.length || extras.some((x) => !has(SERVE.extras, x)) || (extras.length && !SERVE.extrasFor.includes(name))) fail("Please choose a cup and size from the list.");
    const added = extras.map((x) => SERVE.extras[x].toLowerCase()), last = added.pop();
    const detail = `${SERVE.sizes[size].name}, ${SERVE.vessels[vessel].name.toLowerCase()}${last ? `, with ${added.length ? added.join(", ") + " and " : ""}${last}` : ""}`;
    return { name, detail, text: `${name} (${detail.toLowerCase()})`, price: price + SERVE.sizes[size].extra };
  }

  function order(input, site, id, when = new Date()) {
    const { HOURS, ZONE } = site;
    const items = Object.entries(input?.items || {}).map(([key, qty]) => {
      const one = line(key, site);
      if (!Number.isInteger(qty) || qty < 1 || qty > 20) fail("Please order between 1 and 20 of each item.");
      return { name: one.text, qty, price: one.price };
    });
    if (!items.length) fail("Your order is empty.");
    const who = person(input), now = clockAt(ZONE, when);
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(String(input.pickup)), mins = m ? +m[2] * 60 + +m[3] : -1;
    if (!m || !isDate(m[1]) || +m[3] > 59 || !within(m[1], mins, HOURS, 15)) fail("Please choose a pickup time while we are open.");
    const ahead = daysBetween(now.date, m[1]);
    if (ahead < 0 || ahead > 1 || (ahead === 0 && mins < now.minutes)) fail("That pickup time has passed. Please choose a later one.");
    const online = input.pay === "online";
    return {
      id, code: code("BT-", id), created: when.toISOString(), status: "new", ...who, items,
      total: items.reduce((s, i) => s + i.qty * i.price, 0), pickup: input.pickup,
      payment: { method: online ? "online" : "counter", state: online ? "pending" : "unpaid" }
    };
  }

  function booking(input, { HOURS, ZONE }, id, when = new Date()) {
    const who = person(input || {}), now = clockAt(ZONE, when), date = String(input.date), guests = Number(input.guests);
    const t = /^(1[0-2]|[1-9]):(00|30) (am|pm)$/.exec(String(input.time)), mins = t ? ((+t[1] % 12) + (t[3] === "pm" ? 12 : 0)) * 60 + +t[2] : -1;
    if (!isDate(date)) fail("Please choose a date.");
    if (!within(date, mins, HOURS, 60)) fail("Please choose a time while we are open.");
    const ahead = daysBetween(now.date, date);
    if (ahead < 0 || (ahead === 0 && mins <= now.minutes)) fail("That time has passed. Please choose a later one.");
    if (ahead > 90) fail("We take bookings up to 90 days ahead.");
    if (!Number.isInteger(guests) || guests < 1 || guests > 8) fail("Please choose 1 to 8 guests.");
    return { id, code: code("TB-", id), created: when.toISOString(), status: "new", ...who, date, time: input.time, guests };
  }

  // What staff may change
  function change(kind, doc, input) {
    const out = {};
    if (input.status !== undefined) {
      if (!(kind === "orders" ? ORDER_STEPS : BOOKING_STEPS).includes(input.status)) fail("Unknown status.");
      out.status = input.status;
    }
    if (kind === "orders" && input.paid !== undefined) {
      if (doc.payment.method === "online") fail("Online payments are marked paid by the payment company only.");
      out.payment = { ...doc.payment, state: input.paid ? "paid" : "unpaid" };
    }
    return out;
  }
  return { line, order, booking, change, ORDER_STEPS, BOOKING_STEPS };
})();
if (typeof module !== "undefined") module.exports = CORE;
