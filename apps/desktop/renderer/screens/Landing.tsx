import React from "react";

type Props = { onConnectEmail: () => void };

export function Landing({ onConnectEmail }: Props) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden">
      <div
        className="absolute inset-0 -z-10"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(94, 234, 212, 0.15), transparent), radial-gradient(ellipse 60% 40% at 80% 60%, rgba(233, 213, 255, 0.12), transparent), radial-gradient(ellipse 50% 30% at 20% 80%, rgba(186, 230, 253, 0.1), transparent)",
        }}
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-slate-50/95 to-slate-100/90 dark:from-arthiq-bg dark:to-arthiq-bg-alt dark:opacity-95" />
      <div className="absolute inset-0 -z-10 dark:opacity-80 dark:bg-gradient-to-b dark:from-arthiq-surface-d/50 dark:via-transparent dark:to-arthiq-surface-d/30" />
      <div className="px-6 text-center max-w-md">
        <h1 className="text-4xl font-semibold tracking-tight text-slate-800 dark:text-arthiq-text">
          Arthiq
        </h1>
        <p className="mt-3 text-lg text-slate-600 dark:text-arthiq-text-muted">
          Your finances. Your machine.
        </p>
        <button
          type="button"
          onClick={onConnectEmail}
          className="mt-10 px-8 py-3.5 rounded-2xl bg-teal-500 dark:bg-arthiq-accent dark:text-arthiq-text-inverse font-medium shadow-e1 dark:shadow-dark-elevated hover:bg-teal-600 dark:hover:bg-arthiq-accent-hover active:translate-y-px focus:outline-none focus:ring-2 focus:ring-teal-400 dark:focus:ring-arthiq-accent focus:ring-offset-2 focus:ring-offset-slate-50 dark:focus:ring-offset-arthiq-bg transition-motion"
        >
          Connect Email
        </button>
      </div>
    </div>
  );
}
