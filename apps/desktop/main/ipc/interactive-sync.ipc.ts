import { ipcMain, BrowserWindow } from "electron";
import {
  getConnection,
  listAccounts,
  insertEmailRaw,
  getEmailIdByAccountProviderMessage,
  getEmailIdByContentHash,
  listCategories,
  getOrCreateByName,
  insertTransaction,
} from "@arthiq/db";
import type { AccountRow } from "@arthiq/db";
import {
  createInteractiveSyncSession,
  type InteractiveSyncSession,
  type InteractiveSyncEventPayload,
} from "../sync/interactive-sync-session.js";
import { EventBusEventType } from "../event-bus.js";
import type { EventBusService } from "../event-bus.js";

const IPC_NAMESPACE = "arthiq";
const SYNC_EVENT_CHANNEL = "arthiq:email:sync:event";
const IS_DEV = process.env.NODE_ENV !== "production";

const sessions = new Map<string, InteractiveSyncSession>();

/**
 * Cancel all active sync sessions and clear the sessions map.
 * Call at start of full data reset so no sync is in progress during DB deletes.
 */
export function cancelAllSessions(): void {
  for (const session of sessions.values()) {
    session.cancel();
  }
  sessions.clear();
}

export interface InteractiveSyncIpcDeps {
  getAccessToken: (accountId: string) => Promise<string>;
  emailService: import("@arthiq/core").EmailService;
  themeService: { setLastSyncAt: (iso: string) => void };
  eventBus: EventBusService;
}

function emitInteractiveEvent(payload: InteractiveSyncEventPayload): void {
  try {
    const wins = BrowserWindow.getAllWindows();
    wins.forEach((win) => {
      try {
        if (
          !win.isDestroyed() &&
          win.webContents &&
          !win.webContents.isDestroyed()
        ) {
          win.webContents.send(SYNC_EVENT_CHANNEL, payload);
        }
      } catch {
        // ignore per-window send errors
      }
    });
  } catch {
    // ignore
  }
}

export function registerInteractiveSyncIpc(deps: InteractiveSyncIpcDeps): void {
  ipcMain.handle(
    `${IPC_NAMESPACE}:email:sync:startInteractive`,
    async (
      _event,
      payload: {
        accountId?: string;
        fromDate?: string;
        toDate?: string;
        pageSize?: number;
      }
    ): Promise<{ sessionId: string }> => {
      if (sessions.size >= 1) {
        throw new Error("Another sync is already in progress. Cancel it or wait for it to finish.");
      }
      if (payload?.accountId == null || payload.accountId === "") {
        throw new Error("Missing accountId");
      }
      const fromDate = payload.fromDate != null ? new Date(payload.fromDate) : undefined;
      const toDate = payload.toDate != null ? new Date(payload.toDate) : undefined;
      if (fromDate == null || !Number.isFinite(fromDate.getTime())) {
        throw new Error("Invalid or missing fromDate");
      }
      if (toDate == null || !Number.isFinite(toDate.getTime())) {
        throw new Error("Invalid or missing toDate");
      }
      if (toDate.getTime() < fromDate.getTime()) {
        throw new Error("toDate must be after fromDate");
      }

      const conn = getConnection();
      const accounts = await listAccounts(conn);
      const account = accounts.find(
        (a: AccountRow) => a.account_id === payload.accountId
      );
      if (!account || (account.status ?? "") !== "connected") {
        throw new Error("Account not found or not connected");
      }

      const session = createInteractiveSyncSession({
        accountId: payload.accountId,
        fromDate,
        toDate,
        pageSize: payload.pageSize,
        deps: {
          getConnection,
          listAccounts: async (c) => {
            const rows = await listAccounts(c);
            return rows.map((r: AccountRow) => ({
              account_id: r.account_id,
              provider: r.provider ?? "",
            }));
          },
          insertEmailRaw,
          getEmailIdByAccountProviderMessage,
          getEmailIdByContentHash,
          listCategories,
          getOrCreateByName,
          insertTransaction,
          getAccessToken: deps.getAccessToken,
          emailService: deps.emailService,
          emitEvent: emitInteractiveEvent,
        },
      });

      sessions.set(session.sessionId, session);
      if (IS_DEV) {
        console.log("[diagnostics] sync session start", session.sessionId, payload.accountId);
      }

      session.run().catch((err) => {
        console.error("[interactive-sync]", session.sessionId, err);
        if (IS_DEV) console.log("[diagnostics] sync session error", session.sessionId);
        sessions.delete(session.sessionId);
      });

      return { sessionId: session.sessionId };
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:email:email:markTransaction`,
    async (
      _event,
      payload: { sessionId?: string; emailId?: string; category?: string }
    ): Promise<void> => {
      if (payload?.sessionId == null || payload?.emailId == null) {
        throw new Error("Missing sessionId or emailId");
      }
      const session = sessions.get(payload.sessionId);
      if (!session) {
        throw new Error("Session not found");
      }
      session.setOverride(payload.emailId, {
        isTransactional: true,
        category: payload.category,
      });
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:email:email:markIgnored`,
    async (
      _event,
      payload: { sessionId?: string; emailId?: string }
    ): Promise<void> => {
      if (payload?.sessionId == null || payload?.emailId == null) {
        throw new Error("Missing sessionId or emailId");
      }
      const session = sessions.get(payload.sessionId);
      if (!session) {
        throw new Error("Session not found");
      }
      session.setOverride(payload.emailId, { isTransactional: false });
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:email:sync:commit`,
    async (
      _event,
      payload: { sessionId?: string }
    ): Promise<{ inserted: number; transactionsCreated: number }> => {
      if (payload?.sessionId == null) {
        throw new Error("Missing sessionId");
      }
      const session = sessions.get(payload.sessionId);
      if (!session) {
        throw new Error("Session not found");
      }
      try {
        const result = await session.commit();
        sessions.delete(payload.sessionId);
        if (IS_DEV) console.log("[diagnostics] sync session commit", payload.sessionId, result);
        deps.themeService.setLastSyncAt(new Date().toISOString());
        deps.eventBus.emit(EventBusEventType.TRANSACTIONS_CHANGED);
        return result;
      } catch (err) {
        throw err;
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:email:sync:cancel`,
    async (_event, payload: { sessionId?: string }): Promise<void> => {
      if (payload?.sessionId == null) {
        throw new Error("Missing sessionId");
      }
      const session = sessions.get(payload.sessionId);
      if (session) {
        session.cancel();
        sessions.delete(payload.sessionId);
        if (IS_DEV) console.log("[diagnostics] sync session cancel", payload.sessionId);
      }
    }
  );
}
