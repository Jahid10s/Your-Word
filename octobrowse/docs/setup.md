# Setup & Deployment Guide

## 1. Exporting from Google AI Studio

Google AI Studio previews web UIs inside a sandboxed browser frame and **cannot** run Electron or embed arbitrary third-party websites via `WebContentsView`.

To run the full desktop workspace:
1. Export or download this project from Google AI Studio (Download ZIP or Push to GitHub).
2. Extract or clone locally and change into `octobrowse/`.

## 2. Prerequisites

- Node.js 20+
- npm 10+
- A Cloudflare account (with Durable Objects enabled on your Workers plan)
- `wrangler` CLI (`npm install -g wrangler` or via `npx wrangler`)

## 3. Deploy the Cloudflare Worker (`workers/agent`)

```bash
cd octobrowse
npm install
cd workers/agent

# Authenticate Wrangler
npx wrangler login

# Set required secrets (never commit these values)
npx wrangler secret put LLM_API_KEY
npx wrangler secret put JWT_SIGNING_KEY
npx wrangler secret put PAIRING_SECRET

# Deploy Worker + AgentSession Durable Object
npx wrangler deploy
```

Note: Durable Objects require a Cloudflare Workers Paid plan (or free-tier Durable Objects SQLite storage where available on your account). Check `wrangler.toml` migrations before deploying.

## 4. Run & Package the Electron Desktop App (`apps/desktop`)

```bash
cd octobrowse/apps/desktop
npm install
npm run dev
```

To create distributable installers for Windows, macOS, and Linux:

```bash
npm run build
npm run dist
```

Code signing certificates (Apple Developer ID / Windows Authenticode) are required for OS trust prompts to clear cleanly on distributed installers.

## 5. First Run & Pairing

1. Launch OctoBrowse Desktop.
2. Open **Worker Manager**.
3. Enter your deployed Worker URL (e.g. `https://octobrowse-agent.<subdomain>.workers.dev`).
4. Click **Start Pairing**, confirm the one-time pairing code, and complete pairing. The device-bound JWT is stored encrypted in your OS keychain via Electron `safeStorage`.
5. Click **Test Connection** to verify `/health`, a signed WebSocket `ping/pong`, and an LLM adapter round-trip separately.
