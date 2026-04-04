/**
 * Valid category codes for transactions (user-assigned only).
 */

const VALID_CATEGORY_CODES = [
  "food",
  "transport",
  "shopping",
  "bills",
  "entertainment",
  "health",
  "transfer",
  "other",
] as const;

export function isValidCategoryCode(categoryCode: string): boolean {
  const normalized = categoryCode.toLowerCase().trim();
  return (VALID_CATEGORY_CODES as readonly string[]).includes(normalized);
}

export function normalizeCategoryCode(categoryCode: string): string {
  const normalized = categoryCode.toLowerCase().trim();
  return isValidCategoryCode(normalized) ? normalized : "other";
}
