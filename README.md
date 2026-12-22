# SHOPSEE

SHOPSEE is a responsive full-stack shopping application built with Next.js App Router, TypeScript, Tailwind CSS, and Supabase. It includes a database-backed catalogue, account flows, customer order history, Cash on Delivery checkout, and a role-protected admin console.

## Features

- Responsive storefront, category browsing, featured sections, and product detail pages.
- Search by product name or brand; combined category, brand, price, rating, stock, size, and colour filters; six sort modes.
- Guest cart persistence in the browser; signed-in carts and wishlists synchronize with Supabase.
- Supabase email/password signup, login, email confirmation callback, and sign out.
- Customer profile, editable saved delivery addresses, address selection at checkout, order history, and order status tracking.
- Cash on Delivery checkout backed by an atomic PostgreSQL function that verifies and reserves stock, reads prices from the database, creates order snapshots, and safely deduplicates checkout retries.
- Admin-only product/category/order management, stock edits, image uploads to Supabase Storage, and dashboard metrics.
- Supabase Row Level Security policies, checked admin role, schema migration, and catalogue seed data.

## Technology

- Next.js 15 App Router and React 19
- TypeScript, Tailwind CSS 4
- Supabase Auth, PostgreSQL, and Storage
- Lucide React, Zod

## Install and run

Requirements: Node.js 20.9 or later and npm.

```powershell
npm install
Copy-Item .env.example .env.local
```

Enter your existing Supabase Project URL and Publishable Key in `.env.local` as described below, then start the app. Do not paste these values into source files or commit `.env.local`.

```powershell
npm run dev
```

Visit `http://localhost:3000`. When Supabase credentials are blank, the storefront explicitly labels and displays a 52-product local demo catalogue. When credentials are set, it uses only Supabase and shows an explicit error or empty-catalogue message rather than silently falling back to demo data. Account, admin, and order features require the configured project.

If Supabase rejects an expired or stale refresh token, SHOPSEE clears that local session and returns to sign-in; sign in again to continue. Other authentication or network errors are not treated as an invalid session.

Useful checks:

```powershell
npm run typecheck
npm run lint
npm run build
```

## Supabase setup

1. Use your existing Supabase project.
2. In **Project Settings → API**, copy the Project URL and Publishable Key into `.env.local`:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
   ```

   These are the only browser-visible Supabase variables. Never add a service-role key to frontend environment variables or commit `.env.local`.

3. In the Supabase SQL Editor, run `supabase/migrations/202612180001_shopsee_schema.sql`, `supabase/migrations/202612180002_catalogue_full_description.sql`, and `supabase/migrations/202612190001_cart_storage_security.sql`, then run `supabase/seed.sql`. The seed is safe to re-run and upserts SHOPSEE's 52 sample products and ten categories. The added migration enables account-cart synchronization, restricts product-image metadata management to admins, validates order requests, and adds retry-safe order creation.
4. In **Authentication → URL Configuration**, set the local Site URL to `http://localhost:3000`. Add `http://localhost:3000/auth/callback` and `http://localhost:3000/reset-password` to the redirect URL allowlist. If you open SHOPSEE through `127.0.0.1`, also allow `http://127.0.0.1:3000/auth/callback` and `http://127.0.0.1:3000/reset-password`. For cross-device recovery, set optional `NEXT_PUBLIC_SITE_URL` to the Android-reachable SHOPSEE origin and allow its `/reset-password` URL. Never use a loopback URL like `localhost` or `127.0.0.1` as the Android target.
5. Configure an email provider under **Authentication → Providers**. Signup reports when email confirmation is required; the confirmation link exchanges the code at `/auth/callback`.
6. Public product image samples use Unsplash URLs. Admin-uploaded product images use the `products` public-read bucket created by the migration; upload access is restricted by Storage RLS.

### Database and security

The migrations create profiles, categories, products, addresses, cart items, wishlist items, orders, and order items; indexes, constraints, updated timestamps, RLS policies, the Storage bucket, the full product-description field, authenticated `replace_cart` and retry-safe `create_order_once` functions, and admin-only product-image management policies are included.

Customer reads and writes are scoped to their authenticated user ID. Customers cannot grant themselves an admin role: authenticated users only receive column-level update permission for their profile name and phone. Product/category writes, order status changes, and image uploads require a profile that has already been assigned the `admin` role. The order endpoint calls a server-side, authenticated database function; prices and stock are re-read from PostgreSQL, never trusted from the browser.

### Create the first administrator

1. Sign up normally through SHOPSEE and confirm the email, if confirmation is enabled.
2. In the Supabase SQL Editor (trusted project owner access), find the newly created user's UUID:

   ```sql
   select id, email from auth.users where email = 'admin@example.com';
   ```

3. Set only that verified account's role from the SQL Editor:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'admin@example.com');
   ```

Never expose database-owner credentials or a Supabase service-role key in the browser. The admin screen and all admin API handlers independently verify the signed-in profile role, and database RLS is the final authorization boundary.

## Project layout

```text
src/
  app/                 App Router pages and API handlers
  components/          Shared storefront and state components
  lib/                 Product data, utilities, and Supabase clients
supabase/
  migrations/          Schema, RLS, RPC, and Storage setup
  seed.sql             Sample categories and products
.env.example           Placeholder configuration only
```

## GitHub upload

Create an empty GitHub repository, then from this folder:

```powershell
git init
git add .
git commit -m "Build SHOPSEE e-commerce application"
git branch -M main
git remote add origin https://github.com/YOUR-USER/YOUR-REPOSITORY.git
git push -u origin main
```

The `.gitignore` excludes local environment files, build output, and dependencies. Review `git status` before pushing; never commit `.env.local`.

## Vercel deployment

1. Import the GitHub repository in Vercel and select Next.js.
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as project environment variables for the required deployment environments.
3. Deploy, then add `https://YOUR-DOMAIN/auth/callback` to Supabase's allowed redirect URLs and configure the Supabase Site URL.
4. Apply the migration and seed SQL to the production Supabase project. Assign administrator roles only through trusted SQL Editor access.
5. Redeploy after changing environment variables.

## Project limitations

`supabase/seed.sql` provides 52 sample products for the existing project. With empty Supabase credentials the app uses a clearly labeled local demo catalogue; with credentials present it never substitutes demo data for database errors or empty results. Guest cart state is stored in that browser; signed-in cart and wishlist changes synchronize with Supabase, and placed orders are stored there. Payments are **Cash on Delivery only**; no online payment provider is integrated.
