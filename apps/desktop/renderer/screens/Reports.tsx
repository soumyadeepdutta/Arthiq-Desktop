import React, { useEffect, useCallback, useState } from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
} from "recharts";
import { ChartWithState } from "../components/ChartStates.js";

const CHART_COLORS_LIGHT = ["#a7f3d0", "#86efac", "#5eead4", "#fda4af", "#e9d5ff", "#bae6fd"];
const CHART_COLORS_DARK = ["#9B8CFF", "#5ED4B3", "#F7B955", "#F0ABFC", "#475569", "#9B8CFF"];
const CHART_HEIGHT = 280;
const ANIMATION = { isAnimationActive: true, animationDuration: 300, animationEasing: "ease-in-out" as const };

const MONTH_LABELS: Record<string, string> = {
  "01": "Jan", "02": "Feb", "03": "Mar", "04": "Apr", "05": "May", "06": "Jun",
  "07": "Jul", "08": "Aug", "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dec",
};

function formatMonth(yyyyMm: string): string {
  const parts = yyyyMm.split("-");
  if (parts.length >= 2) {
    const label = MONTH_LABELS[parts[1]];
    if (label) return `${label} ${parts[0].slice(2)}`;
  }
  return yyyyMm;
}

type TooltipPayload = { value?: number; payload?: Record<string, unknown> }[];
type ChartTooltipProps = { active?: boolean; payload?: TooltipPayload; label?: string };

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

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  const dark = useDarkMode();
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value;
  const rawLabel = label ?? payload[0]?.payload?.name;
  const displayLabel = rawLabel != null && typeof rawLabel === "string" ? rawLabel : "";
  const displayValue =
    typeof value === "number" ? `₹${value.toLocaleString()}` : value != null ? String(value) : "";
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

const CHART_CARD_CLASS =
  "rounded-lg border border-gray-200 dark:border-arthiq-border bg-gray-100 dark:bg-arthiq-surface-d p-4 shadow-e1 dark:shadow-dark-elevated hover:shadow-e2 transition-motion min-h-[280px] flex flex-col";

const GRID_STROKE_LIGHT = "#e2e8f0";
const GRID_STROKE_DARK = "#263041";
const TICK_FILL_LIGHT = "#6b7280";
const TICK_FILL_DARK = "#9CA3AF";

type CategoryChartRow = { name: string; value: number };
type MonthlyChartRow = { month: string; value: number };
type YearChartRow = { year: string; value: number };
type MerchantsChartRow = { name: string; value: number };

export function Reports() {
  const isDark = useDarkMode();
  const chartColors = isDark ? CHART_COLORS_DARK : CHART_COLORS_LIGHT;
  const gridStroke = isDark ? GRID_STROKE_DARK : GRID_STROKE_LIGHT;
  const tickFill = isDark ? TICK_FILL_DARK : TICK_FILL_LIGHT;
  const tooltip = <ChartTooltip />;

  const [loadingCategory, setLoadingCategory] = useState(true);
  const [loadingMonthly, setLoadingMonthly] = useState(true);
  const [loadingYear, setLoadingYear] = useState(true);
  const [loadingMerchants, setLoadingMerchants] = useState(true);

  const [categoryData, setCategoryData] = useState<CategoryChartRow[] | null>(null);
  const [monthlyData, setMonthlyData] = useState<MonthlyChartRow[] | null>(null);
  const [yearData, setYearData] = useState<YearChartRow[] | null>(null);
  const [merchantsData, setMerchantsData] = useState<MerchantsChartRow[] | null>(null);

  const refetch = useCallback(() => {
    const api = window.arthiq?.reports;
    if (!api) return;

    setLoadingCategory(true);
    api.categoryBreakdown().then(
      (r) => {
        setCategoryData(
          Array.isArray(r) ? r.map((x) => ({ name: x.category, value: x.totalAmount })) : []
        );
      },
      () => setCategoryData([])
    ).finally(() => setLoadingCategory(false));

    setLoadingMonthly(true);
    api.monthlyTrend().then(
      (r) => {
        setMonthlyData(
          Array.isArray(r)
            ? r.map((x) => ({ month: formatMonth(x.month), value: x.totalAmount }))
            : []
        );
      },
      () => setMonthlyData([])
    ).finally(() => setLoadingMonthly(false));

    setLoadingYear(true);
    api.yearOverYear().then(
      (r) => {
        setYearData(
          Array.isArray(r) ? r.map((x) => ({ year: String(x.year), value: x.totalAmount })) : []
        );
      },
      () => setYearData([])
    ).finally(() => setLoadingYear(false));

    setLoadingMerchants(true);
    api.topMerchants({ limit: 5 }).then(
      (r) => {
        setMerchantsData(
          Array.isArray(r) ? r.map((x) => ({ name: x.merchant, value: x.totalAmount })) : []
        );
      },
      () => setMerchantsData([])
    ).finally(() => setLoadingMerchants(false));
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  useEffect(() => {
    const onFocus = () => refetch();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refetch]);

  useEffect(() => {
    const unsubTx = window.arthiq?.events?.subscribe?.("TRANSACTIONS_CHANGED", refetch);
    return () => unsubTx?.();
  }, [refetch]);

  useEffect(() => {
    const unsubCat = window.arthiq?.events?.subscribe?.("CATEGORIES_CHANGED", refetch);
    return () => unsubCat?.();
  }, [refetch]);

  const categoryChartData = categoryData ?? [];
  const monthlyChartData = monthlyData ?? [];
  const yearChartData = yearData ?? [];
  const merchantsChartData = merchantsData ?? [];

  const categoryState = loadingCategory ? "loading" : categoryChartData.length === 0 ? "empty" : "ready";
  const monthlyState = loadingMonthly
    ? "loading"
    : monthlyChartData.length === 0 || monthlyChartData.every((x) => x.value === 0)
      ? "empty"
      : "ready";
  const yearState = loadingYear ? "loading" : yearChartData.length === 0 ? "empty" : "ready";
  const merchantsState = loadingMerchants ? "loading" : merchantsChartData.length === 0 ? "empty" : "ready";

  return (
    <div className="space-y-6">
      <h2 className="text-heading-2 font-semibold text-gray-800 dark:text-arthiq-text">Reports</h2>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        <section className="flex min-w-0 flex-col">
          <h2 className="text-heading-2 font-semibold text-gray-600 dark:text-arthiq-text-muted">Category breakdown</h2>
          <div className={`mt-2 flex-1 ${CHART_CARD_CLASS}`} style={{ minHeight: CHART_HEIGHT }}>
            <ChartWithState
              state={categoryState}
              data={categoryChartData}
              shape="donut"
              height={CHART_HEIGHT}
              emptyMessage="No data yet"
              emptySubtext="No transactions in this period"
            >
              <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                <PieChart>
                  <Pie
                    data={categoryChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="60%"
                    outerRadius="80%"
                    paddingAngle={1}
                    {...ANIMATION}
                  >
                    {categoryChartData.map((_, i) => (
                      <Cell key={i} fill={chartColors[i % chartColors.length]} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip content={tooltip} />
                </PieChart>
              </ResponsiveContainer>
            </ChartWithState>
          </div>
        </section>

        <section className="flex min-w-0 flex-col">
          <h2 className="text-heading-2 font-semibold text-gray-600 dark:text-arthiq-text-muted">Monthly trend</h2>
          <div className={`mt-2 flex-1 ${CHART_CARD_CLASS}`} style={{ minHeight: CHART_HEIGHT }}>
            <ChartWithState
              state={monthlyState}
              data={monthlyChartData}
              shape="line"
              height={CHART_HEIGHT}
              emptyMessage="No data yet"
              emptySubtext="No transactions in the last 12 months"
            >
              <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                <LineChart data={monthlyChartData} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={true} vertical={false} />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: tickFill }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: tickFill }}
                    tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                  />
                  <Tooltip content={tooltip} />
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
        </section>

        <section className="flex min-w-0 flex-col">
          <h2 className="text-heading-2 font-semibold text-gray-600 dark:text-arthiq-text-muted">Year-over-Year</h2>
          <div className={`mt-2 flex-1 ${CHART_CARD_CLASS}`} style={{ minHeight: CHART_HEIGHT }}>
            <ChartWithState
              state={yearState}
              data={yearChartData}
              shape="bar"
              height={CHART_HEIGHT}
              emptyMessage="No data yet"
              emptySubtext="No expense data by year"
            >
              <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                <BarChart data={yearChartData} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={true} vertical={false} />
                  <XAxis
                    dataKey="year"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: tickFill }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: tickFill }}
                    tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                  />
                  <Tooltip content={tooltip} />
                  <Bar dataKey="value" fill={chartColors[2]} radius={[4, 4, 0, 0]} {...ANIMATION} />
                </BarChart>
              </ResponsiveContainer>
            </ChartWithState>
          </div>
        </section>

        <section className="flex min-w-0 flex-col">
          <h2 className="text-heading-2 font-semibold text-gray-600 dark:text-arthiq-text-muted">Top merchants</h2>
          <div className={`mt-2 flex-1 ${CHART_CARD_CLASS}`} style={{ minHeight: CHART_HEIGHT }}>
            <ChartWithState
              state={merchantsState}
              data={merchantsChartData}
              shape="barHorizontal"
              height={CHART_HEIGHT}
              emptyMessage="No data yet"
              emptySubtext="No merchant data yet"
            >
              <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
                <BarChart
                  data={merchantsChartData}
                  layout="vertical"
                  margin={{ top: 8, right: 8, left: 8, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} vertical={true} />
                  <XAxis
                    type="number"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: tickFill }}
                    tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: tickFill }}
                    width={72}
                  />
                  <Tooltip content={tooltip} />
                  <Bar dataKey="value" fill={chartColors[2]} radius={[0, 4, 4, 0]} {...ANIMATION} />
                </BarChart>
              </ResponsiveContainer>
            </ChartWithState>
          </div>
        </section>
      </div>
    </div>
  );
}
