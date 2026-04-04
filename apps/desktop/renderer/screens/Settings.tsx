import { useEffect, useState, useCallback } from "react";
import { AlertTriangle } from "lucide-react";
import type { ThemePreference } from "../global.js";
import {
  CATEGORY_ICON_KEYS,
  CATEGORY_ICON_LABELS,
  getCategoryIconEmoji,
} from "../constants/category-icons.js";

const RESET_CONFIRM_PHRASE = "CLEAR ALL DATA";

export type SettingsScreen = "dashboard" | "reports" | "transactions" | "accounts" | "settings";

export interface SettingsProps {
  onNavigate?: (screen: SettingsScreen) => void;
  onShowToast?: (message: string) => void;
}

export interface CategoryRow {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  created_at: string;
  updated_at: string;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 pb-6 border-b border-gray-200 dark:border-arthiq-border last:border-0 last:pb-0">
      <h2 className="text-heading-2 font-semibold text-gray-700 dark:text-arthiq-text">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "System (default)" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

function formatLastSync(iso: string | null | undefined): string {
  if (iso == null || iso === "") return "Never";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "Never";
    return d.toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
  } catch {
    return "Never";
  }
}

function defaultExportFromDate(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 10);
}
function defaultExportToDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function Settings({ onNavigate, onShowToast }: SettingsProps = {}) {
  const [themePreference, setThemePreference] = useState<ThemePreference>("system");
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [dataPath, setDataPath] = useState<string>("");
  const [appInfo, setAppInfo] = useState<{ version: string; license: string } | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFromDate, setExportFromDate] = useState(defaultExportFromDate);
  const [exportToDate, setExportToDate] = useState(defaultExportToDate);
  const [exporting, setExporting] = useState(false);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryModalMode, setCategoryModalMode] = useState<"create" | "edit">("create");
  const [categoryModalId, setCategoryModalId] = useState<string | null>(null);
  const [categoryModalName, setCategoryModalName] = useState("");
  const [categoryModalIcon, setCategoryModalIcon] = useState<string | null>(null);
  const [categoryModalError, setCategoryModalError] = useState<string | null>(null);
  const [categorySaving, setCategorySaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CategoryRow | null>(null);
  const [deleteTransactionCount, setDeleteTransactionCount] = useState(0);
  const [deleteReassignToId, setDeleteReassignToId] = useState("");
  const [deleteInProgress, setDeleteInProgress] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmPhrase, setResetConfirmPhrase] = useState("");
  const [resetInProgress, setResetInProgress] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.arthiq?.theme) return;
    window.arthiq.theme.get().then((state) => setThemePreference(state.preference));
    const unsubscribe = window.arthiq.theme.subscribe((state) =>
      setThemePreference(state.preference)
    );
    return unsubscribe;
  }, []);

  const loadSettings = useCallback(() => {
    if (typeof window.arthiq?.getSettings !== "function") return;
    window.arthiq.getSettings().then((s) => setLastSyncAt(s.lastSyncAt));
  }, []);

  const loadDataPath = useCallback(() => {
    if (typeof window.arthiq?.getDataPath !== "function") return;
    window.arthiq.getDataPath().then((r) => setDataPath(r.dataPath ?? ""));
  }, []);

  const loadAppInfo = useCallback(() => {
    if (typeof window.arthiq?.getAppInfo !== "function") return;
    window.arthiq.getAppInfo().then(setAppInfo);
  }, []);

  const loadCategories = useCallback(() => {
    if (typeof window.arthiq?.categories?.list !== "function") return;
    window.arthiq.categories.list().then((list: CategoryRow[]) => setCategories(list ?? []));
  }, []);

  useEffect(() => {
    loadSettings();
    loadDataPath();
    loadAppInfo();
    loadCategories();
  }, [loadSettings, loadDataPath, loadAppInfo, loadCategories]);

  useEffect(() => {
    const unsubscribe = window.arthiq?.events?.subscribe?.("CATEGORIES_CHANGED", loadCategories);
    return () => unsubscribe?.();
  }, [loadCategories]);

  const handleThemeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const mode = e.target.value as ThemePreference;
    if (mode !== "system" && mode !== "light" && mode !== "dark") return;
    setThemePreference(mode);
    window.arthiq?.theme?.set(mode);
  };

  const handleOpenDataFolder = () => {
    window.arthiq?.openDataFolder?.();
  };

  const handleOpenLicense = () => {
    window.arthiq?.openLicense?.();
  };

  const openAddCategory = () => {
    setCategoryModalMode("create");
    setCategoryModalId(null);
    setCategoryModalName("");
    setCategoryModalIcon(null);
    setCategoryModalError(null);
    setCategoryModalOpen(true);
  };

  const openEditCategory = (cat: CategoryRow) => {
    setCategoryModalMode("edit");
    setCategoryModalId(cat.id);
    setCategoryModalName(cat.name);
    setCategoryModalIcon(cat.icon);
    setCategoryModalError(null);
    setCategoryModalOpen(true);
  };

  const handleCategoryModalSubmit = async () => {
    const name = categoryModalName.trim();
    if (name === "") {
      setCategoryModalError("Category name is required");
      return;
    }
    setCategoryModalError(null);
    setCategorySaving(true);
    try {
      if (categoryModalMode === "create" && typeof window.arthiq?.categories?.create === "function") {
        await window.arthiq.categories.create({ name, icon: categoryModalIcon });
        setCategoryModalOpen(false);
        loadCategories();
      } else if (
        categoryModalMode === "edit" &&
        categoryModalId &&
        typeof window.arthiq?.categories?.update === "function"
      ) {
        await window.arthiq.categories.update({
          id: categoryModalId,
          name,
          icon: categoryModalIcon,
        });
        setCategoryModalOpen(false);
        loadCategories();
      }
    } catch (e) {
      setCategoryModalError(e instanceof Error ? e.message : String(e));
    } finally {
      setCategorySaving(false);
    }
  };

  const openDeleteCategory = async (cat: CategoryRow) => {
    setDeleteTarget(cat);
    setCategoryModalError(null);
    if (typeof window.arthiq?.categories?.transactionCount === "function") {
      const count = await window.arthiq.categories.transactionCount(cat.id);
      setDeleteTransactionCount(count);
    } else {
      setDeleteTransactionCount(0);
    }
    setDeleteReassignToId("");
  };

  const handleDeleteCategory = async (options: { setUncategorized?: boolean; reassignToId?: string }) => {
    if (!deleteTarget || typeof window.arthiq?.categories?.delete !== "function") return;
    setDeleteInProgress(true);
    try {
      await window.arthiq.categories.delete({
        id: deleteTarget.id,
        ...options,
      });
      setDeleteTarget(null);
      loadCategories();
    } catch (e) {
      setCategoryModalError(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleteInProgress(false);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteTarget(null);
    setDeleteReassignToId("");
  };

  const handleExportSubmit = async () => {
    if (typeof window.arthiq?.exportTransactions !== "function") return;
    setExporting(true);
    try {
      const { csv } = await window.arthiq.exportTransactions({
        fromDate: new Date(exportFromDate).toISOString().slice(0, 10),
        toDate: new Date(exportToDate).toISOString().slice(0, 10),
      });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `transactions-${exportToDate}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setExportModalOpen(false);
    } finally {
      setExporting(false);
    }
  };

  const openResetModal = () => {
    setResetError(null);
    setResetConfirmPhrase("");
    setResetModalOpen(true);
  };

  const handleResetSubmit = async () => {
    if (resetConfirmPhrase !== RESET_CONFIRM_PHRASE || typeof window.arthiq?.resetAll !== "function") return;
    setResetInProgress(true);
    setResetError(null);
    try {
      await window.arthiq.resetAll();
      setResetModalOpen(false);
      setResetConfirmPhrase("");
      onNavigate?.("dashboard");
      onShowToast?.("All local data has been cleared.");
    } catch (e) {
      setResetError(e instanceof Error ? e.message : String(e));
    } finally {
      setResetInProgress(false);
    }
  };

  return (
    <div className="space-y-8 max-w-xl">
      <h2 className="text-heading-2 font-semibold text-gray-800 dark:text-arthiq-text">Settings</h2>
      <Section title="Appearance">
        <div className="flex items-center justify-between py-2">
          <label htmlFor="theme-select" className="text-meta font-medium text-gray-600 dark:text-arthiq-text-muted">
            Theme
          </label>
          <select
            id="theme-select"
            value={themePreference}
            onChange={handleThemeChange}
            className="px-3 py-1.5 rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-elevated text-gray-800 dark:text-arthiq-text text-meta font-medium focus:outline-none focus:ring-2 focus:ring-arthiq-accent focus:border-transparent"
          >
            {THEME_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </Section>
      <Section title="Categories">
        <div className="space-y-2">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between gap-2 py-2 px-3 rounded border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-meta font-medium text-gray-500 dark:text-arthiq-text-muted shrink-0">
                  {cat.icon ? getCategoryIconEmoji(cat.icon) : "—"}
                </span>
                <span className="text-body font-medium text-gray-800 dark:text-arthiq-text truncate">
                  {cat.name}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditCategory(cat)}
                  className="rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-2 py-1 text-meta font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => openDeleteCategory(cat)}
                  className="rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-2 py-1 text-meta font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={openAddCategory}
            className="w-full rounded border border-dashed border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-meta font-medium text-gray-600 dark:text-arthiq-text-muted hover:bg-gray-50 dark:hover:bg-arthiq-hover"
          >
            Add Category
          </button>
        </div>
      </Section>
      <Section title="Sync">
        <div className="py-2">
          <div className="flex items-center justify-between">
            <span className="text-meta font-medium text-gray-600 dark:text-arthiq-text-muted">Frequency</span>
            <span className="text-meta font-medium text-gray-800 dark:text-arthiq-text">Manual only</span>
          </div>
          <p className="text-meta text-gray-500 dark:text-arthiq-text-disabled mt-1">
            Emails are synced only when you manually start a sync.
          </p>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-meta font-medium text-gray-600 dark:text-arthiq-text-muted">Last sync</span>
          <span className="text-meta font-medium text-gray-800 dark:text-arthiq-text">
            {formatLastSync(lastSyncAt)}
          </span>
        </div>
      </Section>
      <Section title="Data">
        <div className="py-2">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <span className="text-meta font-medium text-gray-600 dark:text-arthiq-text-muted shrink-0">Storage path</span>
            <div className="flex items-center gap-2 min-w-0 flex-1 justify-end">
              <span className="text-meta text-gray-800 dark:text-arthiq-text truncate max-w-[280px]" title={dataPath}>
                {dataPath || "—"}
              </span>
              <button
                type="button"
                onClick={handleOpenDataFolder}
                className="rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-1.5 text-meta font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover shrink-0"
              >
                Open Folder
              </button>
            </div>
          </div>
        </div>
        <div className="py-2">
          <div className="flex items-center justify-between">
            <span className="text-meta font-medium text-gray-600 dark:text-arthiq-text-muted">Export</span>
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-1.5 text-meta font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover"
            >
              Export Transactions
            </button>
          </div>
        </div>
        <div className="py-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="size-5 shrink-0 text-amber-500 dark:text-amber-400 mt-0.5" aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-meta font-medium text-gray-700 dark:text-arthiq-text">Clear all data</span>
              </div>
              <p className="text-meta text-gray-500 dark:text-arthiq-text-muted mt-1">
                Deletes all transactions, emails, accounts, and settings from this device.
              </p>
              <button
                type="button"
                onClick={openResetModal}
                className="mt-2 rounded border border-red-600 dark:border-red-500 bg-red-600 dark:bg-red-500 px-3 py-1.5 text-meta font-medium text-white hover:bg-red-700 dark:hover:bg-red-600"
              >
                Clear all data
              </button>
            </div>
          </div>
        </div>
      </Section>
      <Section title="About">
        <div className="mb-1">
          <h3 className="text-heading-2 font-semibold text-gray-800 dark:text-arthiq-text">Arthiq</h3>
          <p className="text-body text-gray-600 dark:text-arthiq-text-muted">
            Quiet financial intelligence for your desktop
          </p>
        </div>
        <p className="text-meta text-gray-500 dark:text-arthiq-text-muted">
          Data stored locally on this device
        </p>
        <div className="flex items-center justify-between py-2">
          <span className="text-meta font-medium text-gray-600 dark:text-arthiq-text-muted">Version</span>
          <span className="text-meta font-medium text-gray-800 dark:text-arthiq-text">
            {appInfo ? `${appInfo.version} (Beta)` : "—"}
          </span>
        </div>
        <div className="flex items-center justify-between py-2 gap-4">
          <span className="text-meta font-medium text-gray-600 dark:text-arthiq-text-muted shrink-0">License</span>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-meta font-medium text-gray-800 dark:text-arthiq-text">
              {appInfo?.license ?? "Proprietary"}
            </span>
            <button
              type="button"
              onClick={handleOpenLicense}
              className="text-meta text-gray-500 dark:text-arthiq-text-muted hover:text-gray-700 dark:hover:text-arthiq-text underline-offset-2 hover:underline shrink-0"
            >
              View License
            </button>
          </div>
        </div>
      </Section>

      {exportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/60"
          aria-modal="true"
          role="dialog"
        >
          <div className="w-full max-w-md rounded-lg border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d p-6 shadow-lg dark:shadow-dark-elevated">
            <h3 className="text-heading-3 font-semibold text-gray-800 dark:text-arthiq-text mb-4">
              Export Transactions
            </h3>
            <p className="text-body text-gray-600 dark:text-arthiq-text-muted mb-4">
              Export committed transactions as CSV. Choose a date range.
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">From date</label>
                <input
                  type="date"
                  value={exportFromDate}
                  onChange={(e) => setExportFromDate(e.target.value)}
                  className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text"
                />
              </div>
              <div>
                <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">To date</label>
                <input
                  type="date"
                  value={exportToDate}
                  onChange={(e) => setExportToDate(e.target.value)}
                  className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text"
                />
              </div>
              <p className="text-meta text-gray-500 dark:text-arthiq-text-disabled">Format: CSV</p>
            </div>
            <div className="mt-6 flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                disabled={exporting}
                className="rounded bg-gray-200 dark:bg-arthiq-border px-4 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-300 dark:hover:bg-arthiq-hover disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExportSubmit}
                disabled={exporting}
                className="rounded bg-blue-600 dark:bg-arthiq-accent px-4 py-2 text-body font-medium text-white dark:text-arthiq-text-inverse hover:bg-blue-700 dark:hover:bg-arthiq-accent-hover disabled:opacity-50"
              >
                {exporting ? "Exporting…" : "Export"}
              </button>
            </div>
          </div>
        </div>
      )}

      {categoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/60"
          aria-modal="true"
          role="dialog"
        >
          <div className="w-full max-w-md rounded-lg border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d p-6 shadow-lg dark:shadow-dark-elevated">
            <h3 className="text-heading-3 font-semibold text-gray-800 dark:text-arthiq-text mb-4">
              {categoryModalMode === "create" ? "Add Category" : "Edit Category"}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">
                  Name (required)
                </label>
                <input
                  type="text"
                  value={categoryModalName}
                  onChange={(e) => setCategoryModalName(e.target.value)}
                  placeholder="e.g. Food"
                  className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text"
                />
              </div>
              <div>
                <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-2">
                  Icon (optional)
                </label>
                <div className="grid grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryModalIcon(null)}
                    className={`rounded border px-2 py-1.5 text-meta font-medium ${
                      categoryModalIcon === null
                        ? "border-blue-500 dark:border-blue-400 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300"
                        : "border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover"
                    }`}
                  >
                    None
                  </button>
                  {CATEGORY_ICON_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCategoryModalIcon(key)}
                      aria-label={CATEGORY_ICON_LABELS[key] ?? key}
                      className={`rounded border px-2 py-1.5 text-meta font-medium ${
                        categoryModalIcon === key
                          ? "border-blue-500 dark:border-blue-400 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300"
                          : "border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover"
                    }`}
                    >
                      {getCategoryIconEmoji(key)}
                    </button>
                  ))}
                </div>
              </div>
              {categoryModalError && (
                <p className="text-meta text-red-600 dark:text-red-400">{categoryModalError}</p>
              )}
            </div>
            <div className="mt-6 flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                disabled={categorySaving}
                className="rounded bg-gray-200 dark:bg-arthiq-border px-4 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-300 dark:hover:bg-arthiq-hover disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCategoryModalSubmit}
                disabled={categorySaving}
                className="rounded bg-blue-600 dark:bg-arthiq-accent px-4 py-2 text-body font-medium text-white dark:text-arthiq-text-inverse hover:bg-blue-700 dark:hover:bg-arthiq-accent-hover disabled:opacity-50"
              >
                {categorySaving ? "Saving…" : categoryModalMode === "create" ? "Add" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/60"
          aria-modal="true"
          role="dialog"
        >
          <div className="w-full max-w-md rounded-lg border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d p-6 shadow-lg dark:shadow-dark-elevated">
            <h3 className="text-heading-3 font-semibold text-gray-800 dark:text-arthiq-text mb-2">
              Delete category
            </h3>
            <p className="text-body text-gray-600 dark:text-arthiq-text-muted mb-4">
              {deleteTransactionCount > 0
                ? `"${deleteTarget.name}" is used by ${deleteTransactionCount} transaction(s). What should happen?`
                : `Delete "${deleteTarget.name}"? This cannot be undone.`}
            </p>
            {deleteTransactionCount > 0 && (
              <div className="space-y-3 mb-4">
                <div>
                  <label className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">
                    Reassign to another category
                  </label>
                  <select
                    value={deleteReassignToId}
                    onChange={(e) => setDeleteReassignToId(e.target.value)}
                    className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text"
                  >
                    <option value="">— Select category —</option>
                    {categories
                      .filter((c) => c.id !== deleteTarget.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteCategory({ setUncategorized: true })}
                  disabled={deleteInProgress}
                  className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover disabled:opacity-50"
                >
                  Set to Uncategorized
                </button>
              </div>
            )}
            {categoryModalError && (
              <p className="text-meta text-red-600 dark:text-red-400 mb-2">{categoryModalError}</p>
            )}
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={handleDeleteCancel}
                disabled={deleteInProgress}
                className="rounded bg-gray-200 dark:bg-arthiq-border px-4 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-300 dark:hover:bg-arthiq-hover disabled:opacity-50"
              >
                Cancel
              </button>
              {deleteTransactionCount > 0 ? (
                <button
                  type="button"
                  onClick={() => deleteReassignToId && handleDeleteCategory({ reassignToId: deleteReassignToId })}
                  disabled={deleteInProgress || !deleteReassignToId}
                  className="rounded bg-blue-600 dark:bg-arthiq-accent px-4 py-2 text-body font-medium text-white dark:text-arthiq-text-inverse hover:bg-blue-700 dark:hover:bg-arthiq-accent-hover disabled:opacity-50"
                >
                  {deleteInProgress ? "Deleting…" : "Reassign and Delete"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleDeleteCategory({})}
                  disabled={deleteInProgress}
                  className="rounded bg-red-600 dark:bg-red-500 px-4 py-2 text-body font-medium text-white hover:bg-red-700 dark:hover:bg-red-600 disabled:opacity-50"
                >
                  {deleteInProgress ? "Deleting…" : "Delete"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {resetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/60"
          aria-modal="true"
          role="dialog"
          aria-labelledby="reset-modal-title"
        >
          <div className="w-full max-w-md rounded-lg border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d p-6 shadow-lg dark:shadow-dark-elevated">
            <h3 id="reset-modal-title" className="text-heading-3 font-semibold text-gray-800 dark:text-arthiq-text mb-2">
              Clear all data
            </h3>
            <p className="text-body text-gray-600 dark:text-arthiq-text-muted mb-4">
              This will permanently delete:
            </p>
            <ul className="list-disc list-inside text-body text-gray-600 dark:text-arthiq-text-muted mb-2 space-y-1">
              <li>all transactions</li>
              <li>all synced emails</li>
              <li>all connected accounts</li>
              <li>all categories</li>
              <li>all sync history</li>
            </ul>
            <p className="text-body text-gray-600 dark:text-arthiq-text-muted mb-4">
              This action cannot be undone.
            </p>
            <div className="mb-4">
              <label htmlFor="reset-confirm-input" className="block text-meta font-medium text-gray-700 dark:text-arthiq-text mb-1">
                Type <strong>{RESET_CONFIRM_PHRASE}</strong> to confirm
              </label>
              <input
                id="reset-confirm-input"
                type="text"
                value={resetConfirmPhrase}
                onChange={(e) => setResetConfirmPhrase(e.target.value)}
                placeholder={RESET_CONFIRM_PHRASE}
                className="w-full rounded border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-3 py-2 text-body text-gray-800 dark:text-arthiq-text font-mono"
                autoComplete="off"
                disabled={resetInProgress}
              />
            </div>
            {resetError != null && (
              <p className="text-meta text-red-600 dark:text-red-400 mb-4">{resetError}</p>
            )}
            <div className="flex gap-3 justify-end">
              <button
                type="button"
                onClick={() => {
                  if (!resetInProgress) {
                    setResetModalOpen(false);
                    setResetConfirmPhrase("");
                    setResetError(null);
                  }
                }}
                disabled={resetInProgress}
                className="rounded bg-gray-200 dark:bg-arthiq-border px-4 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-300 dark:hover:bg-arthiq-hover disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetSubmit}
                disabled={resetInProgress || resetConfirmPhrase !== RESET_CONFIRM_PHRASE}
                className="rounded bg-red-600 dark:bg-red-500 px-4 py-2 text-body font-medium text-white hover:bg-red-700 dark:hover:bg-red-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {resetInProgress ? "Deleting…" : "Permanently delete data"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
