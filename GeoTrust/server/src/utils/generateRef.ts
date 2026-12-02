/**
 * Generates a unique, human-readable application reference number.
 * Format: GT-{YEAR}-{5-digit random}
 * Example: GT-2026-48291
 */
export const generateApplicationNumber = (): string => {
  const year = new Date().getFullYear();
  const random = Math.floor(Math.random() * 90000) + 10000;
  return `GT-${year}-${random}`;
};
