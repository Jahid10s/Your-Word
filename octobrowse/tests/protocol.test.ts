import { describe, expect, it } from "vitest";
import {
  ClientToWorkerMessageSchema,
  ToolCallSchema,
  computeLayoutRects,
  normalizeInputToUrl,
  redactArguments,
  redactSensitiveText,
} from "../packages/protocol/src/index";

describe("protocol schemas and utilities", () => {
  it("normalizes hostnames and blocks unsafe URL schemes", () => {
    expect(normalizeInputToUrl("example.com")).toBe("https://example.com/");
    expect(normalizeInputToUrl("localhost:8787/health")).toBe(
      "http://localhost:8787/health"
    );
    expect(normalizeInputToUrl("cloudflare durable objects", "duckduckgo")).toBe(
      "https://duckduckgo.com/?q=cloudflare%20durable%20objects"
    );
    expect(() => normalizeInputToUrl("javascript:alert(1)")).toThrow();
    expect(() => normalizeInputToUrl("file:///etc/passwd")).toThrow();
  });

  it("redacts secrets and API tokens from logs", () => {
    const text = "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload12345.sig67890 sk-1234567890abcdef1234";
    const redacted = redactSensitiveText(text);
    expect(redacted).not.toContain("eyJhbGci");
    expect(redacted).not.toContain("sk-123456");

    const args = redactArguments({
      apiKey: "AIzaSyD12345678901234567890",
      text: "hello",
    });
    expect(args.apiKey).toBe("[REDACTED]");
    expect(args.text).toBe("hello");
  });

  it("computes normalized layout rects for all 6 layouts", () => {
    for (const id of ["1", "2", "3", "4", "6", "8"] as const) {
      const rects = computeLayoutRects(id);
      expect(rects.length).toBe(Number(id));
      for (const r of rects) {
        expect(r.w).toBeGreaterThan(0);
        expect(r.h).toBeGreaterThan(0);
        expect(r.x + r.w).toBeLessThanOrEqual(1.0001);
        expect(r.y + r.h).toBeLessThanOrEqual(1.0001);
      }
    }
  });

  it("validates ToolCall and ClientToWorkerMessage strictly", () => {
    const valid = ToolCallSchema.safeParse({
      tool: "click",
      args: { tab: 1, ref: "e4", snapshotVersion: 2 },
    });
    expect(valid.success).toBe(true);

    const invalidSlot = ToolCallSchema.safeParse({
      tool: "click",
      args: { tab: 9, ref: "e4", snapshotVersion: 2 },
    });
    expect(invalidSlot.success).toBe(false);

    const badMsg = ClientToWorkerMessageSchema.safeParse({
      type: "unknown_message_type",
    });
    expect(badMsg.success).toBe(false);
  });
});
