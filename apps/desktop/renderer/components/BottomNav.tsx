import React from "react";

type Screen = "dashboard" | "transactions";

type Props = {
  current: Screen;
  onNavigate: (screen: Screen) => void;
};

export function BottomNav({ current, onNavigate }: Props) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white/90 dark:bg-arthiq-surface-d/95 border-t border-slate-200 dark:border-arthiq-border backdrop-blur-sm dark:shadow-dark-elevated">
      <div className="max-w-2xl mx-auto flex">
        <button
          type="button"
          onClick={() => onNavigate("dashboard")}
          className={`flex-1 py-4 text-sm font-medium transition-[color,transform] duration-normal ease-motion active:translate-y-px ${
            current === "dashboard"
              ? "text-teal-600 dark:text-arthiq-accent border-b-2 border-teal-500 dark:border-arthiq-accent"
              : "text-slate-500 dark:text-arthiq-text-muted hover:text-slate-700 dark:hover:text-arthiq-text"
          }`}
        >
          Dashboard
        </button>
        <button
          type="button"
          onClick={() => onNavigate("transactions")}
          className={`flex-1 py-4 text-sm font-medium transition-[color,transform] duration-normal ease-motion active:translate-y-px ${
            current === "transactions"
              ? "text-teal-600 dark:text-arthiq-accent border-b-2 border-teal-500 dark:border-arthiq-accent"
              : "text-slate-500 dark:text-arthiq-text-muted hover:text-slate-700 dark:hover:text-arthiq-text"
          }`}
        >
          Transactions
        </button>
      </div>
    </nav>
  );
}
