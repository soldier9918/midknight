# Midknight

An AI model platform: 61 public video, image, speech and 3D models from 8 makers, with user accounts, a credit balance, per-run pricing, API keys and docs.
Every model is called **directly on its maker's own API**. There's no aggregator in between.

| Maker | Models | Env var |
|---|---|---|
| ByteDance (BytePlus ModelArk) | Seedance 2.5 / 2.5 Flash / 2.0 / 2.0 Fast / 2.0 Mini / 1.0 Pro / 1.0 Pro Fast (image to video, text to video), Seedream 5.0 Pro / Lite (text to image, edit) | `ARK_API_KEY` |
| Kling AI | Kling 4.0 / 4.0 Flash (image to video, text to video, reference to video), Kling 4.0 video edit, Kling 3.0 motion control | `KLING_API_KEY` |
| Alibaba (Model Studio) | Wan 3.0 Prime (image to video), Wan 3.0 (image to video, admin only for now), Wan 2.7 (image to video, text to video), Wan 2.6 / 2.6 Flash (image to video), Wan 2.6 Image (edit) | `DASHSCOPE_API_KEY` |
| MiniMax | Hailuo 2.3 / 2.3 Fast / 02 (image to video, text to video), Speech 2.8 HD / Turbo | `MINIMAX_API_KEY` |
| OpenAI | GPT Image 2, 2.6 Flare, 2.6 Sunburst (text to image, edit) | `OPENAI_API_KEY` |
| Google | Nano Banana 2, Pro, 2 Lite (text to image, edit) | `GEMINI_API_KEY` |
| Black Forest Labs | FLUX.2 Pro, Max, Flex, Klein 9B (text to image, edit) | `BFL_API_KEY` |
| Tripo | Tripo 3D (text to 3D, image to 3D) | `TRIPO_API_KEY` |

## Run it

You need Node.js 20 or newer. There is nothing to install.

```bash
cp .env.example .env      # fill in what you have
set -a; . ./.env; set +a  # load it (or set the variables in your host's dashboard)
node server.js            # http://localhost:3000
```

1. Open the site and **create an account. The first account becomes the admin.**
2. Open **Admin** and add credit to your own account to test.
3. In **Admin → Prices**, set what your users pay. **The starting prices are placeholders, not the providers' real rates.** Check each provider's current price list and set yours above it.

## What's included

- **Home, Explore, Pricing, Docs**: categories, filters by task and maker, and search.
- **Model pages**: a Playground (uploads, all options, a live price, output preview, JSON, download), an API tab with HTTP, Node.js and Python code, a History tab, and a README section (about, parameters, pricing table, tips, related models).
- **Accounts**: sign up and sign in, sessions, a dashboard (balance, top-ups, API keys, recent runs, transactions), and a history page.
- **Billing**: each run is charged when it starts and refunded automatically if it fails. Optional card top-ups through Stripe Checkout.
- **Public API**: `POST /api/v1/run/{model}`, `GET /api/v1/jobs/{id}`, `GET /api/v1/jobs`, `GET /api/v1/balance`, `POST /api/upload`, authenticated with `Authorization: Bearer mk_…` keys.
- **Results are copied to `data/files`**, so links never expire. Provider links die after 10 minutes to 24 hours.
- **Admin**: provider key status, users, credit adjustments and the price editor.

## Provider notes

- **BytePlus**: activate each Seedance and Seedream model in the ModelArk console. Seedance 2.x needs a resource pack.
- **Kling**: create a new-style **API key**. The old access key and secret key pair won't work.
- **Alibaba**: the key and endpoint must be in the same region. Wan 3.0 is documented only on your workspace endpoint (Wan 2.7 may need it too): set `DASHSCOPE_BASE=https://{WorkspaceId}.ap-southeast-1.maas.aliyuncs.com/api/v1`.
- **Video inputs** (Kling video edit, motion control): the provider downloads the video from your site, so `PUBLIC_URL` must be set to a public https address. Images are sent inline and work anywhere.
- **Stripe**: set `STRIPE_SECRET_KEY`. Add a webhook to `/api/stripe/webhook` for `checkout.session.completed` and set `STRIPE_WEBHOOK_SECRET`, so payments are credited even if the buyer closes the tab.

## Deploy

Any Node host with a persistent disk works (a VPS, Render with a disk, Railway with a volume, Fly.io with a volume). Use `node server.js` as the start command.
Everything lives in `data/`: `db.json` (accounts, runs, transactions), `prices.json`, and `files/` (uploads and results). Back it up.
The JSON database suits a single server with modest traffic. For heavy traffic, swap `lib/store.js` for Postgres.

## Not included

These models are listed on other hubs but have no public direct API I could verify, so they're left out instead of shipped broken: Seedance reference, edit and extend; Seed3D; Seed TTS; MiniMax H3; MiniMax Music (closed to new users).
Add any model by putting it in `lib/catalog.js`, plus an adapter in `lib/providers.js` if it's from a new provider.

## Files

```
server.js            HTTP server and routes
lib/catalog.js       models, form fields and default prices
lib/providers.js     one adapter per maker (submit and poll)
lib/jobs.js          validation, charging, background polling, refunds
lib/accounts.js      users, sessions, API keys, balances
lib/media.js         uploads and saved results
lib/stripe.js        card top-ups
lib/store.js         JSON database
public/              the website (index.html, core.js, pages.js, model.js, account.js, styles.css)
```
