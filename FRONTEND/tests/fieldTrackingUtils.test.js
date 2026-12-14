import { describe, expect, it } from "vitest";
import {
  calculateDistanceKm,
  clearPendingPoints,
  enqueuePendingPoint,
  evaluateGpsReading,
  overwritePendingPoints,
  readPendingPoints,
} from "../src/utils/fieldTrackingUtils";

const createMemoryStorage = () => {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
};

describe("fieldTrackingUtils", () => {
  it("calculates realistic Haversine distance between two coordinates", () => {
    const start = { latitude: 17.4486, longitude: 78.3908 }; // Madhapur
    const end = { latitude: 17.4401, longitude: 78.3489 }; // Gachibowli (~4.5 km)
    const dist = calculateDistanceKm(start, end);
    expect(dist).toBeGreaterThan(4);
    expect(dist).toBeLessThan(5.5);
  });

  it("accepts moderate-accuracy GPS fixes (e.g. 65m) inside vehicles without silently dropping them", () => {
    const lastPoint = { latitude: 17.4486, longitude: 78.3908 };
    const nextPoint = { latitude: 17.4501, longitude: 78.3920, accuracy: 65 };
    const res = evaluateGpsReading(nextPoint, lastPoint, {
      nowMs: 100000,
      lastRecordedMs: 80000,
    });
    expect(res.accept).toBe(true);
    expect(res.movedKm).toBeGreaterThan(0.1);
  });

  it("accepts fallback-accuracy GPS fixes (80m-150m) after 30s when real movement occurred", () => {
    const lastPoint = { latitude: 17.4486, longitude: 78.3908 };
    const nextPoint = { latitude: 17.4520, longitude: 78.3940, accuracy: 120 };

    // Too soon (< 30s) -> wait for a better fix
    const early = evaluateGpsReading(nextPoint, lastPoint, {
      nowMs: 100000,
      lastRecordedMs: 80000,
    });
    expect(early.accept).toBe(false);

    // >= 30s elapsed and real movement -> accepted
    const afterWait = evaluateGpsReading(nextPoint, lastPoint, {
      nowMs: 115000,
      lastRecordedMs: 80000,
    });
    expect(afterWait.accept).toBe(true);
  });

  it("rejects terrible cell-tower fixes (>150m) and unrealistic teleportation jumps", () => {
    const lastPoint = { latitude: 17.4486, longitude: 78.3908 };

    const poor = evaluateGpsReading(
      { latitude: 17.452, longitude: 78.394, accuracy: 450 },
      lastPoint,
      { nowMs: 200000, lastRecordedMs: 100000 },
    );
    expect(poor.accept).toBe(false);
    expect(poor.reason).toBe("poor_accuracy");

    // ~100 km jump in 15 seconds (>160 km/h)
    const teleport = evaluateGpsReading(
      { latitude: 18.4486, longitude: 78.3908, accuracy: 20 },
      lastPoint,
      { nowMs: 115000, lastRecordedMs: 100000 },
    );
    expect(teleport.accept).toBe(false);
    expect(teleport.reason).toBe("unrealistic_jump");
  });

  it("buffers and clears offline points per tripId", () => {
    const storage = createMemoryStorage();
    const tripId = "trip_123";

    enqueuePendingPoint(tripId, { latitude: 17.4, longitude: 78.3 }, storage);
    enqueuePendingPoint(tripId, { latitude: 17.5, longitude: 78.4 }, storage);
    expect(readPendingPoints(tripId, storage)).toHaveLength(2);

    overwritePendingPoints(tripId, [{ latitude: 17.5, longitude: 78.4 }], storage);
    expect(readPendingPoints(tripId, storage)).toHaveLength(1);

    clearPendingPoints(tripId, storage);
    expect(readPendingPoints(tripId, storage)).toHaveLength(0);
  });
});
