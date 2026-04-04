import { useEffect, useState, useCallback, useRef } from "react";
import type { SyncEventPayload, AccountItem } from "../global.js";

type ProviderKind = "outlook" | "gmail";

interface CategoryOption {
  id: string;
  name: string;
  icon: string | null;
}

function formatLastSync(lastSyncAt: string | null | undefined): string {
  if (lastSyncAt == null || lastSyncAt === "" || lastSyncAt === undefined) return "Never";
  try {
    const d = new Date(lastSyncAt);
    if (isNaN(d.getTime())) return "Never";
    return d.toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
  } catch {
    return "Never";
  }
}

function defaultFromDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
}
function defaultToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function Accounts() {
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connectingProvider, setConnectingProvider] = useState<ProviderKind | null>(null);
  const [disconnectingAccountId, setDisconnectingAccountId] = useState<string | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);

  const [interactiveModalOpen, setInteractiveModalOpen] = useState(false);
  const [interactiveAccountId, setInteractiveAccountId] = useState<string | null>(null);
  const [interactiveFromDate, setInteractiveFromDate] = useState(defaultFromDate);
  const [interactiveToDate, setInteractiveToDate] = useState(defaultToDate);
  const [interactivePageSize, setInteractivePageSize] = useState(20);
  const [interactiveModalError, setInteractiveModalError] = useState<string | null>(null);

  const [interactiveSessionId, setInteractiveSessionId] = useState<string | null>(null);
  const interactiveSessionIdRef = useRef<string | null>(null);
  interactiveSessionIdRef.current = interactiveSessionId;
  const [interactiveEmails, setInteractiveEmails] = useState<SyncEventPayload[]>([]);
  const [interactiveStage, setInteractiveStage] = useState<"fetching" | "reviewing">("fetching");
  const [interactiveOverrides, setInteractiveOverrides] = useState<Record<string, { isTransactional?: boolean; category?: string }>>({});
  const [interactiveCommitSuccess, setInteractiveCommitSuccess] = useState<string | null>(null);
  const [interactiveCommitting, setInteractiveCommitting] = useState(false);
  const [interactiveDiscarding, setInteractiveDiscarding] = useState(false);
  const [categories, setCategories] = useState<CategoryOption[]>([]);

  const loadCategories = useCallback(() => {
    const arthiq = (window as unknown as { arthiq?: { categories?: { list: () => Promise<CategoryOption[]> } } }).arthiq;
    if (typeof arthiq?.categories?.list !== "function") return;
    arthiq.categories!.list().then((list: CategoryOption[]) => setCategories(list ?? []));
  }, []);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (typeof window.arthiq?.email?.list !== "function") {
        setError("Email connection not available");
        return;
      }
      const list = await window.arthiq.email.list();
      setAccounts(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  // Cancel interactive sync when leaving Accounts (e.g. navigate away) so the session is cleared
  useEffect(() => {
    return () => {
      const id = interactiveSessionIdRef.current;
      if (id != null && typeof window.arthiq?.email?.cancelSync === "function") {
        window.arthiq.email.cancelSync(id).catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (interactiveSessionId == null || typeof window.arthiq?.email?.onSyncEvent !== "function") {
      return;
    }
    const unsubscribe = window.arthiq.email.onSyncEvent((payload) => {
      if (payload.sessionId !== interactiveSessionId) return;
      if (payload.sessionStage === "reviewing") {
        setInteractiveStage("reviewing");
        if (payload.emailId === "" && payload.subject === "") {
          return;
        }
      }
      if (payload.emailId !== "") {
        setInteractiveEmails((prev) => [...prev, payload]);
      }
    });
    return () => {
      unsubscribe();
    };
  }, [interactiveSessionId]);

  const handleOpenInteractiveModal = (accountId: string) => {
    setInteractiveAccountId(accountId);
    setInteractiveFromDate(defaultFromDate());
    setInteractiveToDate(defaultToDate());
    setInteractivePageSize(20);
    setInteractiveModalError(null);
    setInteractiveModalOpen(true);
  };

  const handleCloseInteractiveModal = () => {
    setInteractiveModalOpen(false);
    setInteractiveAccountId(null);
    setInteractiveModalError(null);
  };

  const handleStartInteractiveSync = async () => {
    if (interactiveAccountId == null) return;
    if (typeof window.arthiq?.email?.startInteractiveSync !== "function") {
      setInteractiveModalError("Interactive sync not available");
      return;
    }
    setInteractiveModalError(null);
    try {
      const { sessionId } = await window.arthiq!.email!.startInteractiveSync({
        accountId: interactiveAccountId,
        fromDate: new Date(interactiveFromDate).toISOString(),
        toDate: new Date(interactiveToDate).toISOString(),
        pageSize: Math.min(50, Math.max(1, interactivePageSize)),
      });
      setInteractiveSessionId(sessionId);
      setInteractiveEmails([]);
      setInteractiveStage("fetching");
      setInteractiveOverrides({});
      setInteractiveCommitSuccess(null);
      handleCloseInteractiveModal();
    } catch (e) {
      setInteractiveModalError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleMarkTransaction = useCallback((emailId: string, category?: string) => {
    if (interactiveSessionId == null || typeof window.arthiq?.email?.markTransaction !== "function") return;
    window.arthiq.email.markTransaction(interactiveSessionId, emailId, category);
    setInteractiveOverrides((prev) => ({
      ...prev,
      [emailId]: { ...prev[emailId], isTransactional: true, category },
    }));
  }, [interactiveSessionId]);

  const handleMarkIgnored = useCallback((emailId: string) => {
    if (interactiveSessionId == null || typeof window.arthiq?.email?.markIgnored !== "function") return;
    window.arthiq.email.markIgnored(interactiveSessionId, emailId);
    setInteractiveOverrides((prev) => ({
      ...prev,
      [emailId]: { ...prev[emailId], isTransactional: false },
    }));
  }, [interactiveSessionId]);

  const handleCommitInteractive = async () => {
    if (interactiveSessionId == null) return;
    if (typeof window.arthiq?.email?.commitSync !== "function") return;
    setInteractiveCommitting(true);
    setInteractiveCommitSuccess(null);
    try {
      const result = await window.arthiq.email.commitSync(interactiveSessionId);
      setInteractiveSessionId(null);
      setInteractiveEmails([]);
      setInteractiveOverrides({});
      setInteractiveCommitSuccess(
        `Committed: ${result.inserted} new emails, ${result.transactionsCreated} transactions created.`
      );
      loadAccounts();
    } catch (e) {
      setInteractiveCommitSuccess(e instanceof Error ? e.message : String(e));
    } finally {
      setInteractiveCommitting(false);
    }
  };

  const handleConnect = async (provider: ProviderKind) => {
    setConnectingProvider(provider);
    setError(null);
    setCardError(null);
    try {
      if (typeof window.arthiq?.email?.connect !== "function") {
        setError("Email connection not available");
        return;
      }
      await window.arthiq.email.connect(provider);
      await loadAccounts();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setError(message);
      setCardError(message);
    } finally {
      setConnectingProvider(null);
    }
  };

  const handleDiscardInteractive = async () => {
    if (interactiveSessionId == null) return;
    if (typeof window.arthiq?.email?.cancelSync !== "function") return;
    setInteractiveDiscarding(true);
    try {
      await window.arthiq.email.cancelSync(interactiveSessionId);
      setInteractiveSessionId(null);
      setInteractiveEmails([]);
      setInteractiveOverrides({});
    } finally {
      setInteractiveDiscarding(false);
    }
  };

  const handleDisconnect = async (accountId: string) => {
    setDisconnectingAccountId(accountId);
    setError(null);
    setCardError(null);
    try {
      if (typeof window.arthiq?.email?.disconnect !== "function") {
        setError("Email connection not available");
        return;
      }
      await window.arthiq.email.disconnect(accountId);
      await loadAccounts();
    } catch (e) {
      setCardError(e instanceof Error ? e.message : String(e));
    } finally {
      setDisconnectingAccountId(null);
    }
  };

  const providers: { kind: ProviderKind; label: string }[] = [
    { kind: "outlook", label: "Outlook" },
    { kind: "gmail", label: "Gmail" },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-heading-2 font-semibold text-gray-800 dark:text-arthiq-text">Accounts</h2>

      {error != null && error !== "" && (
        <div className="rounded-lg border border-red-200 dark:border-arthiq-error bg-red-50 dark:bg-arthiq-error-muted px-4 py-3 text-body text-red-800 dark:text-arthiq-error">
          {error}
        </div>
      )}

      {cardError != null && cardError !== "" && (
        <div className="rounded-lg border border-red-200 dark:border-arthiq-error bg-red-50 dark:bg-arthiq-error-muted px-4 py-3 text-body text-red-800 dark:text-arthiq-error">
          {cardError}
        </div>
      )}

      {interactiveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/60" aria-modal="true" role="dialog">
          <div className="w-full max-w-md rounded-lg border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d p-6 shadow-lg dark:shadow-dark-elevated">
            <h3 className="text-heading-3 font-semibold text-gray-800 dark:text-arthiq-text mb-4">Sync & Review</h3>
            <p className="text-body text-gray-600 dark:text-arthiq-text-muted mb-4">
              Choose a date range and batch size. Emails will stream in for review before committing.
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">From date</label>
                <input
                  type="date"
                  value={interactiveFromDate}
                  onChange={(e) => setInteractiveFromDate(e.target.value)}
                  className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text"
                />
              </div>
              <div>
                <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">To date</label>
                <input
                  type="date"
                  value={interactiveToDate}
                  onChange={(e) => setInteractiveToDate(e.target.value)}
                  className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text"
                />
              </div>
              <div>
                <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">Page size (1–50)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={interactivePageSize}
                  onChange={(e) => setInteractivePageSize(Math.min(50, Math.max(1, Number(e.target.value) || 20)))}
                  className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text"
                />
              </div>
              {accounts.filter((a) => (a?.status ?? "") === "connected").length > 1 && (
                <div>
                  <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">Account</label>
                  <select
                    value={interactiveAccountId ?? ""}
                    onChange={(e) => setInteractiveAccountId(e.target.value || null)}
                    className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text"
                  >
                    {accounts
                      .filter((a) => (a?.status ?? "") === "connected")
                      .map((a) => (
                        <option key={a.accountId} value={a.accountId}>
                          {a.email || a.accountId}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
            {interactiveModalError != null && interactiveModalError !== "" && (
              <p className="mt-3 text-meta text-red-600 dark:text-arthiq-error">{interactiveModalError}</p>
            )}
            <div className="mt-6 flex gap-3 justify-end">
              <button
                type="button"
                onClick={handleCloseInteractiveModal}
                className="rounded bg-gray-200 dark:bg-arthiq-border px-4 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-300 dark:hover:bg-arthiq-hover"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStartInteractiveSync}
                className="rounded bg-blue-600 dark:bg-arthiq-accent px-4 py-2 text-body font-medium text-white dark:text-arthiq-text-inverse hover:bg-blue-700 dark:hover:bg-arthiq-accent-hover"
              >
                Start Interactive Sync
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <p className="text-body text-gray-500 dark:text-arthiq-text-muted">Loading accounts…</p>
      ) : (
        <ul className="space-y-4">
          {providers.map(({ kind, label }) => {
            const account = (accounts ?? []).find(
              (a) => (a?.provider ?? "") === kind && ((a?.status ?? "") === "connected" || (a?.status ?? "") === "revoked")
            );
            const isConnected = account != null && (account?.status ?? "") === "connected";
            const isConnecting = connectingProvider === kind;
            const isDisconnecting = disconnectingAccountId === account?.accountId;
            const busy = isConnecting || isDisconnecting;

            return (
              <li
                key={kind}
                className="flex flex-wrap items-center gap-4 rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface-d px-4 py-4 transition-motion hover:bg-gray-100 dark:hover:bg-arthiq-hover hover:shadow-e1 dark:shadow-dark-elevated"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-body text-gray-700 dark:text-arthiq-text">{label}</p>
                  {isConnected && account ? (
                    <>
                      {(account?.email ?? "") !== "" && (
                        <p className="text-meta font-medium text-gray-500 dark:text-arthiq-text-muted truncate">
                          {account?.email ?? ""}
                        </p>
                      )}
                      <span className="text-meta font-medium text-gray-600 dark:text-arthiq-text-muted">
                        {account?.status ?? "connected"}
                      </span>
                      <p className="text-meta text-gray-500 dark:text-arthiq-text-disabled">
                        Last sync: {formatLastSync(account?.lastSyncAt)}
                      </p>
                    </>
                  ) : (
                    <p className="text-meta text-gray-500 dark:text-arthiq-text-disabled">
                      {isConnecting ? "Connecting…" : "Not connected"}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!isConnected ? (
                    <button
                      type="button"
                      onClick={() => handleConnect(kind)}
                      disabled={busy}
                      className="rounded bg-blue-600 dark:bg-arthiq-accent dark:text-arthiq-text-inverse px-3 py-1.5 text-meta font-medium text-white transition-colors hover:bg-blue-700 dark:hover:bg-arthiq-accent-hover disabled:opacity-50"
                    >
                      {isConnecting ? "Connecting…" : `Connect ${label}`}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => account?.accountId != null && handleOpenInteractiveModal(account.accountId)}
                        disabled={busy}
                        className="rounded bg-blue-100 dark:bg-arthiq-accent/20 dark:text-arthiq-accent px-3 py-1.5 text-meta font-medium text-blue-700 transition-colors hover:bg-blue-200 dark:hover:bg-arthiq-accent/30 disabled:opacity-50"
                      >
                        Sync & Review
                      </button>
                      <button
                        type="button"
                        onClick={() => account?.accountId != null && handleDisconnect(account.accountId)}
                        disabled={busy}
                        className="rounded bg-red-100 dark:bg-arthiq-error-muted dark:text-arthiq-error px-3 py-1.5 text-meta font-medium text-red-700 transition-colors hover:bg-red-200 dark:hover:bg-arthiq-error/20 dark:border dark:border-arthiq-error/40 disabled:opacity-50"
                      >
                        {isDisconnecting ? "Disconnecting…" : "Disconnect"}
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {interactiveSessionId != null && (
        <div className="mt-8 rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface-d p-4">
          <h3 className="text-heading-3 font-semibold text-gray-800 dark:text-arthiq-text mb-3">
            {interactiveStage === "fetching" ? "Fetching emails…" : "Review & commit"}
          </h3>
          {interactiveCommitSuccess != null && interactiveCommitSuccess !== "" && (
            <div className="mb-3 rounded border border-green-200 dark:border-green-700 bg-green-50 dark:bg-green-900/20 px-3 py-2 text-body text-green-800 dark:text-green-300">
              {interactiveCommitSuccess}
            </div>
          )}
          {interactiveStage === "reviewing" && (
            <div className="mb-4 flex flex-wrap gap-4 text-meta text-gray-600 dark:text-arthiq-text-muted">
              <span>Emails fetched: {interactiveEmails.length}</span>
              <span>
                Marked as transaction:{" "}
                {interactiveEmails.filter(
                  (e) => interactiveOverrides[e.emailId]?.isTransactional === true
                ).length}
              </span>
              <span>
                User overrides: {Object.keys(interactiveOverrides).filter((id) => Object.keys(interactiveOverrides[id] ?? {}).length > 0).length}
              </span>
            </div>
          )}
          {interactiveStage === "fetching" && (
            <div className="mb-4 flex gap-2">
              <button
                type="button"
                onClick={handleDiscardInteractive}
                disabled={interactiveDiscarding}
                className="rounded bg-red-100 dark:bg-arthiq-error-muted dark:text-arthiq-error px-3 py-1.5 text-meta font-medium text-red-700 hover:bg-red-200 dark:hover:bg-arthiq-error/20 disabled:opacity-50"
              >
                {interactiveDiscarding ? "Cancelling…" : "Cancel"}
              </button>
            </div>
          )}
          {interactiveStage === "reviewing" && (
            <div className="mb-4 flex gap-2">
              <button
                type="button"
                onClick={handleCommitInteractive}
                disabled={interactiveCommitting}
                className="rounded bg-blue-600 dark:bg-arthiq-accent px-3 py-1.5 text-meta font-medium text-white dark:text-arthiq-text-inverse hover:bg-blue-700 dark:hover:bg-arthiq-accent-hover disabled:opacity-50"
              >
                {interactiveCommitting ? "Committing…" : "Commit Results"}
              </button>
              <button
                type="button"
                onClick={handleDiscardInteractive}
                disabled={interactiveDiscarding}
                className="rounded bg-gray-200 dark:bg-arthiq-border px-3 py-1.5 text-meta font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-300 dark:hover:bg-arthiq-hover disabled:opacity-50"
              >
                {interactiveDiscarding ? "Discarding…" : "Discard Session"}
              </button>
            </div>
          )}
          <div className="max-h-[400px] overflow-y-auto space-y-3">
            {interactiveEmails.map((item) => {
              const override = interactiveOverrides[item.emailId];
              const isTransactional = override?.isTransactional === true;
              const category = override?.category ?? "";
              const suggestion = item.detection?.isTransactionalSuggestion === true;
              const reason = item.detection?.reason ?? "";
              return (
                <div
                  key={item.emailId}
                  className="rounded border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-meta font-medium text-gray-700 dark:text-arthiq-text truncate">
                        {item.from}
                      </p>
                      <p className="text-body font-medium text-gray-800 dark:text-arthiq-text truncate">
                        {item.subject}
                      </p>
                      <p className="text-meta text-gray-600 dark:text-arthiq-text-muted line-clamp-2 mt-0.5">
                        {item.bodyPreview}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-meta font-medium ${
                        suggestion
                          ? "bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300"
                          : "bg-gray-200 dark:bg-arthiq-border text-gray-700 dark:text-arthiq-text-muted"
                      }`}
                    >
                      {suggestion ? "Suggested Transaction" : reason || "Non-transaction"}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-meta text-gray-700 dark:text-arthiq-text">
                      <input
                        type="checkbox"
                        checked={isTransactional}
                        onChange={(e) => {
                          if (e.target.checked) {
                            handleMarkTransaction(item.emailId);
                          } else {
                            handleMarkIgnored(item.emailId);
                          }
                        }}
                        className="rounded border-gray-300 dark:border-arthiq-border"
                      />
                      Mark as transaction
                    </label>
                    {isTransactional && (
                      <select
                        value={category}
                        onChange={(e) =>
                          handleMarkTransaction(item.emailId, e.target.value || undefined)
                        }
                        className="rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-2 py-1 text-meta text-gray-800 dark:text-arthiq-text"
                      >
                        <option value="">— Category —</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {interactiveEmails.length === 0 && interactiveStage === "fetching" && (
            <p className="text-body text-gray-500 dark:text-arthiq-text-muted py-4">
              Fetching emails…
            </p>
          )}
        </div>
      )}
    </div>
  );
}
