import { app } from "electron";
import fs from "fs";
import path from "path";
import type { AuditEntry } from "@octobrowse/protocol";

export class AuditLogger {
  private logFilePath: string;

  constructor() {
    this.logFilePath = path.join(app.getPath("userData"), "octobrowse.audit.jsonl");
  }

  append(entry: AuditEntry): void {
    const line = `${JSON.stringify(entry)}\n`;
    fs.appendFileSync(this.logFilePath, line, { encoding: "utf8" });
  }

  readRecent(limit = 200): AuditEntry[] {
    if (!fs.existsSync(this.logFilePath)) return [];
    const lines = fs
      .readFileSync(this.logFilePath, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean);
    const recent = lines.slice(-limit).reverse();
    const parsed: AuditEntry[] = [];
    for (const line of recent) {
      try {
        parsed.push(JSON.parse(line) as AuditEntry);
      } catch {
        // skip corrupted line
      }
    }
    return parsed;
  }
}
