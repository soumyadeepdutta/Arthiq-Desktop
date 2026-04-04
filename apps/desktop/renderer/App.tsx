import React, { Suspense, useEffect } from "react";
import { AppLayout } from "./components/AppLayout";
import { Dashboard } from "./screens/Dashboard";
import { Transactions } from "./screens/Transactions";
import { Accounts } from "./screens/Accounts";
import { Settings } from "./screens/Settings";

const Reports = React.lazy(() => import("./screens/Reports").then((m) => ({ default: m.Reports })));

function applyEffectiveTheme(effectiveTheme: "light" | "dark") {
  const root = document.documentElement;
  if (effectiveTheme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

function useThemeSync() {
  useEffect(() => {
    if (typeof window === "undefined" || !window.arthiq?.theme) return;
    const api = window.arthiq.theme;
    let unsubscribe: (() => void) | undefined;
    api.get().then((state) => {
      applyEffectiveTheme(state.effectiveTheme);
      unsubscribe = api.subscribe((next) => applyEffectiveTheme(next.effectiveTheme));
    });
    return () => unsubscribe?.();
  }, []);
}

function ReportsFallback() {
  return (
    <div className="space-y-8">
      <div className="h-7 w-32 rounded bg-gray-200 dark:bg-arthiq-border animate-pulse" />
      <div className="rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-100 dark:bg-arthiq-surface-d p-4 min-h-[280px] flex items-center justify-center shadow-e1 dark:shadow-dark-elevated">
        <span className="text-meta font-medium text-gray-500 dark:text-arthiq-text-muted">Loading…</span>
      </div>
    </div>
  );
}

const TOAST_AUTO_DISMISS_MS = 4000;

export function App() {
  useThemeSync();
  const [screen, setScreen] = React.useState<React.ComponentProps<typeof AppLayout>["current"]>("dashboard");
  const [toastMessage, setToastMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (toastMessage == null) return;
    const t = setTimeout(() => setToastMessage(null), TOAST_AUTO_DISMISS_MS);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const showToast = React.useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  return (
    <AppLayout current={screen} onNavigate={setScreen}>
      {screen === "dashboard" && <Dashboard />}
      {screen === "reports" && (
        <Suspense fallback={<ReportsFallback />}>
          <Reports />
        </Suspense>
      )}
      {screen === "transactions" && <Transactions />}
      {screen === "accounts" && <Accounts />}
      {screen === "settings" && (
        <Settings onNavigate={setScreen} onShowToast={showToast} />
      )}
      {toastMessage != null && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-3 rounded-lg border border-gray-200 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d text-body font-medium text-gray-800 dark:text-arthiq-text shadow-e2 dark:shadow-dark-elevated"
          role="status"
          aria-live="polite"
        >
          {toastMessage}
        </div>
      )}
    </AppLayout>
  );
}
