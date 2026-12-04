/**
 * Shared shift timing resolution helpers for backend routes and services.
 */

export const syncShiftStartEndFromDailyTimings = (data) => {
  if (!data || !Array.isArray(data.dailyTimings) || data.dailyTimings.length === 0) {
    return data;
  }

  const weeklyOffSet = new Set(
    Array.isArray(data.weeklyOffDays) ? data.weeklyOffDays.map(Number) : []
  );
  const validEntries = data.dailyTimings.filter(
    (entry) => entry && typeof entry.startTime === "string" && entry.startTime.includes(":")
  );
  if (validEntries.length === 0) return data;

  const preferred =
    validEntries.find((entry) => Number(entry.day) === 1 && !weeklyOffSet.has(1)) ||
    validEntries.find((entry) => !weeklyOffSet.has(Number(entry.day))) ||
    validEntries[0];

  return {
    ...data,
    shiftStartTime: preferred.startTime || data.shiftStartTime,
    shiftEndTime: preferred.endTime || data.shiftEndTime,
  };
};

const resolveWeekdayIndex = (dateInput = new Date(), timeZone = "Asia/Kolkata") => {
  if (typeof dateInput === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    const midday = new Date(`${dateInput.trim()}T12:00:00Z`);
    return Number.isNaN(midday.getTime()) ? null : midday.getUTCDay();
  }
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  const dateStr = date.toLocaleDateString("en-CA", { timeZone });
  const midday = new Date(`${dateStr}T12:00:00Z`);
  return Number.isNaN(midday.getTime()) ? null : midday.getUTCDay();
};

export const resolveShiftTimingsForDate = (shift, dateInput = new Date()) => {
  const timezone = (shift && shift.timezone) || "Asia/Kolkata";
  const weekday = resolveWeekdayIndex(dateInput, timezone);
  const dailyList = Array.isArray(shift?.dailyTimings) ? shift.dailyTimings : [];
  const dayEntry =
    weekday !== null ? dailyList.find((d) => d && Number(d.day) === weekday) : null;

  const shiftStartTime =
    dayEntry && typeof dayEntry.startTime === "string" && dayEntry.startTime.includes(":")
      ? dayEntry.startTime
      : shift?.shiftStartTime || "09:30";

  const shiftEndTime =
    dayEntry && typeof dayEntry.endTime === "string" && dayEntry.endTime.includes(":")
      ? dayEntry.endTime
      : shift?.shiftEndTime || "18:30";

  const rawGrace = shift?.lateGracePeriod;
  const parsedGrace =
    rawGrace !== undefined && rawGrace !== null && !Number.isNaN(Number(rawGrace))
      ? Number(rawGrace)
      : 15;

  return {
    shiftStartTime,
    shiftEndTime,
    lateGracePeriod: parsedGrace,
    timezone,
    weekday,
  };
};
