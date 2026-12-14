/**
 * Shared pure utilities for Field Work GPS filtering, distance calculation,
 * and offline coordinate buffering.
 */

export const LOCATION_INTERVAL_MS = 15000;
export const GPS_POLL_STALE_MS = 22000;
export const STOP_RADIUS_KM = 0.05;
export const STOP_MIN_SECONDS = 120;

// Primary accuracy gate (metres) for frequent updates; secondary gate allows
// moderate-accuracy fixes (<= 150m) after longer gaps if implied speed is realistic.
export const GPS_PRIMARY_ACCURACY_M = 80;
export const GPS_FALLBACK_ACCURACY_M = 150;
export const GPS_FALLBACK_MIN_ELAPSED_MS = 30000;
export const MIN_DISTANCE_INCREMENT_KM = 0.01;
export const MAX_PLAUSIBLE_SPEED_KMH = 160;
export const MAX_OFFLINE_QUEUE_POINTS = 200;

export const calculateDistanceKm = (a, b) => {
  if (!a || !b) return 0;
  const lat1Num = Number(a.latitude);
  const lng1Num = Number(a.longitude);
  const lat2Num = Number(b.latitude);
  const lng2Num = Number(b.longitude);
  if (
    !Number.isFinite(lat1Num) ||
    !Number.isFinite(lng1Num) ||
    !Number.isFinite(lat2Num) ||
    !Number.isFinite(lng2Num)
  ) {
    return 0;
  }
  const earthRadius = 6371;
  const dLat = (lat2Num - lat1Num) * (Math.PI / 180);
  const dLng = (lng2Num - lng1Num) * (Math.PI / 180);
  const lat1 = lat1Num * (Math.PI / 180);
  const lat2 = lat2Num * (Math.PI / 180);
  const hav =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return earthRadius * (2 * Math.atan2(Math.sqrt(hav), Math.sqrt(1 - hav)));
};

export const positionToPoint = (position) => ({
  latitude: position.coords.latitude,
  longitude: position.coords.longitude,
  accuracy: position.coords.accuracy,
  speed: position.coords.speed,
  heading: position.coords.heading,
  recordedAt: new Date().toISOString(),
});

/**
 * Evaluates whether a GPS fix should be accepted and recorded.
 * Prevents cell-tower jumps while allowing realistic vehicle/indoor fixes.
 */
export const evaluateGpsReading = (
  point,
  lastPoint,
  { nowMs = Date.now(), lastRecordedMs = 0, forceImmediate = false } = {},
) => {
  if (!point || !Number.isFinite(Number(point.latitude)) || !Number.isFinite(Number(point.longitude))) {
    return { accept: false, reason: "invalid_coords", movedKm: 0 };
  }

  const accuracyM = Number(point.accuracy);
  const hasFiniteAccuracy = Number.isFinite(accuracyM) && accuracyM >= 0;
  const elapsedMs = lastRecordedMs ? Math.max(0, nowMs - lastRecordedMs) : Infinity;

  if (!forceImmediate && elapsedMs < LOCATION_INTERVAL_MS) {
    return { accept: false, reason: "throttled", movedKm: 0 };
  }

  if (hasFiniteAccuracy && accuracyM > GPS_FALLBACK_ACCURACY_M) {
    return { accept: false, reason: "poor_accuracy", movedKm: 0 };
  }

  const movedKm = lastPoint ? calculateDistanceKm(lastPoint, point) : 0;

  if (lastPoint && elapsedMs > 0 && Number.isFinite(elapsedMs)) {
    const elapsedHours = elapsedMs / 3600000;
    const impliedSpeedKmh = elapsedHours > 0 ? movedKm / elapsedHours : 0;
    if (movedKm > 0.25 && impliedSpeedKmh > MAX_PLAUSIBLE_SPEED_KMH) {
      return { accept: false, reason: "unrealistic_jump", movedKm };
    }
  }

  if (hasFiniteAccuracy && accuracyM > GPS_PRIMARY_ACCURACY_M) {
    const enoughTimeElapsed = !lastPoint || elapsedMs >= GPS_FALLBACK_MIN_ELAPSED_MS || forceImmediate;
    const meaningfulMove = !lastPoint || movedKm >= 0.03;
    if (!enoughTimeElapsed || !meaningfulMove) {
      return { accept: false, reason: "moderate_accuracy_skipped", movedKm };
    }
  }

  return { accept: true, reason: "ok", movedKm };
};

export const getPendingQueueKey = (tripId) => `hrms_field_pending_points_${tripId}`;

export const readPendingPoints = (tripId, storage = typeof localStorage !== "undefined" ? localStorage : null) => {
  if (!tripId || !storage) return [];
  try {
    const raw = storage.getItem(getPendingQueueKey(tripId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const enqueuePendingPoint = (
  tripId,
  entry,
  storage = typeof localStorage !== "undefined" ? localStorage : null,
) => {
  if (!tripId || !entry || !storage) return [];
  try {
    const existing = readPendingPoints(tripId, storage);
    const next = [...existing, entry].slice(-MAX_OFFLINE_QUEUE_POINTS);
    storage.setItem(getPendingQueueKey(tripId), JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
};

export const clearPendingPoints = (tripId, storage = typeof localStorage !== "undefined" ? localStorage : null) => {
  if (!tripId || !storage) return;
  try {
    storage.removeItem(getPendingQueueKey(tripId));
  } catch {
    // ignore storage errors
  }
};

export const overwritePendingPoints = (
  tripId,
  entries,
  storage = typeof localStorage !== "undefined" ? localStorage : null,
) => {
  if (!tripId || !storage) return;
  try {
    if (!entries || entries.length === 0) {
      storage.removeItem(getPendingQueueKey(tripId));
    } else {
      storage.setItem(getPendingQueueKey(tripId), JSON.stringify(entries.slice(-MAX_OFFLINE_QUEUE_POINTS)));
    }
  } catch {
    // ignore storage errors
  }
};
