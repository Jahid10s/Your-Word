import { app, BrowserWindow, ipcMain } from "electron";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import {
  DomainGrantSchema,
  TabSlotSchema,
  type SearchEngineId,
  type TabSlot,
} from "@octobrowse/protocol";
import { AuditLogger } from "./audit.js";
import { BridgeClient } from "./bridge-client.js";
import { KeychainStore } from "./keychain.js";
import { PermissionEngine } from "./permissions.js";
import { TabManager, type PanelBoundPayload } from "./tab-manager.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function verifyIpcSender(event: Electron.IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? "";
  if (
    !url.startsWith("http://localhost:5173") &&
    !url.startsWith("file://")
  ) {
    throw new Error(`Rejected IPC call from untrusted origin: ${url}`);
  }
}

app.whenReady().then(() => {
  const keychain = new KeychainStore();
  const permissions = new PermissionEngine();
  const audit = new AuditLogger();

  const savedWorkspace = keychain.loadWorkspaceState<{
    tabs?: ReturnType<TabManager["listTabs"]>;
  }>({});

  const mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 960,
    minHeight: 640,
    title: "OctoBrowse",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  // Strict CSP & navigation allowlist for UI chrome window
  mainWindow.webContents.session.webRequest.onHeadersReceived(
    (details, callback) => {
      if (
        details.url.startsWith("http://localhost:5173") ||
        details.url.startsWith("file://")
      ) {
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            "Content-Security-Policy": [
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https: wss:;",
            ],
          },
        });
        return;
      }
      callback({ responseHeaders: details.responseHeaders });
    }
  );

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("http://localhost:5173") && !url.startsWith("file://")) {
      event.preventDefault();
    }
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  const tabManager = new TabManager(
    mainWindow,
    path.join(__dirname, "../page-agent/preload.js"),
    savedWorkspace.tabs,
    (tabs) => {
      mainWindow.webContents.send("octobrowse:tabs-updated", tabs);
      keychain.saveWorkspaceState({ tabs });
    }
  );

  const bridge = new BridgeClient(
    keychain,
    tabManager,
    permissions,
    audit,
    (status) => mainWindow.webContents.send("octobrowse:worker-status", status),
    (update) => mainWindow.webContents.send("octobrowse:task-update", update),
    (details) =>
      mainWindow.webContents.send("octobrowse:confirmation-request", details)
  );

  ipcMain.handle("octobrowse:tabs-list", (e) => {
    verifyIpcSender(e);
    return tabManager.listTabs();
  });

  ipcMain.handle(
    "octobrowse:tab-navigate",
    async (e, slot: TabSlot, input: string, engine: SearchEngineId) => {
      verifyIpcSender(e);
      return tabManager.navigate(TabSlotSchema.parse(slot), input, engine);
    }
  );

  ipcMain.handle("octobrowse:tab-back", (e, slot: TabSlot) => {
    verifyIpcSender(e);
    tabManager.goBack(TabSlotSchema.parse(slot));
  });

  ipcMain.handle("octobrowse:tab-forward", (e, slot: TabSlot) => {
    verifyIpcSender(e);
    tabManager.goForward(TabSlotSchema.parse(slot));
  });

  ipcMain.handle("octobrowse:tab-reload-or-stop", (e, slot: TabSlot) => {
    verifyIpcSender(e);
    tabManager.reloadOrStop(TabSlotSchema.parse(slot));
  });

  ipcMain.handle("octobrowse:tab-suspend", (e, slot: TabSlot) => {
    verifyIpcSender(e);
    tabManager.suspendTab(TabSlotSchema.parse(slot));
  });

  ipcMain.handle("octobrowse:tab-close", (e, slot: TabSlot) => {
    verifyIpcSender(e);
    tabManager.closeTab(TabSlotSchema.parse(slot));
  });

  ipcMain.handle("octobrowse:tab-ai-access", (e, slot: TabSlot, enabled: boolean) => {
    verifyIpcSender(e);
    tabManager.setTabAiAccess(TabSlotSchema.parse(slot), Boolean(enabled));
  });

  ipcMain.handle("octobrowse:layout-bounds", (e, bounds: PanelBoundPayload[]) => {
    verifyIpcSender(e);
    tabManager.applyBounds(bounds);
  });

  ipcMain.handle("octobrowse:overlay-state", (e, open: boolean) => {
    verifyIpcSender(e);
    tabManager.setOverlayOpen(Boolean(open));
  });

  ipcMain.handle("octobrowse:permissions-list", (e) => {
    verifyIpcSender(e);
    return permissions.listGrants();
  });

  ipcMain.handle("octobrowse:permissions-set", (e, grant: unknown) => {
    verifyIpcSender(e);
    const parsed = DomainGrantSchema.parse(grant);
    permissions.setGrant(parsed);
    return permissions.listGrants();
  });

  ipcMain.handle("octobrowse:permissions-revoke", (e, domain: string) => {
    verifyIpcSender(e);
    permissions.revokeGrant(domain);
    return permissions.listGrants();
  });

  ipcMain.handle(
    "octobrowse:confirmation-resolve",
    (e, confirmationId: string, approved: boolean) => {
      verifyIpcSender(e);
      bridge.resolveConfirmation(confirmationId, Boolean(approved));
    }
  );

  ipcMain.handle("octobrowse:worker-status-get", (e) => {
    verifyIpcSender(e);
    return bridge.getStatus();
  });

  ipcMain.handle(
    "octobrowse:worker-pair",
    async (e, workerUrl: string, pairingSecret?: string) => {
      verifyIpcSender(e);
      const base = workerUrl.replace(/\/$/, "");
      const deviceId =
        keychain.readSecrets().deviceId ??
        `dev_${crypto.randomUUID().slice(0, 12)}`;
      const startResp = await fetch(`${base}/pair/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, pairingSecret }),
      });
      if (!startResp.ok) {
        throw new Error(`Pairing start failed: ${await startResp.text()}`);
      }
      const startData = (await startResp.json()) as {
        code: string;
        expiresAtMs: number;
        signature: string;
      };
      const completeResp = await fetch(`${base}/pair/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, ...startData }),
      });
      if (!completeResp.ok) {
        throw new Error(`Pairing complete failed: ${await completeResp.text()}`);
      }
      const tokens = (await completeResp.json()) as {
        accessToken: string;
        refreshToken: string;
      };
      keychain.writeSecrets({
        workerUrl: base,
        deviceId,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      });
      await bridge.connect();
      return { paired: true, code: startData.code };
    }
  );

  ipcMain.handle("octobrowse:worker-disconnect", (e) => {
    verifyIpcSender(e);
    bridge.disconnect(true);
  });

  ipcMain.handle("octobrowse:worker-revoke", async (e) => {
    verifyIpcSender(e);
    const secrets = keychain.readSecrets();
    if (secrets.workerUrl && secrets.accessToken) {
      await fetch(`${secrets.workerUrl}/pair/revoke`, {
        method: "POST",
        headers: { Authorization: `Bearer ${secrets.accessToken}` },
      });
    }
    keychain.wipeWorkerTokens();
    bridge.disconnect(true);
  });

  ipcMain.handle("octobrowse:audit-list", (e) => {
    verifyIpcSender(e);
    return audit.readRecent(200);
  });

  ipcMain.handle("octobrowse:cf-token-wipe", (e) => {
    verifyIpcSender(e);
    keychain.wipeCloudflareToken();
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, "../../dist/index.html"));
  }

  app.on("before-quit", () => {
    bridge.disconnect(true);
    tabManager.destroy();
  });
});
