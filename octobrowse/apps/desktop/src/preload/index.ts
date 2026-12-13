import { contextBridge, ipcRenderer } from "electron";
import type {
  AuditEntry,
  ConfirmationDetails,
  DomainGrant,
  SearchEngineId,
  TabSlot,
  TabSummary,
} from "@octobrowse/protocol";

const api = {
  isElectron: true as const,
  listTabs: (): Promise<TabSummary[]> => ipcRenderer.invoke("octobrowse:tabs-list"),
  navigateTab: (slot: TabSlot, input: string, engine: SearchEngineId) =>
    ipcRenderer.invoke("octobrowse:tab-navigate", slot, input, engine),
  goBack: (slot: TabSlot) => ipcRenderer.invoke("octobrowse:tab-back", slot),
  goForward: (slot: TabSlot) => ipcRenderer.invoke("octobrowse:tab-forward", slot),
  reloadOrStop: (slot: TabSlot) =>
    ipcRenderer.invoke("octobrowse:tab-reload-or-stop", slot),
  suspendTab: (slot: TabSlot) => ipcRenderer.invoke("octobrowse:tab-suspend", slot),
  closeTab: (slot: TabSlot) => ipcRenderer.invoke("octobrowse:tab-close", slot),
  setTabAiAccess: (slot: TabSlot, enabled: boolean) =>
    ipcRenderer.invoke("octobrowse:tab-ai-access", slot, enabled),
  setLayoutBounds: (bounds: Array<{ tabSlot: TabSlot; x: number; y: number; width: number; height: number }>) =>
    ipcRenderer.invoke("octobrowse:layout-bounds", bounds),
  setOverlayOpen: (open: boolean) => ipcRenderer.invoke("octobrowse:overlay-state", open),
  listPermissions: (): Promise<DomainGrant[]> =>
    ipcRenderer.invoke("octobrowse:permissions-list"),
  setPermission: (grant: DomainGrant): Promise<DomainGrant[]> =>
    ipcRenderer.invoke("octobrowse:permissions-set", grant),
  revokePermission: (domain: string): Promise<DomainGrant[]> =>
    ipcRenderer.invoke("octobrowse:permissions-revoke", domain),
  resolveConfirmation: (confirmationId: string, approved: boolean) =>
    ipcRenderer.invoke("octobrowse:confirmation-resolve", confirmationId, approved),
  getWorkerStatus: () => ipcRenderer.invoke("octobrowse:worker-status-get"),
  pairWorker: (workerUrl: string, pairingSecret?: string) =>
    ipcRenderer.invoke("octobrowse:worker-pair", workerUrl, pairingSecret),
  disconnectWorker: () => ipcRenderer.invoke("octobrowse:worker-disconnect"),
  revokeDevice: () => ipcRenderer.invoke("octobrowse:worker-revoke"),
  listAuditLogs: (): Promise<AuditEntry[]> =>
    ipcRenderer.invoke("octobrowse:audit-list"),
  wipeCloudflareToken: () => ipcRenderer.invoke("octobrowse:cf-token-wipe"),
  onTabsUpdated: (cb: (tabs: TabSummary[]) => void) => {
    const listener = (_e: unknown, tabs: TabSummary[]) => cb(tabs);
    ipcRenderer.on("octobrowse:tabs-updated", listener);
    return () => ipcRenderer.removeListener("octobrowse:tabs-updated", listener);
  },
  onWorkerStatus: (cb: (status: unknown) => void) => {
    const listener = (_e: unknown, status: unknown) => cb(status);
    ipcRenderer.on("octobrowse:worker-status", listener);
    return () => ipcRenderer.removeListener("octobrowse:worker-status", listener);
  },
  onTaskUpdate: (cb: (update: unknown) => void) => {
    const listener = (_e: unknown, update: unknown) => cb(update);
    ipcRenderer.on("octobrowse:task-update", listener);
    return () => ipcRenderer.removeListener("octobrowse:task-update", listener);
  },
  onConfirmationRequest: (cb: (details: ConfirmationDetails) => void) => {
    const listener = (_e: unknown, details: ConfirmationDetails) => cb(details);
    ipcRenderer.on("octobrowse:confirmation-request", listener);
    return () =>
      ipcRenderer.removeListener("octobrowse:confirmation-request", listener);
  },
};

contextBridge.exposeInMainWorld("octobrowse", api);
