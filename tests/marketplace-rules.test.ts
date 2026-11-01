import { describe, expect, test } from "vitest";
import { bookingsConflict, changeExpiry, offerExpiry, validPrice, validReschedule } from "../shared/marketplace/rules";

const minute = 60_000;
const hour = 60 * minute;

describe("marketplace interval and price rules", () => {
  test("half-open bookings and stylist cleanup buffer", () => {
    const first = { start: 0, end: hour };
    expect(bookingsConflict(first, { start: hour, end: 2 * hour }, false)).toBe(false);
    expect(bookingsConflict(first, { start: hour, end: 2 * hour }, true)).toBe(true);
    expect(bookingsConflict(first, { start: hour + 15 * minute, end: 2 * hour }, true)).toBe(false);
    expect(bookingsConflict({ start: hour + 15 * minute, end: 2 * hour }, first, true)).toBe(false);
    expect(() => bookingsConflict(first, { start: 3, end: 3 }, false)).toThrow("INVALID_INTERVAL");
  });
  test("offer expires at earliest applicable deadline and cannot be immediately expired", () => {
    expect(offerExpiry(0, 72 * hour, 60 * hour)).toBe(48 * hour);
    expect(offerExpiry(0, 10 * hour, 8 * hour)).toBe(6 * hour);
    expect(() => offerExpiry(0, hour, 2 * hour)).toThrow("OFFER_EXPIRES_IMMEDIATELY");
  });
  test("only explicit nonnegative integer fen amounts are valid", () => {
    expect(validPrice(0, 0, "fixed")).toBe(true);
    expect(validPrice(100, 200, "fixed")).toBe(false);
    expect(validPrice(200, 100, "range")).toBe(false);
    expect(validPrice(1.5, 2, "range")).toBe(false);
  });
  test("rescheduling requires notice, and pending changes expire before the original appointment", () => {
    expect(validReschedule(0, hour, 2 * hour)).toBe(true);
    expect(validReschedule(0, hour, 2 * hour - 1)).toBe(false);
    expect(validReschedule(hour, hour, 4 * hour)).toBe(false);
    expect(changeExpiry(0, 12 * hour)).toBe(12 * hour);
    expect(changeExpiry(0, 48 * hour)).toBe(24 * hour);
  });
});
