import React from "react";
import {
  LayoutDashboard,
  BarChart3,
  List,
  Mail,
  Settings,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { Screen } from "./AppLayout";

type Props = {
  current: Screen;
  onNavigate: (screen: Screen) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
};

const SIDEBAR_ICON_SIZE = 20;

const ITEMS: { id: Screen; label: string; Icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "reports", label: "Reports", Icon: BarChart3 },
  { id: "transactions", label: "Transactions", Icon: List },
  { id: "accounts", label: "Accounts", Icon: Mail },
  { id: "settings", label: "Settings", Icon: Settings },
];

export function Sidebar({ current, onNavigate, collapsed, onToggleCollapse }: Props) {
  return (
    <nav
      className={`flex flex-col h-screen border-r border-gray-200 dark:border-arthiq-border bg-gray-100 dark:bg-arthiq-surface-d py-4 transition-[width] duration-200 ease-motion ${
        collapsed ? "w-16" : "w-52"
      }`}
      aria-label="Main navigation"
    >
      {ITEMS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onNavigate(id)}
          className={`flex items-center gap-3 px-3 py-2.5 mx-2 rounded-lg text-left text-meta font-medium transition-colors duration-normal ${
            current === id
              ? "bg-gray-200 text-gray-800 dark:bg-arthiq-accent-muted dark:text-arthiq-accent"
              : "text-gray-600 dark:text-arthiq-text-muted hover:bg-gray-200/80 dark:hover:bg-arthiq-hover dark:hover:text-arthiq-text active:bg-gray-200 dark:active:bg-arthiq-active"
          }`}
        >
          <Icon size={SIDEBAR_ICON_SIZE} className="flex-shrink-0" strokeWidth={1.5} />
          <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
        </button>
      ))}
      <div className="mt-auto pt-4 px-2 border-t border-gray-200 dark:border-arthiq-border">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex items-center justify-center w-full gap-3 px-3 py-2.5 rounded-lg text-gray-600 dark:text-arthiq-text-muted hover:bg-gray-200/80 dark:hover:bg-arthiq-hover dark:hover:text-arthiq-text active:bg-gray-200 dark:active:bg-arthiq-active transition-colors duration-normal"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <ChevronRight size={SIDEBAR_ICON_SIZE} className="flex-shrink-0" strokeWidth={1.5} />
          ) : (
            <ChevronLeft size={SIDEBAR_ICON_SIZE} className="flex-shrink-0" strokeWidth={1.5} />
          )}
          {!collapsed && <span className="text-meta font-medium truncate">Collapse</span>}
        </button>
      </div>
    </nav>
  );
}
