import { ipcRenderer } from "electron";
import type { PageSnapshot, SnapshotElement } from "@octobrowse/protocol";
import { detectPromptInjectionMarkers, extractDomain } from "@octobrowse/protocol";

// Runs ONLY inside web tabs with contextIsolation: true and sandbox: true.
// Exposes ZERO globals to webpage scripts.

let currentSnapshotVersion = 0;
const refMap = new Map<string, WeakRef<HTMLElement>>();

function isSensitiveInput(el: HTMLElement): boolean {
  if (el instanceof HTMLInputElement) {
    if (el.type.toLowerCase() === "password") return true;
    const ac = (el.getAttribute("autocomplete") ?? "").toLowerCase();
    const nameId = `${el.name} ${el.id} ${el.placeholder}`.toLowerCase();
    if (
      ac.startsWith("cc-") ||
      /cardnumber|cvv|cvc|cc-num|credit.?card|routing|ssn/.test(nameId)
    ) {
      return true;
    }
  }
  return false;
}

function isVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getAccessibleName(el: HTMLElement): string {
  const aria = el.getAttribute("aria-label") ?? el.getAttribute("title");
  if (aria) return aria.trim().slice(0, 140);
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return (el.placeholder || el.name || el.id || el.type).trim().slice(0, 140);
  }
  return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140);
}

function buildSnapshot(tabSlot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8): PageSnapshot {
  currentSnapshotVersion += 1;
  refMap.clear();

  const selectors =
    'a[href], button, input, select, textarea, [role="button"], [role="link"], [role="textbox"], [role="combobox"], h1, h2, h3';
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selectors));
  const elements: SnapshotElement[] = [];

  let refCounter = 1;
  for (const el of nodes) {
    if (!isVisible(el)) continue;
    const sensitive = isSensitiveInput(el);
    const ref = `e${refCounter++}`;
    refMap.set(ref, new WeakRef(el));

    const tag = el.tagName.toLowerCase();
    const role = el.getAttribute("role") ?? tag;
    const interactive =
      tag === "a" ||
      tag === "button" ||
      tag === "input" ||
      tag === "select" ||
      tag === "textarea" ||
      role === "button" ||
      role === "link";

    let value: string | undefined;
    if (!sensitive && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) {
      value = el.value.slice(0, 200);
    } else if (!sensitive && el instanceof HTMLSelectElement) {
      value = el.value;
    }

    const options =
      el instanceof HTMLSelectElement
        ? Array.from(el.options).slice(0, 40).map((o) => o.value || o.text)
        : undefined;

    elements.push({
      ref,
      role,
      name: sensitive ? "[REDACTED_SENSITIVE_FIELD]" : getAccessibleName(el),
      tag,
      type: el instanceof HTMLInputElement ? el.type : undefined,
      value: sensitive ? "[REDACTED]" : value,
      placeholder:
        !sensitive && el instanceof HTMLInputElement ? el.placeholder : undefined,
      href: el instanceof HTMLAnchorElement ? el.href : undefined,
      interactive,
      disabled: "disabled" in el ? Boolean((el as HTMLButtonElement).disabled) : false,
      sensitiveRedacted: sensitive || undefined,
      options,
    });

    if (elements.length >= 250) break;
  }

  const visibleText = (document.body?.innerText ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 8000);
  const injectionNotes = detectPromptInjectionMarkers(visibleText);

  return {
    version: currentSnapshotVersion,
    tab: tabSlot,
    url: window.location.href,
    domain: extractDomain(window.location.href),
    title: document.title || window.location.href,
    capturedAt: new Date().toISOString(),
    visibleTextExcerpt: visibleText.slice(0, 3000),
    elements,
    injectionFlagged: injectionNotes.length > 0,
    injectionNotes: injectionNotes.length > 0 ? injectionNotes : undefined,
  };
}

function resolveRef(
  ref: string,
  expectedVersion: number
): { el?: HTMLElement; error?: string } {
  if (expectedVersion !== currentSnapshotVersion) {
    return {
      error: `Stale element ref "${ref}" (expected snapshot v${expectedVersion}, current is v${currentSnapshotVersion}). Call get_snapshot first.`,
    };
  }
  const weak = refMap.get(ref);
  const el = weak?.deref();
  if (!el || !el.isConnected) {
    return {
      error: `Element ref "${ref}" is no longer attached to the DOM. Call get_snapshot for fresh refs.`,
    };
  }
  if (isSensitiveInput(el)) {
    return {
      error: `Blocked interaction with password or payment card field (${ref}).`,
    };
  }
  return { el };
}

ipcRenderer.on(
  "octobrowse-page-agent:request",
  async (
    _event,
    payload: {
      callId: string;
      tabSlot: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
      action: string;
      args: Record<string, unknown>;
    }
  ) => {
    const reply = (ok: boolean, data?: unknown, error?: string) => {
      ipcRenderer.send("octobrowse-page-agent:reply", {
        callId: payload.callId,
        ok,
        data,
        error,
      });
    };

    try {
      switch (payload.action) {
        case "get_snapshot": {
          reply(true, buildSnapshot(payload.tabSlot));
          return;
        }
        case "get_text": {
          const maxChars = Number(payload.args.maxChars ?? 6000);
          const text = (document.body?.innerText ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, maxChars);
          const injectionNotes = detectPromptInjectionMarkers(text);
          reply(true, {
            url: window.location.href,
            title: document.title,
            text,
            injectionFlagged: injectionNotes.length > 0,
            injectionNotes,
          });
          return;
        }
        case "click": {
          const resolved = resolveRef(
            String(payload.args.ref),
            Number(payload.args.snapshotVersion)
          );
          if (!resolved.el) {
            reply(false, undefined, resolved.error);
            return;
          }
          resolved.el.scrollIntoView({ block: "center", behavior: "instant" });
          resolved.el.click();
          reply(true, { clicked: payload.args.ref });
          return;
        }
        case "type": {
          const resolved = resolveRef(
            String(payload.args.ref),
            Number(payload.args.snapshotVersion)
          );
          if (!resolved.el) {
            reply(false, undefined, resolved.error);
            return;
          }
          const target = resolved.el;
          if (
            !(
              target instanceof HTMLInputElement ||
              target instanceof HTMLTextAreaElement
            )
          ) {
            reply(false, undefined, `Element ${payload.args.ref} is not a text input.`);
            return;
          }
          target.focus();
          target.value = String(payload.args.text ?? "");
          target.dispatchEvent(new Event("input", { bubbles: true }));
          target.dispatchEvent(new Event("change", { bubbles: true }));
          reply(true, { typedInto: payload.args.ref });
          return;
        }
        case "select": {
          const resolved = resolveRef(
            String(payload.args.ref),
            Number(payload.args.snapshotVersion)
          );
          if (!resolved.el) {
            reply(false, undefined, resolved.error);
            return;
          }
          if (!(resolved.el instanceof HTMLSelectElement)) {
            reply(false, undefined, `Element ${payload.args.ref} is not a <select>.`);
            return;
          }
          resolved.el.value = String(payload.args.value ?? "");
          resolved.el.dispatchEvent(new Event("change", { bubbles: true }));
          reply(true, { selected: payload.args.value });
          return;
        }
        case "scroll": {
          const dir = String(payload.args.direction ?? "down");
          const amount = Number(payload.args.amount ?? 600);
          if (dir === "top") window.scrollTo({ top: 0 });
          else if (dir === "bottom")
            window.scrollTo({ top: document.body.scrollHeight });
          else if (dir === "up") window.scrollBy({ top: -amount });
          else window.scrollBy({ top: amount });
          reply(true, { scrollY: window.scrollY });
          return;
        }
        case "wait_for": {
          const timeoutMs = Math.min(Number(payload.args.timeoutMs ?? 5000), 15000);
          const cond = payload.args.condition as
            | { type: "load" }
            | { type: "text"; text: string };
          const start = Date.now();
          while (Date.now() - start < timeoutMs) {
            if (cond.type === "load" && document.readyState === "complete") {
              reply(true, { readyState: document.readyState });
              return;
            }
            if (
              cond.type === "text" &&
              (document.body?.innerText ?? "").includes(cond.text)
            ) {
              reply(true, { matchedText: cond.text });
              return;
            }
            await new Promise((r) => setTimeout(r, 150));
          }
          reply(false, undefined, `Timed out after ${timeoutMs}ms waiting for condition.`);
          return;
        }
        default:
          reply(false, undefined, `Unsupported page-agent action: ${payload.action}`);
      }
    } catch (err) {
      reply(false, undefined, err instanceof Error ? err.message : String(err));
    }
  }
);
