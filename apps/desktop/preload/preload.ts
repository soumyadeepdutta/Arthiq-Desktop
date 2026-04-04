import { contextBridge, ipcRenderer } from "electron";

export type ThemePreference = "system" | "light" | "dark";
export type EffectiveTheme = "light" | "dark";
export interface ThemeState {
  preference: ThemePreference;
  effectiveTheme: EffectiveTheme;
}

const themeUpdatedChannel = "arthiq:theme:updated";
const syncEventChannel = "arthiq:email:sync:event";
const eventsChannel = "arthiq:events:event";

export type AppEventType = "TRANSACTIONS_CHANGED" | "CATEGORIES_CHANGED" | "ACCOUNTS_CHANGED";

export interface SyncEventPayload {
  sessionId: string;
  emailId: string;
  from: string;
  subject: string;
  receivedAt: string;
  bodyPreview: string;
  detection: { isTransactionalSuggestion: boolean; reason: string };
  parsing?: { amount?: number; merchant?: string; direction?: "EXPENSE" | "INCOME" };
  sessionStage?: "created" | "fetching" | "reviewing" | "completed" | "cancelled" | "limit_reached";
}


contextBridge.exposeInMainWorld("arthiq", {
  ping: () => ipcRenderer.invoke("arthiq:app:ping") as Promise<string>,
  getVersion: () => ipcRenderer.invoke("arthiq:app:version") as Promise<string>,
  getAppInfo: () =>
    ipcRenderer.invoke("arthiq:app:getAppInfo") as Promise<{ version: string; license: string }>,
  getSettings: () =>
    ipcRenderer.invoke("arthiq:settings:get") as Promise<{ theme: ThemePreference; lastSyncAt: string | null }>,
  getDataPath: () =>
    ipcRenderer.invoke("arthiq:app:dataPath") as Promise<{ dataPath: string }>,
  openDataFolder: () => ipcRenderer.invoke("arthiq:app:openDataFolder") as Promise<string>,
  openLicense: () => ipcRenderer.invoke("arthiq:app:openLicense") as Promise<string | { error: string }>,
  exportTransactions: (params: { fromDate?: string; toDate?: string }) =>
    ipcRenderer.invoke("arthiq:data:export", params) as Promise<{
      csv: string;
      truncated?: boolean;
      maxRows?: number;
    }>,
  resetAll: () =>
    ipcRenderer.invoke("arthiq:data:resetAll") as Promise<{ success: true }>,
  email: {
    connect: (provider: "outlook" | "gmail") =>
      ipcRenderer.invoke("arthiq:email:connect", { provider }),
    disconnect: (accountId: string) =>
      ipcRenderer.invoke("arthiq:email:disconnect", { accountId }),
    list: () => ipcRenderer.invoke("arthiq:email:list"),
    getRaw: (emailId: number) =>
      ipcRenderer.invoke("arthiq:email:raw:get", { emailId }) as Promise<{
        subject: string;
        from: string;
        to: string;
        date: string;
        body_text: string;
        body_html?: string;
      } | null>,
    startInteractiveSync: (params: {
      accountId: string;
      fromDate: string;
      toDate: string;
      pageSize?: number;
    }) => ipcRenderer.invoke("arthiq:email:sync:startInteractive", params) as Promise<{ sessionId: string }>,
    markTransaction: (sessionId: string, emailId: string, category?: string) =>
      ipcRenderer.invoke("arthiq:email:email:markTransaction", { sessionId, emailId, category }) as Promise<void>,
    markIgnored: (sessionId: string, emailId: string) =>
      ipcRenderer.invoke("arthiq:email:email:markIgnored", { sessionId, emailId }) as Promise<void>,
    commitSync: (sessionId: string) =>
      ipcRenderer.invoke("arthiq:email:sync:commit", { sessionId }) as Promise<{
        inserted: number;
        transactionsCreated: number;
      }>,
    cancelSync: (sessionId: string) =>
      ipcRenderer.invoke("arthiq:email:sync:cancel", { sessionId }) as Promise<void>,
    onSyncEvent: (callback: (payload: SyncEventPayload) => void) => {
      const listener = (_: unknown, payload: SyncEventPayload) => callback(payload);
      ipcRenderer.on(syncEventChannel, listener);
      return () => {
        ipcRenderer.off(syncEventChannel, listener);
      };
    },
  },
  categories: {
    list: () =>
      ipcRenderer.invoke("arthiq:categories:list") as Promise<
        Array<{ id: string; name: string; icon: string | null; color: string | null; created_at: string; updated_at: string }>
      >,
    create: (params: { name: string; icon?: string | null; color?: string | null }) =>
      ipcRenderer.invoke("arthiq:categories:create", params) as Promise<{
        id: string;
        name: string;
        icon: string | null;
        color: string | null;
        created_at: string;
        updated_at: string;
      }>,
    update: (params: { id: string; name?: string; icon?: string | null; color?: string | null }) =>
      ipcRenderer.invoke("arthiq:categories:update", params) as Promise<{
        id: string;
        name: string;
        icon: string | null;
        color: string | null;
        created_at: string;
        updated_at: string;
      }>,
    delete: (params: {
      id: string;
      reassignToId?: string;
      setUncategorized?: boolean;
    }) =>
      ipcRenderer.invoke("arthiq:categories:delete", params) as Promise<
        Array<{ id: string; name: string; icon: string | null; color: string | null; created_at: string; updated_at: string }>
      >,
    transactionCount: (id: string) =>
      ipcRenderer.invoke("arthiq:categories:transactionCount", { id }) as Promise<number>,
  },
  transactions: {
    list: (params?: { limit?: number; offset?: number }) =>
      ipcRenderer.invoke("arthiq:transactions:list", params ?? {}),
    count: () =>
      ipcRenderer.invoke("arthiq:transactions:count") as Promise<{ count: number }>,
    updateCategory: (transactionId: number, categoryId: string) =>
      ipcRenderer.invoke("arthiq:transaction:category:update", { transactionId, categoryId }) as Promise<{
        id: number;
        email_id: number;
        amount: number;
        date: string;
        category_code: string | null;
        category_ai: string | null;
        category_user: string | null;
      }>,
    clearCategory: (transactionId: number) =>
      ipcRenderer.invoke("arthiq:transaction:category:clear", { transactionId }) as Promise<{
        id: number;
        email_id: number;
        amount: number;
        date: string;
        category_code: string | null;
        category_ai: string | null;
        category_user: string | null;
      }>,
    deleteTransaction: (transactionId: number) =>
      ipcRenderer.invoke("arthiq:transaction:delete", { transactionId }) as Promise<{ deleted: boolean }>,
    bulkDeleteTransactions: (transactionIds: number[]) =>
      ipcRenderer.invoke("arthiq:transactions:bulkDelete", { transactionIds }) as Promise<{ deleted: number }>,
    bulkSetCategory: (transactionIds: number[], categoryId: string) =>
      ipcRenderer.invoke("arthiq:transactions:bulkSetCategory", { transactionIds, categoryId }) as Promise<{ updated: number }>,
  },
  events: {
    subscribe: (eventType: AppEventType, callback: () => void) => {
      ipcRenderer.invoke("arthiq:events:subscribe", { eventType });
      const listener = (_: unknown, payload: { eventType: string }) => {
        if (payload.eventType === eventType) callback();
      };
      ipcRenderer.on(eventsChannel, listener);
      return () => {
        ipcRenderer.off(eventsChannel, listener);
        ipcRenderer.invoke("arthiq:events:unsubscribe", { eventType });
      };
    },
    unsubscribe: (eventType: AppEventType) => {
      ipcRenderer.invoke("arthiq:events:unsubscribe", { eventType });
    },
  },
  reports: {
    categoryBreakdown: (params?: { from?: string; to?: string }) =>
      ipcRenderer.invoke("arthiq:reports:categoryBreakdown", params ?? {}),
    monthlyTrend: (params?: { from?: string; to?: string }) =>
      ipcRenderer.invoke("arthiq:reports:monthlyTrend", params ?? {}),
    yearOverYear: () =>
      ipcRenderer.invoke("arthiq:reports:yearOverYear"),
    topMerchants: (params?: { limit?: number }) =>
      ipcRenderer.invoke("arthiq:reports:topMerchants", params ?? {}),
  },
  dashboard: {
    data: (month: string) =>
      ipcRenderer.invoke("arthiq:dashboard:data", { month }) as Promise<{
        summary: { totalAmount: number; transactionCount: number };
        trend: Array<{ date: string; value: number }>;
        categories: Array<{ name: string; value: number }>;
      }>,
    summary: (month: string) =>
      ipcRenderer.invoke("arthiq:dashboard:summary", { month }) as Promise<{ totalAmount: number; transactionCount: number }>,
    trend: (month: string) =>
      ipcRenderer.invoke("arthiq:dashboard:trend", { month }) as Promise<Array<{ date: string; value: number }>>,
    categories: (month: string) =>
      ipcRenderer.invoke("arthiq:dashboard:categories", { month }) as Promise<Array<{ name: string; value: number }>>,
  },
  theme: {
    get: () =>
      ipcRenderer.invoke("arthiq:theme:get") as Promise<ThemeState>,
    set: (mode: ThemePreference) =>
      ipcRenderer.invoke("arthiq:theme:set", { mode }) as Promise<ThemeState>,
    subscribe: (callback: (state: ThemeState) => void) => {
      const listener = (_: unknown, state: ThemeState) => callback(state);
      ipcRenderer.invoke("arthiq:theme:subscribe");
      ipcRenderer.on(themeUpdatedChannel, listener);
      return () => {
        ipcRenderer.off(themeUpdatedChannel, listener);
        ipcRenderer.invoke("arthiq:theme:unsubscribe");
      };
    },
  },
});
