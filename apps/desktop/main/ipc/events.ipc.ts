import { ipcMain, type WebContents } from "electron";
import { getEventBus, EventBusEventType, type EventBusEventTypeValue } from "../event-bus.js";

const IPC_NAMESPACE = "arthiq";
const EVENTS_CHANNEL = "arthiq:events:event";

const VALID_EVENT_TYPES = new Set<string>([
  EventBusEventType.TRANSACTIONS_CHANGED,
  EventBusEventType.CATEGORIES_CHANGED,
  EventBusEventType.ACCOUNTS_CHANGED,
]);

function isValidEventType(value: unknown): value is EventBusEventTypeValue {
  return typeof value === "string" && VALID_EVENT_TYPES.has(value);
}

const subscriptions = new Map<EventBusEventTypeValue, Set<WebContents>>();

function getOrCreateSubscribers(eventType: EventBusEventTypeValue): Set<WebContents> {
  let set = subscriptions.get(eventType);
  if (set == null) {
    set = new Set();
    subscriptions.set(eventType, set);
    const bus = getEventBus();
    bus.subscribe(eventType, () => {
      const subs = subscriptions.get(eventType)!;
      subs.forEach((wc) => {
        try {
          if (!wc.isDestroyed()) {
            wc.send(EVENTS_CHANNEL, { eventType });
          } else {
            subs.delete(wc);
          }
        } catch {
          subs.delete(wc);
        }
      });
    });
  }
  return set;
}

export function registerEventsIpc(): void {
  ipcMain.handle(
    `${IPC_NAMESPACE}:events:subscribe`,
    (event, payload: { eventType?: string }): Promise<void> => {
      if (!isValidEventType(payload?.eventType)) {
        return Promise.reject(new Error("Invalid event type"));
      }
      const wc = event.sender;
      getOrCreateSubscribers(payload.eventType).add(wc);
      return Promise.resolve(undefined);
    }
  );

  ipcMain.handle(
    `${IPC_NAMESPACE}:events:unsubscribe`,
    (event, payload: { eventType?: string }): Promise<void> => {
      const eventType = payload?.eventType;
      if (eventType != null && VALID_EVENT_TYPES.has(eventType)) {
        const set = subscriptions.get(eventType as EventBusEventTypeValue);
        if (set) set.delete(event.sender);
      }
      return Promise.resolve(undefined);
    }
  );
}
