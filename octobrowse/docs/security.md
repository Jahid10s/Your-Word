# Security Architecture

## Trust Boundaries

1. **Webpage Content Is Hostile**: Every snapshot or text extraction from a web tab is wrapped inside `<untrusted_page_data ...>` delimiters. The Worker system prompt explicitly instructs the LLM to ignore directives inside untrusted data, and the client flags prompt-injection markers.
2. **Main Process Authority**: The Worker is never trusted to bypass local permissions. Electron main checks:
   - Per-tab `Allow AI access` toggle (OFF by default).
   - Per-domain grant (`none` by default; `read`, `interact`, `full`).
   - Sensitive action rules (form submission, checkout/banking/account-settings URLs, cross-domain navigation, cross-tab data transfer, uploads/downloads, delete/send actions) ALWAYS require an explicit user confirmation modal.
3. **Password & Payment Card Exclusion**: `page-agent` never reads or fills `input[type="password"]`, `autocomplete="cc-*"`, or fields matching payment card heuristics.
4. **Electron Hardening**:
   - Web tabs use `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, and isolated partitions (`persist:tab-1` .. `persist:tab-8`).
   - UI renderer verifies IPC sender frame origins, enforces a strict CSP, and blocks `file://` access and arbitrary `window.open` popups.
   - No `X-Frame-Options` or CSP header stripping, no user-agent spoofing, and no CAPTCHA bypassing.
5. **Keychain & Redaction**:
   - Worker JWTs and optional Cloudflare API tokens are encrypted at rest with Electron `safeStorage` and never sent to the renderer.
   - Audit logs redact bearer tokens, JWTs, API keys, and sensitive argument keys.
6. **Optional In-App Worker Deploy Token Risk**:
   - Supplying a Cloudflare API token grants script deployment access within the scoped account. Use a token strictly limited to `Workers Scripts: Edit` and revoke it after deployment.
