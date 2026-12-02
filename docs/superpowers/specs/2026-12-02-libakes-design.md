# LiBakes order system

Approved direction: a working order system, selected by the user on December 2, 2026. Two subagents own the customer storefront and admin/backend; the parent integrates and verifies.

Linet needs to sell rum plum cake and brownies in 250 g, 500 g and 1 kg weights, especially at Christmas. Customers browse products and photos, choose variants and quantities, sign in or check out as guests, supply contact details, request a date and choose pickup, Porter or direct drop. Name, phone, email and address are mandatory, including guest pickup. Prices and UPI details are configured by the owner, never invented.

The admin maintains product names, descriptions, photos, weight-specific prices and availability; sees every order; changes fulfillment status; independently records paid/unpaid and UPI/cash. A transaction reference is evidence submitted for manual verification, never automatic payment confirmation. Order history preserves purchased prices and names.

The chosen implementation is one Next.js application with server endpoints, SQLite on persistent disk, password-based accounts and opaque cookie sessions. Admin is explicitly provisioned through a local command, without a default password. Guest orders use a private random token. Public registration always creates customers. Server validates dates in Asia/Kolkata, prices, availability, contacts, permissions, upload formats and quantities. Failed requests cannot show success.

Alternatives considered: a clickable demo (quick review but no real order processing), or managed database/auth/storage (better for distributed/serverless hosting but requires provider setup). The user selected a working system. Local persistent storage is the initial deployment choice; ephemeral hosting is unsupported.

Visual direction: warm cream, cocoa typography, muted plum actions, sage details, editorial serif headings and compact sans-serif forms. Responsive storefront and admin views share tokens. Photography is representative until Linet uploads actual photos.

Not included: payment gateway, automatic payment verification, courier booking, email/SMS delivery, password recovery or automatic date guarantees. Requested dates remain subject to acceptance. Bakery settings expose UPI details, pickup address, delivery fee and lead time. Products are seeded without prices so real sales are blocked until configured. Deployment credentials and domain are outside this local build.
