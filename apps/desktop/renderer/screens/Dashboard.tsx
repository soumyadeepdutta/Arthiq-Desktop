import React, { useEffect, useState, useCallback } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from "recharts";
import { ChartWithState } from "../components/ChartStates.js";

const DASHBOARD_CHART_COLORS_LIGHT = ["#a7f3d0", "#86efac", "#5eead4", "#fda4af", "#e9d5ff", "#bae6fd"];
const DASHBOARD_CHART_COLORS_DARK = ["#9B8CFF", "#5ED4B3", "#F7B955", "#F0ABFC", "#475569", "#9B8CFF"];
const DASHBOARD_CHART_HEIGHT = 200;
const ANIMATION = { isAnimationActive: true, animationDuration: 300, animationEasing: "ease-in-out" as const };

const CARD_CLASS =
  "rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-100 dark:bg-arthiq-surface-d p-4 shadow-e1 dark:shadow-dark-elevated hover:shadow-e2 transition-motion flex flex-col min-h-[200px]";

const MONTH_LABELS: Record<string, string> = {
  "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr", "05": "May", "06": "Jun",
  "07": "Jul", "08": "Aug", "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec",
};

function getCurrentMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function getMonthOptions(): { value: string; label: string }[] {
  const now = new Date();
  const options: { value: string; label: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const value = `${y}-${m}`;
    const label = `${MONTH_LABELS[m] ?? m} ${y}`;
    options.push({ value, label });
  }
  return options;
}

function formatCurrency(amount: number): string {
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatTooltipDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function useDarkMode(): boolean {
  const [dark, setDark] = React.useState(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark")
  );
  React.useEffect(() => {
    const el = document.documentElement;
    const obs = new MutationObserver(() => setDark(el.classList.contains("dark")));
    obs.observe(el, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

type TrendPoint = { date: string; value: number };
type CategoryPoint = { name: string; value: number };

function DashboardTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value?: number; payload?: TrendPoint }>;
  label?: string;
}) {
  const dark = useDarkMode();
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value;
  const dateLabel = label ?? payload[0]?.payload?.date;
  const displayLabel = dateLabel != null ? formatTooltipDate(String(dateLabel)) : "";
  const displayValue = typeof value === "number" ? formatCurrency(value) : value != null ? String(value) : "";
  return (
    <div
      className={`rounded-lg px-3 py-2 text-meta font-medium ${
        dark
          ? "bg-arthiq-surface-elevated text-arthiq-text border border-arthiq-border shadow-dark-elevated"
          : "bg-[#f8fafc] text-gray-800 shadow-e2"
      }`}
    >
      <div>{displayLabel}</div>
      <div className={`tabular-nums ${dark ? "text-arthiq-text-muted" : "text-gray-600"}`}>{displayValue}</div>
    </div>
  );
}

export function Dashboard() {
  const isDark = useDarkMode();
  const chartColors = isDark ? DASHBOARD_CHART_COLORS_DARK : DASHBOARD_CHART_COLORS_LIGHT;

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<{ totalAmount: number; transactionCount: number } | null>(null);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [categories, setCategories] = useState<CategoryPoint[]>([]);

  const fetchDashboard = useCallback(async (month: string) => {
    const api = window.arthiq?.dashboard;
    if (!api?.data) return;
    setLoading(true);
    try {
      const { summary: summaryRes, trend: trendRes, categories: categoriesRes } = await api.data(month);
      setSummary(summaryRes);
      setTrend(trendRes ?? []);
      setCategories(categoriesRes ?? []);
    } catch {
      setSummary({ totalAmount: 0, transactionCount: 0 });
      setTrend([]);
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard(selectedMonth);
  }, [selectedMonth, fetchDashboard]);

  useEffect(() => {
    const unsub = window.arthiq?.events?.subscribe("TRANSACTIONS_CHANGED", () => fetchDashboard(selectedMonth));
    return () => {
      if (unsub) unsub();
    };
  }, [selectedMonth, fetchDashboard]);

  useEffect(() => {
    const unsub = window.arthiq?.events?.subscribe("CATEGORIES_CHANGED", () => fetchDashboard(selectedMonth));
    return () => {
      if (unsub) unsub();
    };
  }, [selectedMonth, fetchDashboard]);

  const monthOptions = getMonthOptions();
  const hasNoData = summary != null && summary.transactionCount === 0 && !loading;
  const trendState = loading ? "loading" : trend.length === 0 ? "empty" : "ready";
  const trendHasValues = trend.some((p) => p.value > 0);
  const categoryState = loading ? "loading" : categories.length === 0 ? "empty" : "ready";

  return (
    <div className="flex flex-col h-full gap-6">
      <div className="flex-shrink-0 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-heading-2 font-semibold text-gray-800 dark:text-arthiq-text">Dashboard</h2>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-lg border border-gray-300 dark:border-arthiq-border bg-white dark:bg-arthiq-surface-d px-4 py-2 text-body font-medium text-gray-700 dark:text-arthiq-text hover:bg-gray-50 dark:hover:bg-arthiq-hover transition-motion"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {hasNoData && (
          <div className="rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-50 dark:bg-arthiq-surface-d px-4 py-3 text-center">
            <p className="text-body font-medium text-gray-600 dark:text-arthiq-text-muted">No data yet</p>
            <p className="text-meta text-gray-500 dark:text-arthiq-text-disabled mt-0.5">Start by syncing your emails</p>
          </div>
        )}

        <div className="rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-100 dark:bg-arthiq-surface-d p-6 min-h-[80px] flex flex-col items-center justify-center shadow-e1 dark:shadow-dark-elevated hover:shadow-e2 transition-motion">
          {loading && summary == null ? (
            <span className="text-heading-1 font-semibold text-gray-400 dark:text-arthiq-text-muted">—</span>
          ) : (
            <>
              <span className="text-heading-1 font-semibold text-gray-800 dark:text-arthiq-text">
                {summary != null ? formatCurrency(summary.totalAmount) : "₹0"}
              </span>
              <span className="text-meta text-gray-600 dark:text-arthiq-text-muted mt-1">
                {summary != null && summary.transactionCount > 0
                  ? `${summary.transactionCount} transaction${summary.transactionCount === 1 ? "" : "s"} this month`
                  : "No transactions yet"}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 gap-6 lg:grid-cols-2 content-start">
        <div className={CARD_CLASS}>
          <h3 className="text-heading-2 font-semibold text-gray-700 dark:text-arthiq-text mb-2">Mini Spend Trend</h3>
          <div className="flex-1 min-h-[180px]">
            <ChartWithState
              state={trendState}
              data={trendHasValues ? trend : []}
              shape="line"
              height={DASHBOARD_CHART_HEIGHT}
              emptySubtext="No spend this month"
            >
              <ResponsiveContainer width="100%" height={DASHBOARD_CHART_HEIGHT}>
                <LineChart data={trend} margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
                  <Tooltip content={<DashboardTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke={chartColors[2]}
                    strokeWidth={2}
                    dot={false}
                    {...ANIMATION}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartWithState>
          </div>
        </div>
        <div className={CARD_CLASS}>
          <h3 className="text-heading-2 font-semibold text-gray-700 dark:text-arthiq-text mb-2">Mini Category Breakdown</h3>
          <div className="flex-1 min-h-[180px]">
            <ChartWithState
              state={categoryState}
              data={categories}
              shape="donut"
              height={DASHBOARD_CHART_HEIGHT}
              emptySubtext="No spend this month"
            >
              <ResponsiveContainer width="100%" height={DASHBOARD_CHART_HEIGHT}>
                <PieChart>
                  <Pie
                    data={categories}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="55%"
                    outerRadius="75%"
                    paddingAngle={1}
                    {...ANIMATION}
                  >
                    {categories.map((_, i) => (
                      <Cell key={i} fill={chartColors[i % chartColors.length]} stroke="none" />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </ChartWithState>
          </div>
        </div>
      </div>
    </div>
  );
}
