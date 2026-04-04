import { EventEmitter } from "events";

export const EventBusEventType = {
  TRANSACTIONS_CHANGED: "TRANSACTIONS_CHANGED",
  CATEGORIES_CHANGED: "CATEGORIES_CHANGED",
  ACCOUNTS_CHANGED: "ACCOUNTS_CHANGED",
} as const;

export type EventBusEventTypeValue = (typeof EventBusEventType)[keyof typeof EventBusEventType];

export type EventBusHandler = () => void;

/** Dev-only: detect rapid-fire emissions (e.g. feedback loops). */
const THROTTLE_WINDOW_MS = 1000;
const THROTTLE_WARN_THRESHOLD = 10;
const emissionCounts = new Map<
  EventBusEventTypeValue,
  { count: number; windowStart: number }
>();

function checkEmissionThrottle(eventType: EventBusEventTypeValue): void {
  if (process.env.NODE_ENV === "production") return;
  const now = Date.now();
  let entry = emissionCounts.get(eventType);
  if (!entry || now - entry.windowStart >= THROTTLE_WINDOW_MS) {
    entry = { count: 0, windowStart: now };
    emissionCounts.set(eventType, entry);
  }
  entry.count += 1;
  if (entry.count >= THROTTLE_WARN_THRESHOLD) {
    console.warn(
      "[EventBus] Rapid emissions:",
      eventType,
      "emitted",
      entry.count,
      "times in",
      THROTTLE_WINDOW_MS,
      "ms. Possible feedback loop."
    );
    entry.count = 0;
    entry.windowStart = now;
  }
}

/**
 * Handlers must be idempotent: no side effect that re-emits the same event
 * (would cause feedback loops).
 */
export class EventBusService extends EventEmitter {
  emit(eventType: EventBusEventTypeValue): boolean {
    if (process.env.NODE_ENV !== "production") {
      console.log("[EventBus]", eventType, new Date().toISOString());
      checkEmissionThrottle(eventType);
    }
    return super.emit(eventType);
  }

  subscribe(eventType: EventBusEventTypeValue, handler: EventBusHandler): void {
    this.on(eventType, handler);
  }

  unsubscribe(eventType: EventBusEventTypeValue, handler: EventBusHandler): void {
    this.off(eventType, handler);
  }
}

let instance: EventBusService | null = null;

export function getEventBus(): EventBusService {
  if (instance == null) {
    instance = new EventBusService();
  }
  return instance;
}
