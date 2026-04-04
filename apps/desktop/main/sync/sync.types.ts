export type SyncStage =
  | "idle"
  | "starting"
  | "fetching"
  | "parsing"
  | "completed"
  | "paused"
  | "error";

export interface SyncProgress {
  accountId: string;
  stage: SyncStage;
  fetched: number;
  inserted: number;
  skipped: number;
  parsed: number;
  totalEstimate?: number;
  error?: string;
}

export function idleProgress(accountId: string): SyncProgress {
  return {
    accountId,
    stage: "idle",
    fetched: 0,
    inserted: 0,
    skipped: 0,
    parsed: 0,
  };
}
