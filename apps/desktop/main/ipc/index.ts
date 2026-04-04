import { readFileSync, existsSync } from "fs";
import path from "path";
import { app, ipcMain, shell, BrowserWindow } from "electron";
// Native module: run electron-rebuild after npm install (main process only).
import keytar from "keytar";
import {
  getConnection,
  createAccount,
  listAccounts,
  updateAccountStatus,
  deleteAccount,
  getSyncState,
  listTransactionsForExport,
  MAX_EXPORT_ROWS,
  resetAllData,
  type TransactionDisplayRow,
} from "@arthiq/db";
import {
  createKeytarTokenStore,
  AuthService,
  EmailService,
} from "@arthiq/core";
import { startOAuthServer } from "../oauth-server.js";
import { registerEmailIpc } from "./email.ipc.js";
import { registerInteractiveSyncIpc, cancelAllSessions } from "./interactive-sync.ipc.js";
import { registerTransactionsIpc } from "./transactions.ipc.js";
import { registerCategoriesIpc } from "./categories.ipc.js";
import { registerReportsIpc } from "./reports.ipc.js";
import { registerDashboardIpc } from "./dashboard.ipc.js";
import { registerEventsIpc } from "./events.ipc.js";
import { getEventBus, EventBusEventType } from "../event-bus.js";

const IPC_NAMESPACE = "arthiq";
const KEYTAR_SERVICE = "arthiq-email";
// __dirname is available in CommonJS (main process is compiled to CJS)

function getAppVersion(): string {
  const pkgPath = path.resolve(__dirname, "..", "..", "..", "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf-8")) as { version?: string };
  return pkg.version ?? "0.0.0";
}

function getAppInfo(): { version: string; license: string } {
  const pkgPath = path.resolve(__dirname, "..", "..", "..", "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf-8")) as {
    version?: string;
    license?: string;
  };
  return {
    version: pkg.version ?? "0.0.0",
    license: typeof pkg.license === "string" ? pkg.license : "Proprietary",
  };
}

export interface RegisterIpcHandlersDeps {
  themeService: {
    setLastSyncAt: (iso: string) => void;
    setPreference: (preference: "system" | "light" | "dark") => unknown;
    clearLastSyncAt: () => void;
  };
}

export function registerIpcHandlers(deps: RegisterIpcHandlersDeps): void {
  const { themeService } = deps;
  const tokenStore = createKeytarTokenStore(keytar, KEYTAR_SERVICE);
  const authService = new AuthService({
    tokenStore,
    openExternal: (url: string) => shell.openExternal(url),
  });
  const emailService = new EmailService();

  registerEmailIpc({
    authService,
    emailService,
    getConnection,
    listAccounts,
    createAccount,
    updateAccountStatus,
    deleteAccount,
    getSyncState,
    startOAuthServer,
  });

  const eventBus = getEventBus();
  registerEventsIpc();
  registerTransactionsIpc({ getConnection, eventBus });
  registerCategoriesIpc({ getConnection, eventBus });
  registerReportsIpc({ getConnection });
  registerDashboardIpc({ getConnection });

  registerInteractiveSyncIpc({
    getAccessToken: (accountId: string) => authService.getValidAccessToken(accountId),
    emailService,
    themeService,
    eventBus,
  });

  ipcMain.handle(`${IPC_NAMESPACE}:app:ping`, () => {
    return Promise.resolve("pong");
  });

  ipcMain.handle(`${IPC_NAMESPACE}:app:version`, () => {
    return Promise.resolve(getAppVersion());
  });

  ipcMain.handle(`${IPC_NAMESPACE}:app:getAppInfo`, () => {
    return Promise.resolve(getAppInfo());
  });

  ipcMain.handle(`${IPC_NAMESPACE}:app:dataPath`, () => {
    return Promise.resolve({ dataPath: app.getPath("userData") });
  });

  ipcMain.handle(`${IPC_NAMESPACE}:app:openDataFolder`, () => {
    const userDataPath = app.getPath("userData");
    return shell.openPath(userDataPath);
  });

  ipcMain.handle(`${IPC_NAMESPACE}:app:openLicense`, () => {
    const licensePath = path.join(app.getAppPath(), "LICENSE");
    if (existsSync(licensePath)) {
      return shell.openPath(licensePath);
    }
    return Promise.resolve({ error: "LICENSE file not found" });
  });

  ipcMain.handle(
    `${IPC_NAMESPACE}:data:export`,
    async (
      _event,
      payload: { fromDate?: string; toDate?: string }
    ): Promise<{ csv: string; truncated?: boolean; maxRows?: number }> => {
      try {
        const conn = getConnection();
        const rows = await listTransactionsForExport(conn, {
          fromDate: payload?.fromDate,
          toDate: payload?.toDate,
          maxRows: MAX_EXPORT_ROWS,
        });
        const escape = (s: string | null | undefined): string => {
          if (s == null) return "";
          const t = String(s);
          if (t.includes('"') || t.includes(",") || t.includes("\n"))
            return `"${t.replace(/"/g, '""')}"`;
          return t;
        };
        const header = "date,amount,category,merchant,account_id";
        const lines = rows.map((r: TransactionDisplayRow) =>
          `${escape(r.date)},${r.amount},${escape(r.category_code)},${escape(r.merchant_name)},${escape(r.account_id)}`
        );
        const csv = [header, ...lines].join("\n");
        const truncated = rows.length >= MAX_EXPORT_ROWS;
        return truncated ? { csv, truncated: true, maxRows: MAX_EXPORT_ROWS } : { csv };
      } catch (err) {
        console.error("[data:export]", err);
        return { csv: "" };
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:data:resetAll`,
    async (): Promise<{ success: true }> => {
      cancelAllSessions();
      const conn = getConnection();
      const accounts = await listAccounts(conn);
      for (const row of accounts) {
        const provider = row.provider as "gmail" | "outlook" | undefined;
        if (provider === "gmail" || provider === "outlook") {
          await authService.revoke(row.account_id, provider);
        }
      }
      await resetAllData(conn);
      themeService.setPreference("system");
      themeService.clearLastSyncAt();
      const bus = getEventBus();
      bus.emit(EventBusEventType.TRANSACTIONS_CHANGED);
      bus.emit(EventBusEventType.CATEGORIES_CHANGED);
      bus.emit(EventBusEventType.ACCOUNTS_CHANGED);
      try {
        BrowserWindow.getAllWindows().forEach((win) => {
          try {
            if (
              !win.isDestroyed() &&
              win.webContents &&
              !win.webContents.isDestroyed()
            ) {
              win.webContents.send("arthiq:reports:invalidate");
            }
          } catch {
            // ignore per-window send errors
          }
        });
      } catch {
        // ignore
      }
      return { success: true };
    }
  );
}
