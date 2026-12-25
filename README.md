# Blue Tumbler Cafe

## [Open the website](https://devrajpandey1606.github.io/blue-tumbler-cafe/)

[![The cafe counter with a coffee machine and a tea machine](photos/machines-small.jpg)](https://devrajpandey1606.github.io/blue-tumbler-cafe/)

Pour your own drink, order it for pickup or book a table. This is a demo: the cafe is made up, and orders are saved only in your own browser.

| File | What it does |
| --- | --- |
| `menu.js` | Menu, prices, cups, sizes, ingredients, descriptions, opening hours and social links. Edit this one. |
| `index.html` | The page, ordering, booking and the menus |
| `glass.js` | The two machines and the glass or cup you pour into |
| `backend.js` | Chooses where orders and bookings go |
| `core.js` | Checks every order and booking, and works out totals |
| `staff.js` | The staff screen (footer link "Staff") |
| `server/` | Your own server, for real customers |

## Going live with your own server

1. Install Node 18 or newer on the host.
2. In `backend.js`, set `BACKEND.server` to `true`.
3. Set `STAFF_CODE` to a secret of at least 12 characters, then run `node server/server.js`.
4. Put it behind HTTPS (most hosts do this for you), because orders carry names and phone numbers.

Orders and bookings are stored in `server/data`. Set `DATA_DIR` to keep them on a permanent disk, and back that folder up.
Run only one copy of the server. For several branches or heavy traffic, move the two lists to a database.
Behind a proxy, all visitors share one address, so do the rate limiting in the proxy instead.

## Adding online payment

Follow the three steps at the top of `server/payments.js`. Until then customers pay at the counter.
Only the payment company's signed webhook can mark an online order as paid.

## API

| Request | Use |
| --- | --- |
| `POST /api/orders` | `{ items: { "Cappuccino|large|glass": 2, "Masala chai|small|plastic|ginger+honey": 1, "Brownie": 1 }, name, phone, pickup: "2026-12-24T11:15", pay: "counter" }` |
| `POST /api/bookings` | `{ name, phone, date: "2026-12-25", time: "6:00 pm", guests: 2 }` |
| `GET /api/staff/orders` or `/bookings` | Newest 200. Needs the `x-staff-code` header |
| `PATCH /api/staff/orders/:id` | `{ status }` or `{ paid: true }`. Needs the header |
| `POST /api/payments/start` and `/webhook` | Off until a gateway is added |
