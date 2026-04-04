import React from "react";

export type ChartState = "loading" | "empty" | "ready";

export type ChartLoadingVariant = "line" | "donut" | "bar" | "barHorizontal";

const SKELETON_PULSE = "chart-skeleton-pulse";

export function ChartLoading({
  variant,
  height = 280,
  className = "",
}: {
  variant: ChartLoadingVariant;
  height?: number;
  className?: string;
}) {
  const baseClass = `flex items-center justify-center w-full bg-gray-100/80 dark:bg-arthiq-surface-d rounded-lg ${className}`;
  const style = { minHeight: height, height };

  if (variant === "line") {
    return (
      <div className={baseClass} style={style} aria-hidden>
        <div className="w-full px-4 pb-6 pt-2" style={{ height }}>
          <div
            className={`h-full w-full rounded-lg ${SKELETON_PULSE} dark:opacity-80`}
            style={{
              background: "linear-gradient(135deg, var(--chart-skeleton) 0%, var(--chart-skeleton) 40%, var(--chart-skeleton-sec) 50%, var(--chart-skeleton) 60%, var(--chart-skeleton) 100%)",
              backgroundSize: "200% 200%",
              clipPath: "polygon(0% 80%, 8% 75%, 16% 70%, 25% 65%, 33% 60%, 41% 55%, 50% 50%, 58% 55%, 66% 60%, 75% 65%, 83% 70%, 91% 75%, 100% 80%, 100% 100%, 0% 100%)",
            }}
          />
        </div>
      </div>
    );
  }

  if (variant === "donut") {
    const size = Math.min(height - 32, 200);
    const r = size / 2;
    const cx = r;
    const cy = r;
    return (
      <div className={baseClass} style={style} aria-hidden>
        <svg width={size} height={size} className={SKELETON_PULSE}>
          <circle cx={cx} cy={cy} r={r} className="fill-current text-gray-300 dark:text-arthiq-border" />
          <circle cx={cx} cy={cy} r={r * 0.6} className="fill-current text-gray-100 dark:text-arthiq-surface-d" />
        </svg>
      </div>
    );
  }

  if (variant === "bar") {
    return (
      <div className={baseClass} style={style} aria-hidden>
        <div className="flex w-full items-end justify-around gap-2 px-4 pb-8 pt-4" style={{ height }}>
          {[60, 85, 45, 70].map((pct, i) => (
            <div
              key={i}
              className={`flex-1 rounded-t-md max-w-[48px] ${SKELETON_PULSE} bg-gray-300 dark:bg-arthiq-border`}
              style={{
                height: `${pct}%`,
                minHeight: 24,
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (variant === "barHorizontal") {
    return (
      <div className={baseClass} style={style} aria-hidden>
        <div className="flex w-full flex-col justify-center gap-3 px-4" style={{ height }}>
          {[70, 50, 90, 35, 60].map((pct, i) => (
            <div
              key={i}
              className={`h-6 rounded-r-md ${SKELETON_PULSE} bg-gray-300 dark:bg-arthiq-border`}
              style={{
                width: `${pct}%`,
                minWidth: 40,
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  return null;
}

export function ChartEmpty({
  message = "No data yet",
  subtext = "Connect an email account to see reports",
  height = 280,
  className = "",
}: {
  message?: string;
  subtext?: string;
  height?: number;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-1 w-full rounded-lg bg-gray-100/80 dark:bg-arthiq-surface-d text-center ${className}`}
      style={{ minHeight: height, height }}
    >
      <p className="text-body font-medium text-gray-500 dark:text-arthiq-text-muted">{message}</p>
      {subtext && <p className="text-meta text-gray-400 dark:text-arthiq-text-disabled">{subtext}</p>}
    </div>
  );
}

type ChartWithStateProps<T> = {
  state: ChartState;
  data: T[] | null | undefined;
  shape: ChartLoadingVariant;
  height?: number;
  emptyMessage?: string;
  emptySubtext?: string;
  children: React.ReactNode;
  className?: string;
};

export function ChartWithState<T>({
  state,
  data,
  shape,
  height = 280,
  emptyMessage,
  emptySubtext,
  children,
  className = "",
}: ChartWithStateProps<T>) {
  if (state === "loading") {
    return <ChartLoading variant={shape} height={height} className={className} />;
  }
  if (state === "empty" || !data || data.length === 0) {
    return (
      <ChartEmpty
        message={emptyMessage}
        subtext={emptySubtext}
        height={height}
        className={className}
      />
    );
  }
  return <>{children}</>;
}
