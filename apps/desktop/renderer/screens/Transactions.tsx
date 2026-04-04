import React, { useEffect, useState, useCallback } from "react";
import { EmailViewer } from "../components/EmailViewer.js";
import { CategorySelect } from "../components/CategorySelect.js";

interface TransactionRow {
  id: number;
  email_id: number;
  date: string;
  amount: number;
  category_id: string | null;
  category_code: string | null;
  category_user: string | null;
  merchant_name: string | null;
  account_id: string | null;
}

interface CategoryOption {
  id: string;
  name: string;
  icon: string | null;
}

declare global {
  interface Window {
    arthiq?: {
      categories?: {
        list: () => Promise<CategoryOption[]>;
      };
      transactions?: {
        list: (params?: { limit?: number; offset?: number }) => Promise<TransactionRow[]>;
        count: () => Promise<{ count: number }>;
        updateCategory: (transactionId: number, categoryId: string) => Promise<TransactionRow>;
        clearCategory: (transactionId: number) => Promise<TransactionRow>;
        deleteTransaction: (transactionId: number) => Promise<{ deleted: boolean }>;
        bulkDeleteTransactions: (transactionIds: number[]) => Promise<{ deleted: number }>;
        bulkSetCategory: (transactionIds: number[], categoryId: string) => Promise<{ updated: number }>;
      };
      email?: {
        getRaw: (emailId: number) => Promise<{
          subject: string;
          from: string;
          to: string;
          date: string;
          body_text: string;
          body_html?: string;
        } | null>;
      };
    };
  }
}

const DEFAULT_LIMIT = 50;
const SUCCESS_MESSAGE_AUTO_CLEAR_MS = 4000;

function formatDate(iso: string | null | undefined): string {
  if (iso == null || iso === "") return "—";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function formatAmount(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "−" : "";
  return `${sign}₹${abs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function Transactions() {
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [viewingEmailId, setViewingEmailId] = useState<number | null>(null);
  const [updatingCategories, setUpdatingCategories] = useState<Set<number>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkCategoryId, setBulkCategoryId] = useState<string>("");
  const [bulkActionInProgress, setBulkActionInProgress] = useState(false);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);
  const [totalCount, setTotalCount] = useState(0);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (typeof window.arthiq?.transactions?.list !== "function") {
        setError("Transactions not available");
        setRows([]);
        return;
      }
      const offset = (currentPage - 1) * rowsPerPage;
      const [list, countResult] = await Promise.all([
        window.arthiq.transactions.list({ limit: rowsPerPage, offset }),
        window.arthiq.transactions.count ? window.arthiq.transactions.count() : Promise.resolve({ count: 0 }),
      ]);
      setRows(Array.isArray(list) ? list : []);
      setTotalCount(countResult.count);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [currentPage, rowsPerPage]);

  const fetchCategories = useCallback(() => {
    if (typeof window.arthiq?.categories?.list !== "function") return;
    window.arthiq.categories.list().then((list) => setCategories(list ?? []));
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    const unsubscribe = window.arthiq?.events?.subscribe?.("TRANSACTIONS_CHANGED", fetchTransactions);
    return () => unsubscribe?.();
  }, [fetchTransactions]);

  useEffect(() => {
    if (successMessage == null) return;
    const t = setTimeout(() => setSuccessMessage(null), SUCCESS_MESSAGE_AUTO_CLEAR_MS);
    return () => clearTimeout(t);
  }, [successMessage]);

  const handleDeleteSingle = useCallback(async (row: TransactionRow) => {
    if (!window.confirm("Delete this transaction? This cannot be undone.")) return;
    if (typeof window.arthiq?.transactions?.deleteTransaction !== "function") {
      setError("Delete not available");
      return;
    }
    setError(null);
    try {
      await window.arthiq.transactions.deleteTransaction(row.id);
      const newTotalCount = totalCount - 1;
      setTotalCount(newTotalCount);
      const totalPages = Math.ceil(newTotalCount / rowsPerPage);
      if (currentPage > totalPages && totalPages > 0) {
        setCurrentPage(totalPages);
      } else {
        await fetchTransactions();
      }
      setSuccessMessage("1 transaction deleted.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [totalCount, rowsPerPage, currentPage, fetchTransactions]);

  const handleBulkDelete = useCallback(async () => {
    const count = selectedIds.size;
    if (count === 0) return;
    if (!window.confirm(`Delete ${count} transaction${count === 1 ? "" : "s"}? This cannot be undone.`)) return;
    if (typeof window.arthiq?.transactions?.bulkDeleteTransactions !== "function") {
      setError("Bulk delete not available");
      return;
    }
    setError(null);
    setBulkActionInProgress(true);
    try {
      const { deleted } = await window.arthiq.transactions.bulkDeleteTransactions(Array.from(selectedIds));
      const newTotalCount = totalCount - deleted;
      setTotalCount(newTotalCount);
      const totalPages = Math.ceil(newTotalCount / rowsPerPage);
      if (currentPage > totalPages && totalPages > 0) {
        setCurrentPage(totalPages);
      } else {
        await fetchTransactions();
      }
      setSelectedIds(new Set());
      setSuccessMessage(`${deleted} transaction${deleted === 1 ? "" : "s"} deleted.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBulkActionInProgress(false);
    }
  }, [selectedIds, totalCount, rowsPerPage, currentPage, fetchTransactions]);

  const handleBulkSetCategory = useCallback(async () => {
    const categoryId = bulkCategoryId.trim();
    if (categoryId === "" || selectedIds.size === 0) return;
    if (typeof window.arthiq?.transactions?.bulkSetCategory !== "function") {
      setError("Bulk set category not available");
      return;
    }
    const category = categories.find((c) => c.id === categoryId);
    setError(null);
    setBulkActionInProgress(true);
    try {
      const { updated } = await window.arthiq.transactions.bulkSetCategory(Array.from(selectedIds), categoryId);
      setRows((prev) =>
        prev.map((r) =>
          selectedIds.has(r.id) && category
            ? { ...r, category_id: category.id, category_code: category.name, category_user: category.name }
            : r
        )
      );
      setSelectedIds(new Set());
      setBulkCategoryId("");
      setSuccessMessage(`Category applied to ${updated} transaction${updated === 1 ? "" : "s"}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBulkActionInProgress(false);
    }
  }, [selectedIds, bulkCategoryId, categories]);

  const toggleRowSelection = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const visibleRowIds = rows.map((r) => r.id);
  const allVisibleSelected = visibleRowIds.length > 0 && visibleRowIds.every((id) => selectedIds.has(id));
  const someVisibleSelected = visibleRowIds.some((id) => selectedIds.has(id));

  const handleSelectAllVisible = useCallback(() => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        visibleRowIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedIds((prev) => new Set([...prev, ...visibleRowIds]));
    }
  }, [allVisibleSelected, visibleRowIds]);

  const handleCategoryChange = useCallback(async (transactionId: number, categoryId: string | null) => {
    if (typeof window.arthiq?.transactions?.updateCategory !== "function") {
      setError("Category update not available");
      return;
    }
    setUpdatingCategories((prev) => new Set(prev).add(transactionId));
    try {
      if (categoryId === null) {
        if (typeof window.arthiq?.transactions?.clearCategory !== "function") {
          setError("Category clear not available");
          return;
        }
        const updated = await window.arthiq.transactions.clearCategory(transactionId);
        setRows((prev) =>
          prev.map((r) => (r.id === transactionId ? { ...r, ...updated, category_id: null } : r))
        );
      } else {
        const updated = await window.arthiq.transactions.updateCategory(transactionId, categoryId);
        setRows((prev) =>
          prev.map((r) => (r.id === transactionId ? { ...r, ...updated, category_id: categoryId } : r))
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      fetchTransactions();
    } finally {
      setUpdatingCategories((prev) => {
        const next = new Set(prev);
        next.delete(transactionId);
        return next;
      });
    }
  }, [fetchTransactions]);

  return (
    <div className="flex flex-col h-full gap-4">
      <div className="flex-shrink-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-heading-2 font-semibold text-gray-800 dark:text-arthiq-text">
            Transactions
          </h2>
          <button
            type="button"
            onClick={fetchTransactions}
            disabled={loading}
            className="rounded-lg border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-4 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover disabled:opacity-50 transition-motion"
          >
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>

        {error != null && error !== "" && (
          <div className="rounded-lg border border-red-200 dark:border-arthiq-error bg-red-50 dark:bg-arthiq-error-muted px-4 py-3 text-body text-red-800 dark:text-arthiq-error">
            {error}
          </div>
        )}

        {successMessage != null && successMessage !== "" && (
          <div className="rounded-lg border border-green-200 dark:border-green-700 bg-green-50 dark:bg-green-900/20 px-4 py-3 text-body text-green-800 dark:text-green-300 flex items-center justify-between gap-2">
            <span>{successMessage}</span>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="rounded p-1 text-green-700 dark:text-green-300 hover:bg-green-200 dark:hover:bg-green-800/40 transition-colors"
              aria-label="Dismiss"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        )}

        {selectedIds.size >= 1 && (
          <div className="rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-100 dark:bg-arthiq-surface-d px-4 py-3 flex flex-wrap items-center gap-3">
            <span className="text-meta font-medium text-gray-700 dark:text-arthiq-text">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={bulkActionInProgress}
              className="rounded bg-red-100 dark:bg-arthiq-error-muted text-red-700 dark:text-arthiq-error px-3 py-1.5 text-meta font-medium hover:bg-red-200 dark:hover:bg-arthiq-error/20 disabled:opacity-50"
            >
              Delete selected
            </button>
            <div className="flex items-center gap-2">
              <select
                value={bulkCategoryId}
                onChange={(e) => setBulkCategoryId(e.target.value)}
                className="rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-2 py-1.5 text-meta text-gray-800 dark:text-arthiq-text"
              >
                <option value="">— Category —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBulkSetCategory}
                disabled={bulkActionInProgress || bulkCategoryId === ""}
                className="rounded bg-blue-100 dark:bg-arthiq-accent/20 text-blue-700 dark:text-arthiq-accent px-3 py-1.5 text-meta font-medium hover:bg-blue-200 dark:hover:bg-arthiq-accent/30 disabled:opacity-50"
              >
                Set category
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              disabled={bulkActionInProgress}
              className="rounded bg-gray-200 dark:bg-arthiq-border text-gray-700 dark:text-arthiq-text px-3 py-1.5 text-meta font-medium hover:bg-gray-300 dark:hover:bg-arthiq-hover disabled:opacity-50"
            >
              Cancel selection
            </button>
          </div>
        )}
      </div>

      {loading && rows.length === 0 ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface-d overflow-hidden flex-1 min-h-0 flex flex-col">
            <div className="h-full overflow-y-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-gray-50 dark:bg-arthiq-surface-d z-10 border-b border-gray-200 dark:border-arthiq-border">
                  <tr>
                    <th className="px-4 py-3 w-10" />
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Date</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Merchant</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Amount</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Category</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Account</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <tr key={i} className="border-b border-gray-100 dark:border-arthiq-border/50">
                      <td className="px-4 py-3"><span className="h-4 w-4 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse block" /></td>
                      <td className="px-4 py-3"><span className="h-4 w-20 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse block" /></td>
                      <td className="px-4 py-3"><span className="h-4 w-28 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse block" /></td>
                      <td className="px-4 py-3"><span className="h-4 w-16 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse block" /></td>
                      <td className="px-4 py-3"><span className="h-4 w-16 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse block" /></td>
                      <td className="px-4 py-3"><span className="h-4 w-24 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse block" /></td>
                      <td className="px-4 py-3"><span className="h-4 w-8 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse block" /></td>
                      <td className="px-4 py-3"><span className="h-4 w-8 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse block" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : rows.length === 0 ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div className="rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface-d p-8 text-center">
            <p className="text-body text-gray-600 dark:text-arthiq-text-muted">No transactions yet.</p>
            <p className="text-meta text-gray-500 dark:text-arthiq-text-muted mt-1">
              Sync an account from Accounts to pull in emails and derive transactions.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface-d overflow-hidden flex-1 min-h-0 flex flex-col">
              <div className="h-full overflow-y-auto">
                <table className="w-full text-left">
                <thead className="sticky top-0 bg-gray-50 dark:bg-arthiq-surface-d z-10 border-b border-gray-200 dark:border-arthiq-border">
                  <tr>
                    <th className="px-4 py-3 w-10">
                      <label className="inline-flex items-center gap-1.5 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          ref={(el) => {
                            if (el) el.indeterminate = someVisibleSelected && !allVisibleSelected;
                          }}
                          onChange={handleSelectAllVisible}
                          className="rounded border-gray-300 dark:border-arthiq-border"
                        />
                        Select all (visible)
                      </label>
                    </th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Date</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Merchant</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Amount</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Category</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Account</th>
                    <th className="px-4 py-3 text-meta font-semibold text-gray-600 dark:text-arthiq-text-muted">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const isUpdating = updatingCategories.has(row.id);
                    const hasUserEdit = row.category_user != null;
                    const isSelected = selectedIds.has(row.id);
                    return (
                      <tr
                        key={row.id}
                        className="border-b border-gray-100 dark:border-arthiq-border/50 last:border-b-0 hover:bg-gray-100 dark:hover:bg-arthiq-hover transition-motion"
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleRowSelection(row.id)}
                            className="rounded border-gray-300 dark:border-arthiq-border"
                          />
                        </td>
                        <td className="px-4 py-3 text-body text-gray-700 dark:text-arthiq-text whitespace-nowrap">
                          {formatDate(row.date)}
                        </td>
                        <td className="px-4 py-3 text-body text-gray-700 dark:text-arthiq-text truncate max-w-[180px]">
                          {row.merchant_name ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-body text-gray-700 dark:text-arthiq-text tabular-nums whitespace-nowrap">
                          {formatAmount(row.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 min-w-[120px]">
                              <CategorySelect
                                categories={categories}
                                value={row.category_id}
                                onChange={(categoryId) => handleCategoryChange(row.id, categoryId)}
                                disabled={isUpdating}
                              />
                            </div>
                            {hasUserEdit && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300">
                                Manual
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-meta text-gray-600 dark:text-arthiq-text-muted truncate max-w-[160px]">
                          {row.account_id ?? "—"}
                        </td>
                        <td className="px-4 py-3 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingEmailId(row.email_id)}
                            className="rounded-lg p-1.5 text-gray-500 dark:text-arthiq-text-muted hover:bg-gray-200 dark:hover:bg-arthiq-hover transition-motion"
                            title="View Email"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSingle(row)}
                            className="rounded-lg p-1.5 text-gray-500 dark:text-arthiq-text-muted hover:bg-red-100 dark:hover:bg-arthiq-error-muted hover:text-red-700 dark:hover:text-arthiq-error transition-motion"
                            title="Delete"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </div>
          </div>
          {totalCount > 0 && (
            <div className="flex-shrink-0 flex flex-wrap items-center justify-end gap-2 sm:gap-4 mt-4">
              <div className="flex items-center gap-2">
                <label className="text-meta text-gray-600 dark:text-arthiq-text-muted whitespace-nowrap">Rows per page:</label>
                <select
                  value={rowsPerPage}
                  onChange={(e) => {
                    const newRowsPerPage = Number(e.target.value);
                    setRowsPerPage(newRowsPerPage);
                    setCurrentPage(1);
                  }}
                  className="rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-2 py-1.5 text-meta text-gray-800 dark:text-arthiq-text"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={200}>200</option>
                </select>
              </div>
              <div className="flex items-center gap-2 text-meta text-gray-600 dark:text-arthiq-text-muted">
                <span className="whitespace-nowrap">
                  Showing {Math.min((currentPage - 1) * rowsPerPage + 1, totalCount)}-
                  {Math.min(currentPage * rowsPerPage, totalCount)} of {totalCount} transactions
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="rounded-lg border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-1.5 text-meta font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover disabled:opacity-50 disabled:cursor-not-allowed transition-motion"
                >
                  Previous
                </button>
                <span className="text-meta text-gray-600 dark:text-arthiq-text-muted whitespace-nowrap">
                  Page {currentPage} of {Math.ceil(totalCount / rowsPerPage) || 1}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((prev) => Math.min(Math.ceil(totalCount / rowsPerPage), prev + 1))}
                  disabled={currentPage >= Math.ceil(totalCount / rowsPerPage)}
                  className="rounded-lg border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-1.5 text-meta font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover disabled:opacity-50 disabled:cursor-not-allowed transition-motion"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {viewingEmailId != null && (
        <EmailViewer emailId={viewingEmailId} onClose={() => setViewingEmailId(null)} />
      )}
    </div>
  );
}
