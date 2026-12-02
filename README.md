# LiBakes

A working order system for Linet’s homemade rum plum cakes and brownies. Includes a mobile-friendly customer shop and a protected bakery admin panel.

## Run locally

Requires Node.js 22.13 or newer and npm.

```sh
npm install
cp .env.example .env.local
npm run admin:create
npm run dev
```

The admin creation command asks for a name, email, and password of at least 12 characters. The password is hidden while typing and stored as a salted hash. There are no default admin credentials. Public account registration creates customer accounts only.

- Shop: [http://127.0.0.1:3000](http://127.0.0.1:3000)
- Admin: [http://127.0.0.1:3000/admin](http://127.0.0.1:3000/admin)

If your company requires a package mirror, use its approved npm registry and trusted certificate configuration. The lockfile uses standard public npm package URLs.

## Before accepting orders

Sign in at `/admin`, then:

1. Open **Products** and set actual prices for 250 g, 500 g, and 1 kg. A blank price disables ordering for that weight. Hide an entire product using **Visible on the menu**.
2. Upload Linet’s own product photos. Included photos are AI-generated illustrations of the products.
3. Open **Bakery settings** and enter the pickup address, UPI ID/payee, preparation lead time, and delivery fee. UPI stays disabled until an ID is configured. The delivery fee applies equally to Porter and direct drop; pickup is free.

Both products start without prices to avoid accidentally taking orders at invented prices. No real payment details are preconfigured. The initial lead time is one day and can be changed in admin. Requested dates use India time and are subject to the baker’s acceptance.

## Customer flow

Customers choose a weight and add items to their bag, then sign in or check out as guests. Name, email, phone, address, requested date, delivery method, and payment method are collected. Address remains mandatory for guest pickup orders too.

Cash and direct UPI are supported. UPI checkout displays the configured payee and collects a transaction ID. An order always starts **unpaid** until an administrator verifies the payment. There is no payment gateway and no automatic verification or charge.

Guests receive a private tracking link on the confirmation screen. They must save it; anyone with that link can view the order. Signed-in customers can see their own order history. Confirmation emails and SMS are not sent.

## Admin flow

The admin sees every order and can filter by status, payment, requested date, or customer details. Order detail includes items, totals, contacts, address, UPI reference, and a timeline.

Fulfillment statuses: pending, accepted, baking, baked, out for delivery, delivered, and cancelled. Payment method and paid/unpaid are managed independently. Cancellation does not automatically refund or change a verified payment. Porter is a delivery choice; the app does not book a courier.

Products and photos can be added or updated. Past orders keep the purchased names, weights, and prices even after the menu changes. Customer passwords are hashed; sessions use hashed random tokens and HttpOnly cookies. Admin permissions and order ownership are checked on the server.

## Storage and deployment

The app uses Next.js, React, TypeScript, and Node’s built-in SQLite. `LIBAKES_DATA_DIR` defaults to `./data` and contains `libakes.db`, any SQLite journal files, and `uploads/`. Never commit this directory or `.env.local`.

Use **one persistent Node server** with a writable data volume. This configuration is not suitable for ephemeral/serverless hosting or multiple independent app instances. To move to that hosting model, migrate to a shared database and object storage first.

For production, set `APP_URL` in `.env.local` to the exact public HTTPS origin, such as `https://cakes.example.com`, and configure HTTPS at your reverse proxy. Production cookies require HTTPS. Do not use real customer details on an unencrypted public connection.

```sh
npm ci
npm run build
npm start
```

Back up the entire data directory regularly. For a simple consistent backup, stop the app before copying the directory and restart afterward. Restore the whole directory, including uploaded images. Keep backup copies private because orders contain customer contact details.

Administrator credentials can also be supplied to `admin:create` through `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in a private `.env.local` file or environment. Remove a provisioning password from the file afterward. Email verification and password recovery are not implemented in this first version.

## Verification

```sh
npm test
npm run typecheck
npm run build
```

Tests use isolated temporary databases and cover price calculation, guest privacy, customer isolation, admin permissions, date/contact checks, payment independence, duplicate submissions, upload handling, authentication, persistence, and cart/date behavior.
