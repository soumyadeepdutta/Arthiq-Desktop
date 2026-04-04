export type ThemePreference = "system" | "light" | "dark";
export type EffectiveTheme = "light" | "dark";

export interface ThemeState {
  preference: ThemePreference;
  effectiveTheme: EffectiveTheme;
}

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

export interface AccountItem {
  accountId: string;
  provider: string;
  email: string;
  status: string;
  lastSyncAt?: string | null;
}

export interface SettingsState {
  theme: ThemePreference;
  lastSyncAt: string | null;
}

declare global {
  interface Window {
    arthiq: {
      ping: () => Promise<string>;
      getVersion: () => Promise<string>;
      getAppInfo: () => Promise<{ version: string; license: string }>;
      getSettings: () => Promise<SettingsState>;
      getDataPath: () => Promise<{ dataPath: string }>;
      openDataFolder: () => Promise<string>;
      openLicense: () => Promise<string | { error: string }>;
      exportTransactions: (params: { fromDate?: string; toDate?: string }) => Promise<{
        csv: string;
        truncated?: boolean;
        maxRows?: number;
      }>;
      resetAll?: () => Promise<{ success: true }>;
      email: {
        connect: (provider: "outlook" | "gmail") => Promise<AccountItem>;
        disconnect: (accountId: string) => Promise<void>;
        list: () => Promise<AccountItem[]>;
        getRaw: (emailId: number) => Promise<{
          subject: string;
          from: string;
          to: string;
          date: string;
          body_text: string;
          body_html?: string;
        } | null>;
        startInteractiveSync: (params: {
          accountId: string;
          fromDate: string;
          toDate: string;
          pageSize?: number;
        }) => Promise<{ sessionId: string }>;
        markTransaction: (sessionId: string, emailId: string, category?: string) => Promise<void>;
        markIgnored: (sessionId: string, emailId: string) => Promise<void>;
        commitSync: (sessionId: string) => Promise<{ inserted: number; transactionsCreated: number }>;
        cancelSync: (sessionId: string) => Promise<void>;
        onSyncEvent: (callback: (payload: SyncEventPayload) => void) => () => void;
      };
      categories?: {
        list: () => Promise<Array<{ id: string; name: string; icon: string | null; color: string | null; created_at: string; updated_at: string }>>;
        create: (params: { name: string; icon?: string | null; color?: string | null }) => Promise<{ id: string; name: string; icon: string | null; color: string | null; created_at: string; updated_at: string }>;
        update: (params: { id: string; name?: string; icon?: string | null; color?: string | null }) => Promise<{ id: string; name: string; icon: string | null; color: string | null; created_at: string; updated_at: string }>;
        delete: (params: { id: string; reassignToId?: string; setUncategorized?: boolean }) => Promise<Array<{ id: string; name: string; icon: string | null; color: string | null; created_at: string; updated_at: string }>>;
        transactionCount: (id: string) => Promise<number>;
      };
      transactions?: {
        list: (params?: { limit?: number; offset?: number }) => Promise<unknown[]>;
        updateCategory: (transactionId: number, categoryId: string) => Promise<unknown>;
        clearCategory: (transactionId: number) => Promise<unknown>;
        bulkSetCategory: (transactionIds: number[], categoryId: string) => Promise<{ updated: number }>;
      };
      events?: {
        subscribe: (eventType: "TRANSACTIONS_CHANGED" | "CATEGORIES_CHANGED" | "ACCOUNTS_CHANGED", callback: () => void) => (() => void) | undefined;
        unsubscribe: (eventType: "TRANSACTIONS_CHANGED" | "CATEGORIES_CHANGED" | "ACCOUNTS_CHANGED") => void;
      };
      reports?: {
        categoryBreakdown: (params?: { from?: string; to?: string }) => Promise<unknown>;
        monthlyTrend: (params?: { from?: string; to?: string }) => Promise<unknown>;
        yearOverYear: () => Promise<unknown>;
        topMerchants: (params?: { limit?: number }) => Promise<unknown>;
      };
      dashboard?: {
        summary: (month: string) => Promise<{ totalAmount: number; transactionCount: number }>;
        trend: (month: string) => Promise<Array<{ date: string; value: number }>>;
        categories: (month: string) => Promise<Array<{ name: string; value: number }>>;
      };
      theme: {
        get: () => Promise<ThemeState>;
        set: (mode: ThemePreference) => Promise<ThemeState>;
        subscribe: (callback: (state: ThemeState) => void) => () => void;
      };
    };
  }
}

export {};
