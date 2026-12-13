import { app, safeStorage } from "electron";
import fs from "fs";
import path from "path";

export interface StoredSecrets {
  workerUrl?: string;
  deviceId?: string;
  accessToken?: string;
  refreshToken?: string;
  cloudflareDeployToken?: string;
  cloudflareAccountId?: string;
}

export class KeychainStore {
  private secretsPath: string;
  private workspacePath: string;

  constructor() {
    const dir = app.getPath("userData");
    this.secretsPath = path.join(dir, "octobrowse.secrets.enc");
    this.workspacePath = path.join(dir, "octobrowse.workspace.enc");
  }

  private encryptObject(obj: unknown): Buffer {
    const json = JSON.stringify(obj);
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error(
        "OS keychain encryption (safeStorage) is unavailable; refusing plaintext secret storage."
      );
    }
    return safeStorage.encryptString(json);
  }

  private decryptObject<T>(filePath: string, fallback: T): T {
    if (!fs.existsSync(filePath)) return fallback;
    if (!safeStorage.isEncryptionAvailable()) {
      return fallback;
    }
    try {
      const buf = fs.readFileSync(filePath);
      const plain = safeStorage.decryptString(buf);
      return JSON.parse(plain) as T;
    } catch {
      return fallback;
    }
  }

  readSecrets(): StoredSecrets {
    return this.decryptObject<StoredSecrets>(this.secretsPath, {});
  }

  writeSecrets(next: Partial<StoredSecrets>): void {
    const current = this.readSecrets();
    const merged = { ...current, ...next };
    const encrypted = this.encryptObject(merged);
    fs.writeFileSync(this.secretsPath, encrypted);
  }

  wipeCloudflareToken(): void {
    const current = this.readSecrets();
    delete current.cloudflareDeployToken;
    delete current.cloudflareAccountId;
    fs.writeFileSync(this.secretsPath, this.encryptObject(current));
  }

  wipeWorkerTokens(): void {
    const current = this.readSecrets();
    delete current.accessToken;
    delete current.refreshToken;
    fs.writeFileSync(this.secretsPath, this.encryptObject(current));
  }

  saveWorkspaceState<T>(state: T): void {
    if (!safeStorage.isEncryptionAvailable()) return;
    fs.writeFileSync(this.workspacePath, this.encryptObject(state));
  }

  loadWorkspaceState<T>(fallback: T): T {
    return this.decryptObject<T>(this.workspacePath, fallback);
  }
}
