# WarLock Collection

WarLock Collection is the existing full-stack e-commerce store for men's clothing and footwear in Damongo, Ghana. This repository contains the React/Vite storefront and admin dashboard, the Express API, Drizzle/PostgreSQL schema, Paystack checkout, and object-storage integration.

## Architecture

- Frontend: React 19, Vite, Tailwind CSS
- API: Express 5
- Database: PostgreSQL with Drizzle ORM
- Authentication/cart: PostgreSQL-backed `express-session`
- Payments: Paystack
- Product images: Google Cloud Storage-compatible object storage
- Package manager: pnpm 10
- Node.js: 20 or 22

## Migration flow

Replit → ZIP download → GitHub repository → Vercel.

Keep the current Replit deployment running until the Vercel site, database, images, admin login, checkout, and contact form have all been verified.

## Local setup

1. Extract the source ZIP.
2. Install Node.js 20 or 22 and pnpm 10.
3. Run `pnpm install --frozen-lockfile`.
4. Copy `.env.example` to `.env` and configure the values.
5. Apply the current Drizzle schema to an empty development database with `pnpm db:push`.
6. Start the API with `pnpm dev:api`.
7. In another terminal, start the frontend with `PORT=23548 BASE_PATH=/ pnpm dev:web`.

Do not run `db:push` against production until the database has been backed up and the target schema has been reviewed. The repository uses Drizzle schema push; it does not currently contain versioned SQL migrations.

## Environment variables

See `.env.example`.

Required in Vercel:

- `DATABASE_URL`: externally reachable PostgreSQL connection string. Use a provider/URL suitable for serverless connection pooling.
- `SESSION_SECRET`: strong random session signing secret.
- `APP_URL`: final HTTPS origin, for example `https://warlockcollection.com`.
- `PAYSTACK_SECRET_KEY`: Paystack server secret.
- `GCS_PROJECT_ID`, `GCS_CLIENT_EMAIL`, `GCS_PRIVATE_KEY`: Google Cloud service-account credentials with access to the image bucket.
- `PRIVATE_OBJECT_DIR`: `/bucket-name/private-prefix`.
- `PUBLIC_OBJECT_SEARCH_PATHS`: comma-separated `/bucket-name/public-prefix` paths.

Optional:

- `PAYSTACK_PUBLIC_KEY`: retained for compatibility; the current checkout initializes payments on the server and does not expose it to the browser.
- `LOG_LEVEL`: defaults to `info`.
- `EMAIL_SERVICE_API_KEY`: reserved; see Email below.
- `BASE_PATH`: defaults to `/`.

Vercel supplies `NODE_ENV` and its function runtime variables. Do not add `PORT` to Vercel.

## Database

The application uses PostgreSQL through `DATABASE_URL`. Product, category, customer, order, payment, contact-message, admin, and session data remain database-driven.

The source ZIP does not contain production data. To move to a different PostgreSQL provider:

1. Back up the source database with the provider's supported PostgreSQL export tool.
2. Restore into the destination database.
3. Point Vercel's `DATABASE_URL` to the destination.
4. Verify row counts and admin login before changing production traffic.

Never reset or drop the current production database during migration.

## Image storage

The current Replit deployment uses Replit App Storage through its local sidecar. Vercel cannot access that sidecar. The API now also supports standard Google Cloud Storage service-account credentials through `GCS_PROJECT_ID`, `GCS_CLIENT_EMAIL`, and `GCS_PRIVATE_KEY`.

Before switching traffic:

1. Create a Google Cloud Storage bucket.
2. Create a service account with object read/write access to that bucket.
3. Copy every existing object from the Replit bucket to the new bucket while preserving the `uploads/...` object names.
4. Set `PRIVATE_OBJECT_DIR=/new-bucket/private-prefix` so its prefix matches the copied object layout.
5. Test old product images and a new admin upload.

Existing database image values such as `/api/storage/objects/uploads/...` do not need to change when object names and the configured private prefix are preserved.

Do not remove the Replit bucket until every existing image loads from Vercel.

## Paystack

Set `PAYSTACK_SECRET_KEY` in Vercel. Use matching test or live credentials for the environment being tested.

The existing webhook endpoint is:

`https://warlockcollection.com/api/payments/webhook`

The webhook verifies `x-paystack-signature` using HMAC-SHA512. After the Vercel domain is active, update the webhook URL in Paystack and verify checkout initialization, redirect, payment verification, order status, and stock reduction.

## Email and contact form

Contact submissions are validated and stored in PostgreSQL. The destination address remains `hello@warlockcollection.com`.

The current code does not send an email: `EMAIL_SERVICE_API_KEY` only enables a log message and is a placeholder for a future provider implementation. Database storage continues to work on Vercel. To receive actual contact/order emails, an email provider must be implemented and its domain authenticated; do not assume email is active merely because the environment variable is set.

## GitHub

1. Create an empty private repository.
2. From the extracted project, run:

   ```bash
   git init
   git add .
   git commit -m "Import WarLock Collection"
   git branch -M main
   git remote add origin https://github.com/YOUR_ACCOUNT/YOUR_REPOSITORY.git
   git push -u origin main
   ```

3. Confirm `.env`, `node_modules`, `dist`, `.cache`, `.local`, and `.vercel` were not committed.

## Vercel

1. Import the GitHub repository.
2. Leave the project root at the repository root.
3. The included `vercel.json` installs with pnpm, builds the Vite frontend, exposes Express under `/api/*`, and falls back non-file routes to the SPA.
4. Add every required environment variable listed above for Production and Preview as appropriate.
5. Deploy.
6. Test `/api/healthz`, the storefront, and admin login before attaching the custom domain.

## Custom domain

In Vercel, open Project Settings → Domains and add `warlockcollection.com` and, if desired, `www.warlockcollection.com`. Vercel will show the exact DNS records to add at the current DNS provider. Do not delete the existing Replit DNS records until Vercel reports the domain as configured and the temporary Vercel URL passes all tests.

After DNS switches, set `APP_URL=https://warlockcollection.com`, redeploy, update the Paystack webhook, and verify HTTPS cookies.

## Migration checklist

1. Download the ZIP.
2. Extract it locally.
3. Create a GitHub repository.
4. Push the source project.
5. Import the repository into Vercel.
6. Add the documented environment variables.
7. Deploy to the temporary Vercel URL.
8. Restore/connect PostgreSQL and migrate product images.
9. Test customer pages and product images.
10. Test admin login and every admin section.
11. Test new product upload and confirm it remains after redeployment.
12. Test cart persistence.
13. Test Paystack in test mode, including webhook delivery.
14. Test contact form storage.
15. Configure the custom domain and Paystack production webhook.
16. Repeat the full test on `warlockcollection.com`.
17. Only after all checks pass, stop the Replit deployment.