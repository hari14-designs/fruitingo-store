# Fruitingo — Project Guide

Simple guide to where everything lives. The site is a Next.js (App Router) app. All real pages are in `src/app/`; the actual page code + CSS lives in `src/features/` so you can find and edit each page in one place.

## Where to edit each page

| Page | Component | CSS |
|---|---|---|
| Homepage | `src/features/home/HomePage.tsx` | shared styles in `src/styles/shared/` |
| Products page | `src/features/products/ProductPage.tsx` | `src/features/products/products.css` |
| About | `src/features/about/AboutPage.tsx` | `src/features/about/about.css` |
| Contact | `src/features/contact/ContactPage.tsx` | `src/features/contact/contact.css` |
| Checkout | `src/features/checkout/CheckoutPage.tsx` | `src/features/checkout/checkout.css` |
| My Account | `src/features/customer/account/AccountPage.tsx` | `src/features/customer/account/account.css` |
| Admin dashboard | `src/features/admin/components/AdminDashboard.tsx` | `src/features/admin/admin.css` |
| Admin login / OTP modals | `src/features/admin/components/AdminLogin.tsx`, `AdminModals.tsx` | same admin.css |

`src/app/<route>/page.tsx` files are thin wrappers — they just re-export the feature component. Edit the feature file, not the wrapper.

## Shared building blocks

- Header / Footer / Cart drawer / Login modal / Toast: `src/components/`
- Global state (cart, products, customers, admin): `src/context/SiteContext.tsx`
- Reusable helpers (stars, OTP, escaping): `src/lib/utils.ts` (also re-exported via `src/helpers/`)
- Types: `src/lib/types.ts` (also via `src/types/`)

## CSS rules

- Page CSS sits next to its page inside `src/features/<page>/`.
- Shared/header/footer/cart/etc. styles live in `src/styles/shared/`.
- Responsive rules: `src/styles/shared/responsive.css`.
- Do not put page CSS back into `src/styles/` — keep it next to the page.

## API & database

- API routes: `src/app/api/` (`auth`, `products`, `orders`, `account`, `admin`, `send-otp`)
- Database access layer: `src/lib/services/repository.ts` (re-exported via `src/services/`)
- Supabase clients: `src/lib/supabase/`
- DB migrations (run in Supabase SQL editor): `supabase/migrations/`
- Auth/session helpers: `src/lib/auth.ts`
- OTP email sending (Brevo): inside `src/app/api/send-otp/route.ts`

## Images & assets

Put files in `public/images/` (or `public/icons/`, `public/fonts/`, `public/products/`) and reference them as `/images/filename.jpg`.

## Scripts & Python

- `scripts/` — Node.js maintenance/test scripts (`.mjs`): seeding, admin
  creation, live API test suites. Run with `node scripts/<name>.mjs`.
- `python/` — Python utilities kept separate from the JS/TS app. See
  `python/README.md`. Not used by the Next.js build; no Python deps required
  for `python/scripts/`.
- `netlify/functions/` — Netlify serverless functions (legacy OTP fallback).
- `supabase/migrations/` — SQL migrations applied manually in the Supabase
  SQL editor.

## Old files

`old-files/` contains the original static site (HTML/CSS/JS) kept for reference. It is NOT part of the app — do not import from it.

## Run & build

```bash
npm install     # first time only
npm run dev     # local dev server
npm run build   # production build
npm run lint    # lint
npm run start   # serve the production build
```

## Environment

Copy `.env.example` to `.env.local` and fill in Supabase + Brevo keys. Never commit `.env.local`.
