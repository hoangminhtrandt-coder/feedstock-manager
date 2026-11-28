/**
 * Normalizes Vietnamese ingredient names for duplicate detection & search.
 * Handles NFC/NFD composition differences, extra spaces, and Vietnamese casing.
 */
export function normalizeIngredientName(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase('vi-VN');
}

/**
 * Produces an ASCII slug for deterministic IDs.
 */
export function toAsciiSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Deterministic ID for seeded default ingredients per user UID,
 * preventing duplicate seeding across reinstalls or concurrent syncs.
 */
export function getDefaultIngredientId(ownerUid: string, ingredientName: string): string {
  return `${ownerUid}_default_${toAsciiSlug(ingredientName)}`;
}
