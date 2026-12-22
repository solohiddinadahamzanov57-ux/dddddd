export const COMMISSION_PCT = 20;
export const COMMISSION_MIN = 20;
export const PROMO_PCT = 10;
export const PROMO_VENUES = 15;
export const PROMO_MONTHS = 2;
export const PRICE_TIERS = [100, 150, 250] as const;

/**
 * Commission in whole som for `qty` boxes. The 20 som minimum is per box and is
 * waived during the promo: otherwise 10% would never apply to boxes under 200 som.
 * Mirrored by `private.commission` in the database, which is the authority.
 */
export function commission(price: number, qty: number, promo: boolean): number {
  const perBox = promo ? Math.round((price * PROMO_PCT) / 100) : Math.max(COMMISSION_MIN, Math.round((price * COMMISSION_PCT) / 100));
  return Math.min(perBox, price) * qty;
}

export const discount = (price: number, value: number) => (value > 0 ? Math.max(0, Math.round((1 - price / value) * 100)) : 0);
