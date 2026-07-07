# Xtreme Karts — Netlify booking site

A complete booking site that runs entirely on Netlify: a static page, serverless
functions for the PayPal payment flow, and Netlify Blobs for storing bookings and
availability. No Firebase, no separate server.

```
xkarts-netlify/
├── public/
│   └── index.html            the booking page (served at your site root)
├── netlify/
│   ├── functions/
│   │   ├── config.mjs         GET  /api/config          public PayPal client id for the page
│   │   ├── availability.mjs   GET  /api/availability     spots left for a chosen date
│   │   ├── create-order.mjs   POST /api/create-order     validates + prices + creates PayPal order
│   │   ├── capture-order.mjs  POST /api/capture-order    captures payment, saves booking, emails
│   │   ├── cancel-order.mjs   POST /api/cancel-order     releases a held slot on cancel
│   │   ├── paypal-webhook.mjs POST /api/paypal-webhook   server-to-server payment confirmation
│   │   └── cleanup.mjs        scheduled — frees abandoned holds every 15 min
│   └── lib/
│       └── core.mjs           shared logic (prices, PayPal, storage, email)
├── netlify.toml
├── package.json
└── .env.example
```

## Important: this project cannot be deployed by drag-and-drop

Netlify's drag-and-drop only publishes static files — it does not build the
serverless functions or install their dependencies. Because this project has
functions, deploy it one of these two ways instead.

### Option A — Deploy from GitHub (recommended)

1. Create a new GitHub repo and push this folder to it.
2. In Netlify: **Add new site → Import an existing project → GitHub**, pick the repo.
3. Netlify auto-detects `netlify.toml` (publish `public`, functions in `netlify/functions`).
   Leave the build command blank. Click **Deploy**.
4. Every future `git push` redeploys automatically.

### Option B — Deploy with the Netlify CLI

```
npm install -g netlify-cli
netlify login
netlify init        # link this folder to a Netlify site
netlify deploy --build --prod
```

## Set the environment variables

In Netlify: **Site configuration → Environment variables**, add all of these
(see `.env.example`). Use **sandbox** values first, switch to live when tested.

| Variable | What it is |
|---|---|
| `PAYPAL_ENV` | `sandbox` while testing, `live` when going live |
| `PAYPAL_CLIENT_ID` | PayPal app client id (also sent to the page — this one is public) |
| `PAYPAL_SECRET` | PayPal app secret (server only — never in the page) |
| `PAYPAL_WEBHOOK_ID` | from the webhook you register below |
| `EMAILJS_SERVICE_ID` | your EmailJS service id |
| `EMAILJS_TEMPLATE_ID` | your EmailJS template id |
| `EMAILJS_PUBLIC_KEY` | your EmailJS public key |
| `EMAILJS_PRIVATE_KEY` | your EmailJS private key (server only) |

Switching sandbox → live later is just changing these variables and redeploying —
no code edits, because the page reads the client id from `/api/config`.

## Register the PayPal webhook

After the first deploy your webhook URL is:

```
https://YOUR-SITE.netlify.app/api/paypal-webhook
```

In the PayPal Developer dashboard → your app → **Webhooks**, add that URL and
subscribe to **PAYMENT.CAPTURE.COMPLETED**. Copy the **Webhook ID** PayPal gives
you into the `PAYPAL_WEBHOOK_ID` variable, then redeploy.

## Test locally (optional)

```
netlify dev
```

This runs the page, the functions, and a local Blobs store together at
`http://localhost:8888`.

## Go live

1. Confirm a full sandbox booking works end to end (popup shows the right AU$,
   money lands in the sandbox business account, email arrives).
2. Change `PAYPAL_ENV` to `live` and swap the PayPal client id/secret to your live app's.
3. Redeploy. Do one small real booking as a final check.

---

## How it works / notes

- **Prices are server-side.** The page shows a price, but `create-order` recomputes
  it from its own table before charging, so the amount can't be tampered with.
- **Browser-close safe.** After payment, `capture-order` saves the booking and emails
  the customer. Independently, PayPal calls `paypal-webhook`, which does the same —
  so a paid booking is recorded even if the customer closes the tab. Both paths are
  idempotent (one email, one booking).
- **Availability** is fetched when a customer picks a date (not live-updating). The
  server enforces capacity again at order creation, so slots can't be overbooked even
  if two people see the same availability.
- **Slot holds** are reserved when an order is created and released automatically after
  20 minutes if unpaid (the scheduled `cleanup` function), or immediately on cancel.
- **EmailJS server-side sending** requires "Allow EmailJS API for non-browser
  applications" enabled on your EmailJS account (a paid-plan feature). If you'd rather
  not, `sendEmail()` in `netlify/lib/core.mjs` is self-contained — swap it for
  Nodemailer or SendGrid.
- **Concurrency:** under two exactly-simultaneous bookings for the very last spot there
  is a tiny race window (Blobs has no atomic counter). At karting-booking volume this is
  negligible; if it ever matters, move storage to Netlify Database.
- **Surcharging:** the 2.6% + $0.20 fee is added on top of the customer's total. In
  Australia surcharging is allowed but must not exceed your cost of acceptance, and
  PayPal has its own rules — worth a quick check.
