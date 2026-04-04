import { ipcMain } from "electron";
import {
  listTransactionsForDisplay,
  updateTransactionCategory,
  deleteTransaction,
  deleteTransactionsByIds,
  bulkUpdateTransactionCategory,
  getCategoryById,
  countTransactions,
} from "@arthiq/db";
import { EventBusEventType } from "../event-bus.js";
import type { EventBusService } from "../event-bus.js";

const IPC_NAMESPACE = "arthiq";

const DEFAULT_LIMIT = 50;
const DEFAULT_OFFSET = 0;

export interface TransactionsIpcDeps {
  getConnection: () => import("@arthiq/db").DuckDBConnection;
  eventBus: EventBusService;
}

export function registerTransactionsIpc(deps: TransactionsIpcDeps): void {
  const { getConnection, eventBus } = deps;

  ipcMain.handle(
    `${IPC_NAMESPACE}:transactions:list`,
    async (
      _event,
      payload: { limit?: number; offset?: number }
    ): Promise<
      Array<{
        id: number;
        email_id: number;
        date: string;
        amount: number;
        category_id: string | null;
        category_code: string | null;
        category_ai: string | null;
        category_user: string | null;
        merchant_name: string | null;
        account_id: string | null;
      }>
    > => {
      try {
        const limit = Math.min(Math.max(1, payload?.limit ?? DEFAULT_LIMIT), 500);
        const offset = Math.max(0, payload?.offset ?? DEFAULT_OFFSET);
        const conn = getConnection();
        const result = await listTransactionsForDisplay(conn, { limit, offset });
        return Array.isArray(result) ? result : [];
      } catch (err) {
        console.error("[transactions:list]", err);
        return [];
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:transactions:count`,
    async (_event): Promise<{ count: number }> => {
      try {
        const conn = getConnection();
        const count = await countTransactions(conn);
        return { count };
      } catch (err) {
        console.error("[transactions:count]", err);
        return { count: 0 };
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:transaction:category:update`,
    async (
      _event,
      payload: { transactionId?: string | number; categoryId?: string }
    ): Promise<{
      id: number;
      email_id: number;
      amount: number;
      date: string;
      category_code: string | null;
      category_ai: string | null;
      category_user: string | null;
    }> => {
      if (payload?.transactionId == null) {
        throw new Error("Missing transactionId");
      }
      if (payload?.categoryId == null || payload.categoryId === "") {
        throw new Error("Missing categoryId");
      }
      const transactionId = typeof payload.transactionId === "string" ? Number(payload.transactionId) : payload.transactionId;
      if (isNaN(transactionId)) {
        throw new Error("Invalid transactionId");
      }
      const categoryId = payload.categoryId.trim();
      const conn = getConnection();
      const category = await getCategoryById(conn, categoryId);
      if (!category) {
        throw new Error(`Invalid category: ${categoryId}`);
      }
      const updated = await updateTransactionCategory(
        conn,
        transactionId,
        category.id,
        category.name
      );
      eventBus.emit(EventBusEventType.TRANSACTIONS_CHANGED);
      const effectiveCategory = updated.category_user ?? updated.category_ai ?? null;
      return {
        id: updated.id,
        email_id: updated.email_id,
        amount: updated.amount,
        date: updated.date,
        category_code: effectiveCategory,
        category_ai: updated.category_ai,
        category_user: updated.category_user,
      };
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:transaction:category:clear`,
    async (
      _event,
      payload: { transactionId?: string | number }
    ): Promise<{
      id: number;
      email_id: number;
      amount: number;
      date: string;
      category_code: string | null;
      category_ai: string | null;
      category_user: string | null;
    }> => {
      if (payload?.transactionId == null) {
        throw new Error("Missing transactionId");
      }
      const transactionId = typeof payload.transactionId === "string" ? Number(payload.transactionId) : payload.transactionId;
      if (isNaN(transactionId)) {
        throw new Error("Invalid transactionId");
      }
      const conn = getConnection();
      const updated = await updateTransactionCategory(conn, transactionId, null, null);
      const effectiveCategory = updated.category_user ?? updated.category_ai ?? null;
      eventBus.emit(EventBusEventType.TRANSACTIONS_CHANGED);
      return {
        id: updated.id,
        email_id: updated.email_id,
        amount: updated.amount,
        date: updated.date,
        category_code: effectiveCategory,
        category_ai: updated.category_ai,
        category_user: updated.category_user,
      };
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:transaction:delete`,
    async (
      _event,
      payload: { transactionId?: number | string }
    ): Promise<{ deleted: boolean }> => {
      if (payload?.transactionId == null) {
        throw new Error("Missing transactionId");
      }
      const transactionId =
        typeof payload.transactionId === "string"
          ? Number(payload.transactionId)
          : payload.transactionId;
      if (!Number.isFinite(transactionId)) {
        throw new Error("Invalid transactionId");
      }
      const conn = getConnection();
      await deleteTransaction(conn, transactionId);
      eventBus.emit(EventBusEventType.TRANSACTIONS_CHANGED);
      return { deleted: true };
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:transactions:bulkDelete`,
    async (
      _event,
      payload: { transactionIds?: (string | number)[] }
    ): Promise<{ deleted: number }> => {
      if (!Array.isArray(payload?.transactionIds)) {
        throw new Error("Missing transactionIds");
      }
      const ids = payload.transactionIds
        .map((id) => (typeof id === "string" ? Number(id) : id))
        .filter((n) => Number.isFinite(n));
      const conn = getConnection();
      const deleted = await deleteTransactionsByIds(conn, ids);
      eventBus.emit(EventBusEventType.TRANSACTIONS_CHANGED);
      return { deleted };
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:transactions:bulkSetCategory`,
    async (
      _event,
      payload: { transactionIds?: (string | number)[]; categoryId?: string }
    ): Promise<{ updated: number }> => {
      if (!Array.isArray(payload?.transactionIds)) {
        throw new Error("Missing transactionIds");
      }
      if (payload?.categoryId == null || payload.categoryId === "") {
        throw new Error("Missing categoryId");
      }
      const categoryId = payload.categoryId.trim();
      const ids = payload.transactionIds
        .map((id) => (typeof id === "string" ? Number(id) : id))
        .filter((n) => Number.isFinite(n));
      const conn = getConnection();
      const category = await getCategoryById(conn, categoryId);
      if (!category) {
        throw new Error(`Invalid category: ${categoryId}`);
      }
      const updated = await bulkUpdateTransactionCategory(
        conn,
        ids,
        category.id,
        category.name
      );
      eventBus.emit(EventBusEventType.TRANSACTIONS_CHANGED);
      return { updated };
    }
  );
}
