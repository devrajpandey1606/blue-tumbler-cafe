/* The staff screen: use the link in the footer, or add #staff to the page's address. */
(() => {
  const NAMES = { new: "New", preparing: "Preparing", ready: "Ready to collect", collected: "Collected", cancelled: "Cancelled", confirmed: "Confirmed", declined: "Declined" };
  const box = $("staff"), lists = { orders: null, bookings: null };
  let kind = "orders", stops = [], drawn = "", turn = 0;

  const day = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const time = (t) => { const [h, m] = t.split(":").map(Number); return clock(h * 60 + m); };
  const say = (text) => { $("staff-note").textContent = text; };

  function row(d) {
    const li = el("li"), info = el("div"), tools = el("div", undefined, "tools"), step = el("select");
    li.dataset.status = d.status;
    info.append(el("h3", `${d.code}, ${d.name}`), el("p", d.phone));
    if (kind === "orders") {
      const paid = d.payment.state === "paid" ? "paid" : d.payment.method === "online" ? "online payment not finished" : "pays at the counter", [date, t] = d.pickup.split("T");
      info.append(el("p", d.items.map((i) => `${i.qty} × ${i.name}`).join(", ")), el("p", `Pickup ${day(date)}, ${time(t)}. ₹${d.total}, ${paid}`));
    } else info.append(el("p", `${d.guests} ${d.guests === 1 ? "guest" : "guests"}, ${day(d.date)} at ${d.time}`));
    const save = async (input) => {
      try { await Store.update(kind, d, input); say("Saved."); }
      catch { say("That change wasn't saved. Please try again."); step.value = d.status; }
    };
    step.setAttribute("aria-label", "Status of " + d.code);
    for (const s of kind === "orders" ? CORE.ORDER_STEPS : CORE.BOOKING_STEPS) { const o = el("option", NAMES[s]); o.value = s; step.append(o); }
    step.value = d.status; step.onchange = () => save({ status: step.value });
    tools.append(step);
    if (kind === "orders" && d.payment.method === "counter") {
      const b = el("button", d.payment.state === "paid" ? "Undo paid" : "Mark as paid", "btn line");
      b.type = "button"; b.onclick = () => save({ paid: d.payment.state !== "paid" }); tools.append(b);
    }
    li.append(info, tools); return li;
  }
  function draw() {
    document.querySelectorAll("#staff-tabs button").forEach((b) => {
      const fresh = (lists[b.dataset.kind] || []).filter((d) => d.status === "new").length;
      b.setAttribute("aria-pressed", String(b.dataset.kind === kind));
      b.textContent = (b.dataset.kind === "orders" ? "Orders" : "Bookings") + (fresh ? ` (${fresh} new)` : "");
    });
    const list = lists[kind], now = kind + JSON.stringify(list);
    if (!list || now === drawn) return;
    drawn = now;
    $("staff-list").replaceChildren(...(list.length ? list.map(row) : [el("li", `No ${kind} yet. New ones appear here by themselves.`)]));
  }
  function stop() { turn++; stops.forEach((f) => f()); stops = []; drawn = ""; lists.orders = lists.bookings = null; }
  async function start() {
    stop(); const mine = turn;
    $("staff-list").replaceChildren(el("li", "Loading…")); say("");
    const where = await Store.mode();
    if (mine !== turn) return;
    $("staff-login").hidden = where !== "server";
    if (where === "device") say("Test mode: this shows only what was sent from this browser.");
    if (where === "cloud") say("Only this page's owner and Editors see everyone's orders here.");
    for (const k of ["orders", "bookings"]) {
      const off = await Store.watch(k, (l) => { if (mine === turn) { lists[k] = l; draw(); } }, (e) => {
        if (mine !== turn) return;
        if (e.status === 401) { stop(); $("staff-list").replaceChildren(); say("Enter the staff code to see orders."); }
        else say(e.customer ? e.message : "Orders can't be reached right now, so this list may be out of date.");
      });
      if (mine !== turn) return off();
      stops.push(off);
    }
  }
  $("staff-login").onsubmit = (e) => { e.preventDefault(); Store.setStaffCode($("staff-code").value); $("staff-code").value = ""; start(); };
  for (const k of ["orders", "bookings"]) {
    const b = el("button"); b.type = "button"; b.dataset.kind = k; b.onclick = () => { kind = k; draw(); }; $("staff-tabs").append(b);
  }
  function open() { if (!box.open) { box.showModal(); draw(); start(); } }
  $("staff-close").onclick = () => box.close();
  box.onclose = stop;
  $("staff-open").onclick = (e) => { e.preventDefault(); open(); };
  addEventListener("hashchange", () => { if (location.hash === "#staff") open(); });
  if (location.hash === "#staff") open();
})();
