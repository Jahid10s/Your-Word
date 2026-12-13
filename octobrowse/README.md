# OctoBrowse

Desktop 8-tab multi-screen browser workspace powered by Electron (`WebContentsView`) and an isolated AI automation agent running on your own Cloudflare Worker + Durable Object (`AgentSession`).

## Architecture Overview

- **Electron Main Process (`apps/desktop/src/main`)**: Owns up to 8 isolated `WebContentsView` instances (`persist:tab-1` .. `persist:tab-8`), positions them via `setBounds` from layout geometry, persists encrypted tokens via `safeStorage`, enforces per-domain permissions and sensitive-action confirmations locally, writes an append-only audit log, and maintains an outbound `wss://` WebSocket bridge to your Worker.
- **Page Agent Preload (`apps/desktop/src/page-agent`)**: Runs in an isolated world with `contextIsolation: true`, `sandbox: true`, and `nodeIntegration: false`. Captures accessibility-tree style snapshots with versioned element refs (`e1`, `e2`, ...) while excluding password and payment card values.
- **React Renderer (`apps/desktop/src/renderer`)**: Chrome UI (8-slot tab strip, 6 multi-screen layouts with resizable dividers, AI Control Center, Worker Manager, Permissions & Audit Console, Settings). Falls back to clearly labeled **Simulation mode** when Electron (`window.octobrowse`) is absent.
- **Cloudflare Worker + Durable Object (`workers/agent`)**: Terminates authenticated WebSockets via the Durable Object Hibernation API, runs the step-capped LLM agent loop, validates every tool call against `@octobrowse/protocol`, and wraps all page text in untrusted-data delimiters.

## Known Limitations

- Sites that block embedded or automated browsers (such as Google sign-in) may refuse to load or authenticate. OctoBrowse does not strip `X-Frame-Options`, alter CSP headers, or spoof user agents.
- CAPTCHAs, bot protections, and 2FA always require the user. The agent stops and asks.
- Eight active Chromium views consume significant RAM; background tab suspension is built in and configurable.
- Automation reliability varies on heavy single-page apps. OctoBrowse uses versioned accessibility snapshots (`e1`, `e2`, ...) and fails cleanly on stale refs rather than guessing.
- The Google AI Studio web preview runs in **Simulation mode** only (no live Chromium views or arbitrary external site embedding).

## Quick Start

See [`docs/setup.md`](./docs/setup.md), [`docs/security.md`](./docs/security.md), and [`docs/testing.md`](./docs/testing.md).
