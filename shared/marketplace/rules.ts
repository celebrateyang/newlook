/** Server-side building blocks for the marketplace. Callers must also enforce
 * identity, ownership, eligibility and transactional uniqueness in Convex. */
export const MARKETPLACE_DEFAULTS = {
  requestLifetimeMs: 7 * 24 * 60 * 60 * 1000,
  offerLifetimeMs: 48 * 60 * 60 * 1000,
  minimumNoticeMs: 2 * 60 * 60 * 1000,
  stylistBufferMs: 15 * 60 * 1000,
  changeLifetimeMs: 24 * 60 * 60 * 1000,
} as const;

export type ServiceInterval = { start: number; end: number };

/** Half-open intervals: touching endpoints do not overlap. */
export function intervalsOverlap(a: ServiceInterval, b: ServiceInterval): boolean {
  return a.start < b.end && b.start < a.end;
}

export function validInterval(interval: ServiceInterval): boolean {
  return Number.isSafeInteger(interval.start) && Number.isSafeInteger(interval.end) && interval.start < interval.end;
}

/** Apply a cleanup buffer to both stylist bookings, not to customer bookings. */
export function bookingsConflict(a: ServiceInterval, b: ServiceInterval, stylist: boolean): boolean {
  if (!validInterval(a) || !validInterval(b)) throw new Error("INVALID_INTERVAL");
  const buffer = stylist ? MARKETPLACE_DEFAULTS.stylistBufferMs : 0;
  return intervalsOverlap({ start: a.start, end: a.end + buffer }, { start: b.start, end: b.end + buffer });
}

export function offerExpiry(now: number, requestExpiry: number, start: number): number {
  if (![now, requestExpiry, start].every(Number.isSafeInteger)) throw new Error("INVALID_TIME");
  const expiresAt = Math.min(now + MARKETPLACE_DEFAULTS.offerLifetimeMs, requestExpiry, start - MARKETPLACE_DEFAULTS.minimumNoticeMs);
  if (expiresAt <= now) throw new Error("OFFER_EXPIRES_IMMEDIATELY");
  return expiresAt;
}

export function validPrice(minFen: number, maxFen: number, type: "fixed" | "range"): boolean {
  return Number.isSafeInteger(minFen) && Number.isSafeInteger(maxFen) && minFen >= 0 && maxFen >= minFen && (type !== "fixed" || minFen === maxFen);
}

export function validReschedule(now: number, originalStart: number, newStart: number): boolean {
  return [now, originalStart, newStart].every(Number.isSafeInteger) && now < originalStart && newStart >= now + MARKETPLACE_DEFAULTS.minimumNoticeMs;
}

export function changeExpiry(now: number, originalStart: number): number {
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(originalStart) || originalStart <= now) throw new Error("CHANGE_EXPIRES_IMMEDIATELY");
  return Math.min(now + MARKETPLACE_DEFAULTS.changeLifetimeMs, originalStart);
}
