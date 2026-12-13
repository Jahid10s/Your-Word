import {
  extractDomain,
  isSensitiveUrlOrDomain,
  redactArguments,
  type AgentToolName,
  type DomainGrant,
  type DomainPermissionLevel,
  type TabSlot,
  type TabSummary,
  type ToolCall,
} from "@octobrowse/protocol";

export interface PermissionDecision {
  decision: "allow" | "deny" | "confirm";
  reason: string;
  crossDomainSource?: string;
}

const READ_TOOLS = new Set<AgentToolName>([
  "list_tabs",
  "get_snapshot",
  "get_text",
  "extract",
  "scroll",
  "wait_for",
]);

const INTERACT_TOOLS = new Set<AgentToolName>(["click", "type", "select"]);

export class PermissionEngine {
  private grants = new Map<string, DomainGrant>();
  private lastReadDomainByTab = new Map<TabSlot, string>();

  setGrant(grant: DomainGrant): void {
    this.grants.set(grant.domain.toLowerCase(), grant);
  }

  revokeGrant(domain: string): void {
    this.grants.delete(domain.toLowerCase());
  }

  listGrants(): DomainGrant[] {
    return Array.from(this.grants.values());
  }

  getLevel(domain: string): DomainPermissionLevel {
    if (!domain) return "none";
    return this.grants.get(domain.toLowerCase())?.level ?? "none";
  }

  recordReadOnTab(tab: TabSlot, domain: string): void {
    if (domain) {
      this.lastReadDomainByTab.set(tab, domain);
    }
  }

  evaluate(
    call: ToolCall,
    tabs: Map<TabSlot, TabSummary>,
    screenshotEnabled: boolean
  ): PermissionDecision {
    if (call.tool === "list_tabs") {
      return { decision: "allow", reason: "Listing permitted tab metadata" };
    }

    if (call.tool === "screenshot" && !screenshotEnabled) {
      return {
        decision: "deny",
        reason: "Screenshots are disabled by default in Settings.",
      };
    }

    const tabSlot = call.args.tab;
    const tab = tabs.get(tabSlot);
    if (!tab) {
      return { decision: "deny", reason: `Tab ${tabSlot} does not exist.` };
    }
    if (!tab.aiAccessEnabled) {
      return {
        decision: "deny",
        reason: `AI access is disabled on Tab ${tabSlot}. Enable "Allow AI access" first.`,
      };
    }

    if (call.tool === "navigate") {
      const targetDomain = extractDomain(call.args.url);
      if (!targetDomain) {
        return { decision: "deny", reason: "Invalid or blocked target URL." };
      }
      const targetLevel = this.getLevel(targetDomain);
      if (targetLevel === "none") {
        return {
          decision: "deny",
          reason: `Domain "${targetDomain}" has permission level "none". Grant at least "read" access first.`,
        };
      }
      if (tab.domain && tab.domain !== targetDomain) {
        return {
          decision: "confirm",
          reason: `Cross-domain navigation from ${tab.domain} to ${targetDomain}`,
        };
      }
      if (isSensitiveUrlOrDomain(call.args.url)) {
        return {
          decision: "confirm",
          reason: `Navigation to sensitive URL (${targetDomain}) requires confirmation.`,
        };
      }
      return { decision: "allow", reason: `Domain ${targetDomain} granted.` };
    }

    const domain = tab.domain;
    const level = this.getLevel(domain);

    if (level === "none") {
      return {
        decision: "deny",
        reason: `Domain "${domain || "empty"}" has permission level "none".`,
      };
    }

    if (READ_TOOLS.has(call.tool)) {
      return { decision: "allow", reason: `Read action allowed on ${domain}.` };
    }

    if (call.tool === "screenshot") {
      return {
        decision: "confirm",
        reason: `Screenshot capture on ${domain} requires explicit approval.`,
      };
    }

    if (INTERACT_TOOLS.has(call.tool)) {
      if (level !== "interact" && level !== "full") {
        return {
          decision: "deny",
          reason: `Tool "${call.tool}" requires "interact" or "full" grant on ${domain} (current: ${level}).`,
        };
      }

      if (isSensitiveUrlOrDomain(tab.url)) {
        return {
          decision: "confirm",
          reason: `Page ${domain} matches sensitive/payment/account URL rules.`,
        };
      }

      if (call.tool === "type" && call.args.sourceTab && call.args.sourceTab !== tabSlot) {
        const sourceDomain = this.lastReadDomainByTab.get(call.args.sourceTab);
        if (sourceDomain && sourceDomain !== domain) {
          return {
            decision: "confirm",
            reason: `Cross-tab data transfer from ${sourceDomain} (Tab ${call.args.sourceTab}) into ${domain} (Tab ${tabSlot}).`,
            crossDomainSource: sourceDomain,
          };
        }
      }

      if (call.tool === "click") {
        return {
          decision: "confirm",
          reason: `Confirm click on element ${call.args.ref} on ${domain} (may trigger form submit or state mutation).`,
        };
      }

      return { decision: "allow", reason: `Interact action allowed on ${domain}.` };
    }

    return { decision: "deny", reason: `Unhandled tool ${call.tool}` };
  }

  static redactCallArgs(call: ToolCall): Record<string, unknown> {
    return redactArguments(call.args as Record<string, unknown>);
  }
}
