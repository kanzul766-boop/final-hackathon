# Sahulat Services Platform

Sahulat is a MERN services marketplace for home services, health appointments, tutoring and everyday bill assistance. Customers request services and pay from a simulated wallet, providers apply for verification and manage jobs, and admins oversee the marketplace. The interface and API are built around the MWAD-F FemHack 2026 task paper.

## Architecture

```mermaid
flowchart LR
  Browser[React + Vite client] -->|REST / JWT| API[Express API]
  Browser <-->|Socket.IO / JWT| API
  API --> DB[(MongoDB Atlas / Mongoose)]
  API -->|provider documents| Cloudinary[(Cloudinary)]
  API --> Notify[MongoDB notifications]
  API --> Ledger[Wallet payment ledger]
```

The Express application and Socket.IO share the same HTTP server. Socket clients authenticate with the same JWT used by protected REST endpoints. Booking updates and new job alerts are emitted only after the corresponding database writes succeed.

## Requirement mapping and audit

| Task-paper requirement | Starter project before this work | Sahulat implementation |
|---|---|---|
| Customer, Provider and Admin JWT auth; bcrypt; invite-only Admin signup; role/ownership guards | Username/email login, lowercase `user/admin` roles and cookie token | Email accounts, bcrypt cost 12, signed expiring JWTs, Admin invite code, role middleware and ownership checks on booking, wallet, profile and notification APIs |
| Provider application, document upload, verification and badge | No provider domain | Multer memory upload (PDF/JPG/PNG, 5 MB each) to Cloudinary; Pending/Verified/Rejected lifecycle, admin review, customer-visible badge for verified service providers |
| Booking lifecycle and immutable history | Products and cart only | Atomic yearly tracking counter (`SH-YYYY-0001`), constrained lifecycle transitions, server-appended history entries, customer/provider views and limited public tracking |
| Real-time updates and stored notifications | No Socket.IO | JWT-authenticated Socket.IO rooms, provider new-job alerts, customer/provider booking updates, MongoDB notification inbox and unread count/read APIs |
| Wallet, idempotent payment and receipt | No payment domain | Simulated wallet balance/top-up, MongoDB transaction-based debit and payment ledger, idempotency key, per-booking receipt |
| Admin dashboard, analytics, search and filters | Product admin only | Customer/provider/booking totals, bookings by status/category/area, simulated paid revenue, provider review and booking search/filter API/UI |
| React service marketplace and role dashboards | E-commerce catalog, cart and product management | Responsive Sahulat landing, service browser/detail, auth, customer/provider/admin screens, booking tracking/detail, wallet, receipt, notifications and profile |
| Delivery assets | No API collection or platform docs | Postman collection, seeded synthetic demo roles/services, environment templates and deployment instructions |

### Existing project audit

The original backend was a small Express/Mongoose product-and-cart API: `Product` and `User.cart` models, product CRUD and cart controllers, an ImageKit upload helper, and a cookie-only auth middleware using `user/admin` roles. The Vite frontend was a storefront with a product grid, cart drawer, product editor and modal login. Those product/cart models, APIs, routes, UI components and branding have been removed from the application paths.

The implementation focuses on the six mandatory core tasks. Stretch goals not implemented: reviews and rating aggregation, CSV/PDF report export, provider calendar/slot-conflict checks, and an actual QR-code image (receipt links to the limited public tracking page). The `SH-YYYY` tracking year is generated from the server's current year. Wallet funding and booking payments are simulated, not connected to a payment processor.

## Run locally

Requirements: Node.js 22.13+ and MongoDB Atlas (or another MongoDB replica set; booking creation/status changes, provider review and wallet transactions require transaction support).

1. Configure the API:

   ```powershell
   cd backend
   Copy-Item .env.example .env
   ```

   Set `MONGODB_URI` with an explicit database name, a random `JWT_SECRET` of at least 32 characters, `ADMIN_INVITE_CODE`, `CLIENT_ORIGIN`, and Cloudinary credentials. Do not commit `.env`.

2. Set synthetic demo credentials in `backend/.env` for `SEED_CUSTOMER_EMAIL/PASSWORD`, `SEED_PROVIDER_EMAIL/PASSWORD`, and `SEED_ADMIN_EMAIL/PASSWORD`, then seed:

   ```powershell
   npm install
   npm run seed
   npm run dev
   ```

   The seed script creates one account for each role, gives the synthetic customer a simulated starting wallet balance, marks the synthetic provider verified, and inserts service records in MongoDB. It does not return hardcoded API results.

3. Configure and run the frontend in another terminal:

   ```powershell
   cd frontend
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

   Vite proxies `/api` to `http://localhost:3000`. If the API is hosted elsewhere, set `VITE_API_BASE_URL` and `VITE_SOCKET_URL` in the frontend environment.

4. Validate:

   ```powershell
   cd backend
   npm test
   cd ..\frontend
   npm run lint
   npm run build
   ```

Health check: `GET /api/health`.

### Troubleshooting API startup

- If Vite shows a `502` for `/api` requests, confirm the backend is listening on port `3000` and `GET http://localhost:3000/api/health` returns `{"status":"ok"}`.
- If startup reports MongoDB authentication failure (`bad auth`), verify the Atlas database user's credentials and database permissions in the local `backend/.env`. Percent-encode reserved characters in the URI username or password, and confirm the backend host is allowed by the Atlas network access list. Never share or commit the URI.
- Provider document uploads also require valid Cloudinary credentials; the API can start without them, but uploads will not work until configured.

## Main API

All protected REST calls accept `Authorization: Bearer <JWT>`. Public service browsing and public tracking do not require a token.

| Method and path | Access | Purpose |
|---|---|---|
| `POST /api/auth/register` | Public | Customer or Provider signup |
| `POST /api/auth/register-admin` | Invite code | Admin signup |
| `POST /api/auth/login`, `GET /api/auth/me`, `PATCH /api/auth/profile` | Public / signed-in | Login and account profile |
| `GET /api/services`, `GET /api/services/:serviceId` | Public | Browse and inspect services |
| `POST /api/services`, `PATCH /api/services/:serviceId` | Admin | Manage service listings |
| `POST /api/providers/application` | Provider | Submit profile and Multer documents |
| `GET /api/providers/applications`, `PATCH /api/providers/:providerId/review` | Admin | Review provider applications |
| `POST /api/bookings`, `GET /api/bookings`, `GET /api/bookings/:bookingId` | Customer / Provider / Admin as authorized | Create and view bookings |
| `PATCH /api/bookings/:bookingId/status` | Owner / assigned Provider | Advance or cancel a booking |
| `GET /api/bookings/track/:trackingNumber` | Public, limited fields | Public tracking |
| `GET /api/wallet`, `POST /api/wallet/top-up` | Customer | Wallet balance and simulated top-up |
| `POST /api/bookings/:bookingId/pay` | Owning Customer | Idempotent wallet payment; send `Idempotency-Key` |
| `GET /api/bookings/:bookingId/receipt` | Owning Customer / Admin | Paid booking receipt |
| `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` | Signed-in | Inbox and unread management |
| `GET /api/admin/dashboard`, `GET /api/admin/bookings`, `GET /api/admin/users` | Admin | Marketplace counts, reports and filters |

Booking state transitions are `Requested → Accepted → On the way → In Progress → Completed`; cancellation is allowed before work starts. A verified provider assigned to a service can decline its Requested booking, which moves it to `Cancelled` and records a provider-decline history note. Category-wide unassigned requests remain open for other providers. A provider must be verified to accept a job and only the assigned provider can advance an accepted booking. Customers can cancel only their own Requested or Accepted booking. Status history is written by the backend and is never accepted from a client update payload.

Service prices must be at least Rs 1 so every booking can be paid through the simulated wallet.

`POST /api/bookings/:id/pay` and `POST /api/wallet/top-up` require an `Idempotency-Key` header (8–120 characters). Keys are scoped to a user. Payment records, balance changes and booking payment state are committed in a MongoDB transaction; retries with the same key return the original payment without a second debit.

## Realtime events

Socket.IO uses `auth: { token }` during connection. A provider joins the verified-provider jobs room only while their account is verified. Clients may emit `booking:join` with a booking ID; the server joins only the booking's customer, assigned provider or an admin. Server events:

- `booking:new` — verified providers receive a new eligible request.
- `booking:updated` — the customer, assigned provider and authorized booking room receive current status/history.
- `notification:new` — a user receives a newly stored notification.

## Deployment

- **MongoDB Atlas:** use a dedicated database user and network access rules appropriate to the backend host. Atlas/replica-set transaction support is required for wallet payments.
- **Cloudinary:** set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` only in the backend host's secret environment.
- **Backend:** deploy `backend/` to a persistent Node.js service that supports WebSockets (for example Render, Railway or a VM). Set `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `ADMIN_INVITE_CODE`, `CLIENT_ORIGIN` (comma-separated exact frontend origins), Cloudinary credentials and `PORT`. Set `TRUST_PROXY_HOPS` to the exact number of trusted reverse proxies in front of the service (commonly `1`); leave it at `0` for direct local access. Do not use a serverless function runtime for the Socket.IO server.
- **Frontend:** deploy `frontend/` to Vercel with `VITE_API_BASE_URL=https://<your-api-host>/api` and `VITE_SOCKET_URL=https://<your-api-host>`. Configure the backend CORS origin to the exact deployed frontend origin. Vite's production build is `frontend/dist`.
- Use HTTPS in production; rotate JWT and provider secrets if exposed. Use distinct secrets and database users per environment.

## Test assets

- Database-independent unit tests cover auth/role gates, booking ownership/history/notifications, admin filter validation, service and wallet amounts, payment replay matching and transaction topology (`backend/test/*.test.js`, excluding the `*.integration.test.js` files).
- A MongoDB integration workflow covers invite-only registration, login, role/ownership guards, provider review, the full booking lifecycle, Socket.IO new-job/status events, notifications and wallet idempotency. Configure `TEST_MONGODB_URI` for the dedicated `sahulat_test` database and run `npm run test:integration`; see [backend/INTEGRATION_TESTING.md](./backend/INTEGRATION_TESTING.md) for safe setup and topology verification. Cloudinary credentials are optional and only needed to exercise real multipart document upload.
- Import `backend/postman/Sahulat.postman_collection.json` into Postman and set the environment/collection tokens to exercise role authorization, provider review, booking workflow, wallet retry/idempotency and notifications against a configured MongoDB instance.

AI coding assistance was used while transforming the starter project; implementation details and the task mapping are documented above.
