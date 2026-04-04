/**
 * Predefined finance-friendly icon keys for categories.
 * Store icon as string key; render via CATEGORY_ICON_LABELS or inline.
 */

export const CATEGORY_ICON_KEYS = [
  "food",
  "travel",
  "cart",
  "bill",
  "transfer",
  "wallet",
  "tag",
  "other",
  "entertainment",
  "health",
  "home",
  "gift",
] as const;

export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

export const CATEGORY_ICON_LABELS: Record<string, string> = {
  food: "Food",
  travel: "Travel",
  cart: "Shopping",
  bill: "Bills",
  transfer: "Transfers",
  wallet: "Income",
  tag: "Tag",
  other: "Other",
  entertainment: "Entertainment",
  health: "Health",
  home: "Home",
  gift: "Gift",
};

export const CATEGORY_ICON_EMOJI: Record<string, string> = {
  food: "🍔",
  travel: "✈️",
  cart: "🛒",
  bill: "📄",
  transfer: "↔️",
  wallet: "💰",
  tag: "🏷️",
  other: "📌",
  entertainment: "🎬",
  health: "❤️",
  home: "🏠",
  gift: "🎁",
};

export function getCategoryIconEmoji(key: string | null | undefined): string {
  if (key == null || key === "") return "—";
  return CATEGORY_ICON_EMOJI[key] ?? key;
}

export function getCategoryIconLabel(key: string | null | undefined): string {
  if (key == null || key === "") return "—";
  return CATEGORY_ICON_LABELS[key] ?? key;
}

export function isValidCategoryIconKey(key: string): key is CategoryIconKey {
  return (CATEGORY_ICON_KEYS as readonly string[]).includes(key);
}
