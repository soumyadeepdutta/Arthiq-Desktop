import { ipcMain } from "electron";
import {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  getCategoryById,
  getCategoryByName,
  countTransactionsByCategoryId,
  reassignTransactionsFromCategory,
} from "@arthiq/db";
import type { CategoryRow } from "@arthiq/db";
import { EventBusEventType } from "../event-bus.js";
import type { EventBusService } from "../event-bus.js";

const IPC_NAMESPACE = "arthiq";

export interface CategoriesIpcDeps {
  getConnection: () => import("@arthiq/db").DuckDBConnection;
  eventBus: EventBusService;
}

export function registerCategoriesIpc(deps: CategoriesIpcDeps): void {
  const { getConnection, eventBus } = deps;

  ipcMain.handle(
    `${IPC_NAMESPACE}:categories:list`,
    async (): Promise<CategoryRow[]> => {
      const conn = getConnection();
      return listCategories(conn);
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:categories:create`,
    async (
      _event,
      payload: { name?: string; icon?: string | null; color?: string | null }
    ): Promise<CategoryRow> => {
      const name = payload?.name?.trim();
      if (name == null || name === "") {
        throw new Error("Category name is required");
      }
      const conn = getConnection();
      const existing = await getCategoryByName(conn, name);
      if (existing) {
        throw new Error(`Category already exists: ${name}`);
      }
      const result = await createCategory(conn, {
        name,
        icon: payload?.icon ?? null,
        color: payload?.color ?? null,
      });
      eventBus.emit(EventBusEventType.CATEGORIES_CHANGED);
      return result;
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:categories:update`,
    async (
      _event,
      payload: { id?: string; name?: string; icon?: string | null; color?: string | null }
    ): Promise<CategoryRow> => {
      const id = payload?.id?.trim();
      if (id == null || id === "") {
        throw new Error("Category id is required");
      }
      const conn = getConnection();
      const existing = await getCategoryById(conn, id);
      if (!existing) {
        throw new Error(`Category not found: ${id}`);
      }
      if (payload.name !== undefined) {
        const name = payload.name.trim();
        if (name === "") throw new Error("Category name cannot be empty");
        const byName = await getCategoryByName(conn, name);
        if (byName && byName.id !== id) {
          throw new Error(`Category already exists: ${name}`);
        }
      }
      const result = await updateCategory(conn, id, {
        name: payload.name,
        icon: payload.icon,
        color: payload.color,
      });
      eventBus.emit(EventBusEventType.CATEGORIES_CHANGED);
      return result;
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:categories:transactionCount`,
    async (_event, payload: { id?: string }): Promise<number> => {
      const id = payload?.id?.trim();
      if (id == null || id === "") {
        throw new Error("Category id is required");
      }
      const conn = getConnection();
      return countTransactionsByCategoryId(conn, id);
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:categories:delete`,
    async (
      _event,
      payload: {
        id?: string;
        reassignToId?: string;
        setUncategorized?: boolean;
      }
    ): Promise<CategoryRow[]> => {
      const id = payload?.id?.trim();
      if (id == null || id === "") {
        throw new Error("Category id is required");
      }
      const conn = getConnection();
      const category = await getCategoryById(conn, id);
      if (!category) {
        throw new Error(`Category not found: ${id}`);
      }
      const count = await countTransactionsByCategoryId(conn, id);
      if (count > 0) {
        if (payload?.setUncategorized === true) {
          await reassignTransactionsFromCategory(conn, id, { setUncategorized: true });
        } else if (payload?.reassignToId != null && payload.reassignToId.trim() !== "") {
          const target = await getCategoryById(conn, payload.reassignToId.trim());
          if (!target) throw new Error(`Target category not found: ${payload.reassignToId}`);
          if (target.id === id) throw new Error("Cannot reassign to the same category");
          await reassignTransactionsFromCategory(conn, id, {
            reassignToId: target.id,
            reassignToName: target.name,
          });
        } else {
          throw new Error(
            `Category is used by ${count} transaction(s). Provide reassignToId or setUncategorized.`
          );
        }
      }
      await deleteCategory(conn, id);
      eventBus.emit(EventBusEventType.CATEGORIES_CHANGED);
      return listCategories(conn);
    }
  );
}
