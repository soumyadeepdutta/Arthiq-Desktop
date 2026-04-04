import React from "react";
import { Sidebar } from "./Sidebar";

export type Screen = "dashboard" | "reports" | "transactions" | "accounts" | "settings";

type Props = {
  current: Screen;
  onNavigate: (screen: Screen) => void;
  children: React.ReactNode;
};

export function AppLayout({ current, onNavigate, children }: Props) {
  const [collapsed, setCollapsed] = React.useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-arthiq-bg">
      <aside className="sticky top-0 h-screen flex-shrink-0">
        <Sidebar
          current={current}
          onNavigate={onNavigate}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
        />
      </aside>
      <main className="flex-1 min-w-0 overflow-y-auto p-6 border-l border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-bg">
        {children}
      </main>
    </div>
  );
}
