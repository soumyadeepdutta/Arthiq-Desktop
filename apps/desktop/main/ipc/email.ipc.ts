import { ipcMain } from "electron";
import type { AccountRow } from "@arthiq/db";
import { getEmailRawById } from "@arthiq/db";
import type { AuthService } from "@arthiq/core";
import type { EmailService } from "@arthiq/core";
import type { AuthProviderKind } from "@arthiq/core";
import type { OAuthCallbackResult, OAuthServerHandle } from "../oauth-server.js";

const IPC_NAMESPACE = "arthiq";
const OAUTH_CALLBACK_TIMEOUT_MS = 10 * 60 * 1000;

export type ConnectResult = {
  accountId: string;
  email: string;
  provider: "outlook" | "gmail";
  status: "connected";
};

export interface EmailIpcDeps {
  authService: AuthService;
  emailService: EmailService;
  getConnection: () => import("@arthiq/db").DuckDBConnection;
  listAccounts: (conn: import("@arthiq/db").DuckDBConnection) => Promise<AccountRow[]>;
  createAccount: (
    conn: import("@arthiq/db").DuckDBConnection,
    params: { accountId: string; provider: string; email: string; status: string }
  ) => Promise<AccountRow>;
  updateAccountStatus: (
    conn: import("@arthiq/db").DuckDBConnection,
    accountId: string,
    status: string
  ) => Promise<void>;
  deleteAccount: (
    conn: import("@arthiq/db").DuckDBConnection,
    accountId: string
  ) => Promise<void>;
  getSyncState: (
    conn: import("@arthiq/db").DuckDBConnection,
    accountId: string
  ) => Promise<{ last_sync_at: string | null; cursor: string | null } | null>;
  startOAuthServer: (
    onCallback: (result: OAuthCallbackResult) => void
  ) => Promise<OAuthServerHandle>;
}

export function registerEmailIpc(deps: EmailIpcDeps): void {
  const {
    authService,
    getConnection,
    listAccounts,
    createAccount,
    updateAccountStatus,
    deleteAccount,
    getSyncState,
    startOAuthServer,
  } = deps;

  let currentOAuthClose: (() => Promise<void>) | null = null;

  ipcMain.handle(
    `${IPC_NAMESPACE}:email:connect`,
    async (_event, payload: { provider?: string }): Promise<ConnectResult> => {
      if (payload == null || payload.provider == null || payload.provider === "") {
        throw new Error("Missing provider");
      }
      const provider = payload.provider as AuthProviderKind;
      if (provider !== "outlook" && provider !== "gmail") {
        throw new Error(`Unsupported provider: ${payload.provider}`);
      }

      if (currentOAuthClose) {
        await currentOAuthClose().catch(() => {});
        currentOAuthClose = null;
      }

      let closeFn: (() => Promise<void>) | null = null;
      let resolveCallback: (result: OAuthCallbackResult) => void;
      const codePromise = new Promise<OAuthCallbackResult>((resolve) => {
        resolveCallback = resolve;
      });

      const { close } = await startOAuthServer((result) => {
        resolveCallback(result);
      });
      closeFn = close;
      currentOAuthClose = close;

      const codeWithTimeout = Promise.race([
        codePromise,
        new Promise<OAuthCallbackResult>((resolve) => {
          setTimeout(
            () => resolve({ provider, code: null, error: "auth_timeout" }),
            OAUTH_CALLBACK_TIMEOUT_MS
          );
        }),
      ]);

      try {
        await authService.openBrowserAndGetConsentUrl(provider);

        const { code, error } = await codeWithTimeout;
        await close();

        if (error || !code) {
          throw new Error(error ?? "No authorization code received");
        }

        const tokens = await authService.handleCallback(provider, code);
        const email = (tokens.email ?? "").trim();
        if (!email) {
          throw new Error("Could not determine email from token response");
        }
        const accountId = `${provider}:${email}`;
        await authService.setTokens(accountId, tokens);

        const conn = getConnection();
        const accounts = await listAccounts(conn);
        const existing = accounts.find((a: AccountRow) => a.account_id === accountId);

        if (existing) {
          await updateAccountStatus(conn, accountId, "connected");
          const after = await listAccounts(conn);
          const row = after.find((a: AccountRow) => a.account_id === accountId);
          if (row == null) {
            throw new Error("Account row not found after update");
          }
          const result: ConnectResult = {
            accountId: row.account_id,
            email: row.email ?? "",
            provider: row.provider as "outlook" | "gmail",
            status: "connected",
          };
          return result;
        }

        const row = await createAccount(conn, {
          accountId,
          provider,
          email,
          status: "connected",
        });
        const result: ConnectResult = {
          accountId: row.account_id,
          email: row.email ?? "",
          provider: row.provider as "outlook" | "gmail",
          status: "connected",
        };
        return result;
      } finally {
        if (closeFn) {
          await closeFn().catch(() => {});
        }
        currentOAuthClose = null;
      }
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:email:list`,
    async (): Promise<
      Array<{
        accountId: string;
        provider: string;
        email: string;
        status: string;
        lastSyncAt: string | null;
      }>
    > => {
      const conn = getConnection();
      const accounts = await listAccounts(conn);
      const list = await Promise.all(
        (accounts ?? []).map(async (row: AccountRow) => {
          const syncState = await getSyncState(conn, row.account_id);
          return {
            accountId: row.account_id,
            provider: row.provider ?? "",
            email: row.email ?? "",
            status: row.status ?? "",
            lastSyncAt: syncState?.last_sync_at ?? null,
          };
        })
      );
      return list;
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:email:disconnect`,
    async (_event, payload: { accountId?: string }): Promise<void> => {
      if (payload?.accountId == null || payload.accountId === "") {
        throw new Error("Missing accountId");
      }
      const accountId = payload.accountId;
      const conn = getConnection();
      const accounts = await listAccounts(conn);
      const account = accounts.find((a: AccountRow) => a.account_id === accountId);
      const provider = account?.provider as AuthProviderKind | undefined;
      if (provider === "outlook" || provider === "gmail") {
        await authService.revoke(accountId, provider);
      }
      await deleteAccount(conn, accountId);
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:email:raw:get`,
    async (
      _event,
      payload: { emailId?: string | number }
    ): Promise<{
      subject: string;
      from: string;
      to: string;
      date: string;
      body_text: string;
      body_html?: string;
    } | null> => {
      if (payload?.emailId == null) {
        throw new Error("Missing emailId");
      }
      const conn = getConnection();
      const emailId = typeof payload.emailId === "string" ? Number(payload.emailId) : payload.emailId;
      if (isNaN(emailId)) {
        throw new Error("Invalid emailId");
      }
      const email = await getEmailRawById(conn, emailId);
      if (!email) {
        return null;
      }
      try {
        const raw = JSON.parse(email.raw_payload) as {
          id: string;
          subject: string;
          bodyPreview: string;
          from: string;
          receivedAt: string;
        };
        return {
          subject: raw.subject ?? "",
          from: raw.from ?? "",
          to: "", // Not stored in raw_payload
          date: raw.receivedAt ?? email.received_at,
          body_text: raw.bodyPreview ?? "",
          body_html: undefined, // Not stored currently
        };
      } catch (err) {
        console.error("[email:raw:get] Failed to parse raw_payload:", err);
        throw new Error("Failed to parse email data");
      }
    }
  );
}
