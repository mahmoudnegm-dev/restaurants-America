# Fresh Foods - Restaurant Website & Management System

A complete restaurant website: a public storefront with an online menu, cart, checkout and table reservations, backed by a real Express + SQLite API and a protected admin dashboard where staff manage dishes, orders, reservations and messages.

The design started life as a single HTML/CSS page in this repository. The palette, the Arial typography, the yellow buttons and the yellowgreen accents are kept exactly as they were, and the rest of the site was built around them.

![Fresh Foods home page](screenshots/home.jpg)

## Live preview

**Static preview (GitHub Pages):** <https://mahmoudnegm-dev.github.io/restaurants-America/>

GitHub Pages can only serve files, so on that preview the menu is rendered from the committed `data/menu.json` snapshot and the order, reservation and admin forms explain that they need the API. Run the project locally (below) for the full stack: real orders, real reservations and the admin dashboard.

## What's inside

**Storefront**

- Home, Menu, About, Gallery, Reservations, Contact and Checkout pages.
- A menu split into five sections (19 dishes), each with a photo, description and price, with category tabs and live search.
- Cart in the header with a slide-out drawer, quantity controls and a running total. The cart survives a page reload.
- Checkout for delivery or pickup, with server-side price calculation, 14% VAT already inside the menu prices, a delivery fee of EGP 25 that disappears above EGP 500, and an order code (for example `FF-7UZ5KC`) the guest can look up later.
- Table reservations with date, time and party size, a booking code (`RSV-4LXRN9`), a "check my booking" lookup, and per-slot capacity so a fully booked time is refused.
- Gallery with a keyboard-accessible lightbox, contact form, opening hours and an embedded map.
- Responsive from 390px upwards; the layout was checked at every breakpoint for horizontal overflow.

**Admin dashboard** (`/admin/`, password protected)

- Overview with today's orders, revenue, open tickets, today's reservations and unread messages.
- Menu management: add, edit, delete dishes, toggle availability (sold-out dishes disappear from ordering), feature a dish on the home page.
- Orders: filter by status, expand a ticket to see its lines, delivery address and notes, move it through `pending → confirmed → preparing → ready → completed`.
- Reservations: filter and confirm, seat, complete or cancel a booking.
- Messages: read contact form submissions and mark them read.

## Screenshots

| Home | Menu |
| --- | --- |
| ![Home](screenshots/home.jpg) | ![Menu](screenshots/menu.jpg) |

| Cart | Checkout |
| --- | --- |
| ![Cart](screenshots/cart.jpg) | ![Checkout](screenshots/checkout.jpg) |

| Reservations | Gallery |
| --- | --- |
| ![Reservations](screenshots/reservations.jpg) | ![Gallery](screenshots/gallery.jpg) |

| Admin dashboard | Admin menu |
| --- | --- |
| ![Admin dashboard](screenshots/admin-dashboard.jpg) | ![Admin menu](screenshots/admin-menu.jpg) |

| Admin orders | Admin reservations |
| --- | --- |
| ![Admin orders](screenshots/admin-orders.jpg) | ![Admin reservations](screenshots/admin-reservations.jpg) |

| Mobile home | Mobile menu | Mobile admin |
| --- | --- | --- |
| ![Mobile home](screenshots/mobile-home.jpg) | ![Mobile menu](screenshots/mobile-menu.jpg) | ![Mobile admin](screenshots/mobile-admin.jpg) |

## Tech stack

| Layer | Choice |
| --- | --- |
| Front end | HTML5, CSS3 and plain JavaScript - no framework and no build step, so the pages open straight from disk |
| Back end | Node.js 22 + Express 4 |
| Database | SQLite through Node's built-in `node:sqlite` driver (one npm dependency in total) |
| Auth | scrypt password hashing, HMAC-signed HttpOnly session cookie, 8-hour expiry |
| Tests | `tests/smoke.mjs` boots the real server against a temporary database and exercises every endpoint |

## Project structure

```text
restaurants-America/
├── index.html              Home
├── menu.html               Full menu with tabs and search
├── about.html              Story, values and team
├── gallery.html            Photo grid with lightbox
├── reservations.html       Booking form and lookup
├── contact.html            Contact details, map and form
├── checkout.html           Cart review and order form
├── admin/
│   ├── index.html          Staff sign in
│   └── dashboard.html      Admin dashboard
├── css/
│   ├── site.css            Storefront styles
│   └── admin.css           Dashboard styles
├── js/
│   ├── api.js              API client with the static menu fallback
│   ├── cart.js             Cart state, drawer and badge
│   ├── dish-card.js        Shared dish card renderer
│   ├── home.js  menu.js  checkout.js  reservations.js  contact.js  gallery.js
│   ├── admin.js  admin-login.js
│   └── site.js             Navigation, toasts, small shared helpers
├── server/
│   ├── index.js            Express app, static hosting, security headers
│   ├── routes.js           Public and admin API
│   ├── db.js               Schema and connection
│   ├── seed.js             Seeding and the data/menu.json export
│   ├── seed-data.js        The 19 dishes
│   ├── auth.js             Password hashing and session cookies
│   └── validate.js         Request validation
├── data/
│   └── menu.json           Static menu snapshot used by the GitHub Pages preview
├── tests/smoke.mjs         API smoke test
├── screenshots/
└── images/
```

## Getting started

Requirements: **Node.js 22.5 or newer** (for `node:sqlite`).

```bash
git clone https://github.com/mahmoudnegm-dev/restaurants-America.git
cd restaurants-America
npm install
npm start
```

Then open:

- Storefront: <http://localhost:3000>
- Admin dashboard: <http://localhost:3000/admin/>

The database is created and seeded on the first start, in `data/restaurant.db` (git-ignored). To reset the menu to the shipped 19 dishes:

```bash
npm run seed -- --force
```

### Configuration

Copy `.env.example` to `.env` and adjust, or export the variables before starting:

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `DB_PATH` | `data/restaurant.db` | SQLite file |
| `ADMIN_USERNAME` | `admin` | Dashboard username |
| `ADMIN_PASSWORD` | `FreshFoods!2026` | Dashboard password, hashed with scrypt on first seed |
| `SESSION_SECRET` | generated into `data/.session-secret` | Key used to sign session cookies |

### Admin credentials

The demo seeds one staff account:

```text
URL:      http://localhost:3000/admin/
Username: admin
Password: FreshFoods!2026
```

Change it before putting the site anywhere public: set `ADMIN_PASSWORD` **before the first start**, or delete `data/restaurant.db` and start again. Nothing secret is committed - the database, the session secret and `.env` are all git-ignored.

## API reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | - | Service check |
| `GET` | `/api/menu` | - | Categories with their dishes |
| `POST` | `/api/orders` | - | Place an order; prices and totals are recalculated on the server |
| `GET` | `/api/orders/:reference` | - | Order status by code |
| `POST` | `/api/reservations` | - | Request a table |
| `GET` | `/api/reservations/:reference` | - | Reservation status by code |
| `POST` | `/api/contact` | - | Contact form message |
| `POST` | `/api/admin/login` | - | Sign in, sets the `ff_admin` cookie |
| `POST` | `/api/admin/logout` | cookie | Sign out |
| `GET` | `/api/admin/me` | cookie | Current session |
| `GET` | `/api/admin/overview` | cookie | Today's stats and recent activity |
| `GET` | `/api/admin/menu` | cookie | Full menu including sold-out dishes |
| `GET` | `/api/admin/categories` | cookie | Category list |
| `POST` | `/api/admin/menu-items` | cookie | Create a dish |
| `PUT` | `/api/admin/menu-items/:id` | cookie | Update a dish |
| `DELETE` | `/api/admin/menu-items/:id` | cookie | Delete a dish |
| `GET` | `/api/admin/orders` | cookie | Orders, optional `?status=` |
| `PATCH` | `/api/admin/orders/:id` | cookie | Change an order's status |
| `GET` | `/api/admin/reservations` | cookie | Reservations, optional `?status=` |
| `PATCH` | `/api/admin/reservations/:id` | cookie | Change a reservation's status |
| `GET` | `/api/admin/messages` | cookie | Contact messages |
| `PATCH` | `/api/admin/messages/:id` | cookie | Mark a message read or unread |

Example:

```bash
curl -X POST http://localhost:3000/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"name":"Sara","phone":"01023456789","fulfilment":"pickup","items":[{"id":1,"quantity":2}]}'
```

## Database

| Table | Holds |
| --- | --- |
| `categories` | The five menu sections |
| `menu_items` | Dishes: name, description, price, image, badge, availability, featured flag |
| `orders` / `order_items` | Orders with a price snapshot per line, totals, fulfilment and status |
| `reservations` | Table requests with date, time, party size and status |
| `messages` | Contact form submissions |
| `admin_users` | Staff accounts (scrypt hashes only) |

## Testing

```bash
npm test
```

`tests/smoke.mjs` starts the real server on a random port against a throwaway SQLite file and runs **47 checks**: menu shape, order totals recalculated from the database, empty carts, missing addresses, unknown dishes, sold-out dishes, past and out-of-hours reservations, full slots, contact validation, admin authentication (wrong password, missing cookie), menu CRUD, order and reservation status changes, message handling, and that the server source and the database file are not served.

The interface was also exercised in a real browser at 1440×900 and 390×844: adding dishes to the cart, placing an order, booking a table and looking it up, sending a message, opening the lightbox, signing in, adding, editing and deleting a dish, moving an order forward and confirming a reservation - with no console errors and no horizontal overflow on any page.

## Security notes

- Every query is parameterised; the order total is always recalculated on the server, never trusted from the browser.
- Inputs are validated and length-capped on the server (`server/validate.js`), and images must be a local `images/` file or an `https` URL.
- Passwords are hashed with scrypt and compared in constant time; sessions are signed cookies (`HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS) that expire after eight hours.
- The public write endpoints are rate limited per IP, and admin sign-in is limited more strictly.
- Responses carry a Content-Security-Policy, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`; the server source, `package.json` and the database file are not served.
- No API keys, passwords or `.env` files are committed.

## Notes

- The restaurant is set in Cairo, Egypt: the address is on Baghdad Street in Heliopolis, prices are in Egyptian pounds (EGP) and include 14% VAT, and delivery is EGP 25, free from EGP 500.
- The dishes, reviews and opening hours are demo content. The address, phone number and email are placeholders for the project owner; swap them for the restaurant's real details before any real use.
- Product photography ships with the repository in `images/`.
- The GitHub Pages preview is read-only by design: it uses `data/menu.json`, which is regenerated by `npm run seed` / `npm run export:menu`.

## Author

**Mahmoud Mohamed Nagm**

- GitHub: [@mahmoudnegm-dev](https://github.com/mahmoudnegm-dev)
- Email: <Mahmoud.Mohammed.24117@gmail.com>
- WhatsApp: [+20 100 582 4568](https://wa.me/201005824568)

Designed and built by Eng. Mahmoud Negm.
