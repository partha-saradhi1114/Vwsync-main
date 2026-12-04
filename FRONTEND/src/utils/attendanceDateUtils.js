/**
 * Utilities for normalizing employee joining dates and checking whether
 * a given YYYY-MM-DD calendar date precedes an employee's joining date.
 */

const formatLocalYYYYMMDD = (date) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const isValidCalendarParts = (yearStr, monthStr, dayStr) => {
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
};

/**
 * Normalizes a date string or Date instance to "YYYY-MM-DD".
 * Preserves date-only strings and UTC-midnight ISO strings without timezone shift.
 */
export const normalizeJoiningDateStr = (rawDate) => {
  if (!rawDate) return null;

  if (rawDate instanceof Date) {
    return formatLocalYYYYMMDD(rawDate);
  }

  if (typeof rawDate !== "string") return null;
  const trimmed = rawDate.trim();
  if (!trimmed) return null;

  // Date-only ("2026-11-26") or UTC-midnight ISO ("2026-11-26T00:00:00.000Z")
  const isoDateMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00(?:\.0+)?Z?$)/i
  );
  if (isoDateMatch) {
    const [, year, month, day] = isoDateMatch;
    return isValidCalendarParts(year, month, day) ? `${year}-${month}-${day}` : null;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    return isValidCalendarParts(year, month, day) ? `${year}-${month}-${day}` : null;
  }

  const parsed = new Date(trimmed);
  return formatLocalYYYYMMDD(parsed);
};

/**
 * Extracts the active joining date ("YYYY-MM-DD") from an employee or support-admin record.
 * Prioritizes explicit joining date fields over account createdAt.
 */
export const getEmployeeJoiningDateStr = (employee) => {
  if (!employee || typeof employee !== "object") return null;

  let currentExpJoiningDate = null;
  if (Array.isArray(employee.experienceDetails) && employee.experienceDetails.length > 0) {
    for (let i = employee.experienceDetails.length - 1; i >= 0; i--) {
      const exp = employee.experienceDetails[i];
      if (!exp) continue;
      const lastWorking = typeof exp.lastWorkingDate === "string"
        ? exp.lastWorkingDate.trim().toLowerCase()
        : exp.lastWorkingDate;
      if ((lastWorking === "present" || !lastWorking) && exp.joiningDate) {
        currentExpJoiningDate = exp.joiningDate;
        break;
      }
    }
  }

  const candidates = [
    currentExpJoiningDate,
    employee.joiningDate,
    employee.joining_date,
    employee.createdAt,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeJoiningDateStr(candidate);
    if (normalized) return normalized;
  }

  return null;
};

/**
 * Returns true when dateStr ("YYYY-MM-DD") is strictly earlier than joiningDateStr ("YYYY-MM-DD").
 */
export const isDateBeforeJoining = (dateStr, joiningDateStr) => {
  if (!dateStr || !joiningDateStr) return false;
  return dateStr < joiningDateStr;
};

/**
 * Returns true only when a day has a punch-in and is not classified as Absent
 * (e.g. Full Day, Half Day, or Working..). Prevents < halfDayHours days from
 * being counted as both Present and Absent.
 */
export const isCountedAsPresent = (punchIn, workedStatus, apiStatus) => {
  if (!punchIn) return false;
  const statusUpper = typeof apiStatus === "string" ? apiStatus.toUpperCase() : "";
  if (statusUpper === "ABSENT") return false;
  if (typeof workedStatus === "string" && workedStatus.includes("Absent")) return false;
  return true;
};

/**
 * Returns the effective attendance tracking start date ("YYYY-MM-DD") for an employee
 * on employee-facing pages: the later of joiningDate and account createdAt so days before
 * either joining or account onboarding are not marked absent.
 */
export const getEffectiveEmployeeStartDateStr = (employee) => {
  if (!employee || typeof employee !== "object") return null;
  const joiningDateStr = getEmployeeJoiningDateStr(employee);
  const createdAtStr = normalizeJoiningDateStr(employee.createdAt);

  if (joiningDateStr && createdAtStr) {
    return joiningDateStr > createdAtStr ? joiningDateStr : createdAtStr;
  }
  return joiningDateStr || createdAtStr || null;
};

const mapExplicitWorkedStatus = (rawWorkedStatus) => {
  if (typeof rawWorkedStatus !== "string") return null;
  const normalized = rawWorkedStatus.trim().toUpperCase().replace(/\s+/g, "_");
  if (normalized === "FULL_DAY") return "Full Day";
  if (normalized === "HALF_DAY") return "Half Day";
  if (normalized === "ABSENT" || normalized === "QUARTER_DAY") return "Absent";
  return null;
};

/**
 * Single source of truth for employee-side daily attendance status used across
 * summary cards, mini calendar, table rows, and charts.
 */
export const resolveEmployeeDayStatus = (
  record,
  {
    isToday = false,
    fullDayHours = 9,
    halfDayHours = 4.5,
    isLeave = false,
    isHoliday = false,
    isWeekOff = false,
    isFuture = false,
    isBeforeStart = false,
  } = {}
) => {
  if (record && record.punchIn) {
    if (!record.punchOut && isToday) {
      return "Working";
    }

    const isManuallyCorrected = Boolean(
      record.isAdminCorrected ||
      record.statusCorrectionRequest?.status === "APPROVED" ||
      record.statusCorrectionRequest?.status === "Approved"
    );

    if (
      record.fullDayRequest?.status === "APPROVED" ||
      record.fullDayRequest?.status === "Approved"
    ) {
      return "Full Day";
    }

    if (isManuallyCorrected) {
      const explicitStatus = mapExplicitWorkedStatus(record.workedStatus);
      if (explicitStatus) return explicitStatus;
    }

    const start = new Date(record.punchIn);
    const end = record.punchOut ? new Date(record.punchOut) : new Date();
    const workedHours = (end - start) / (1000 * 60 * 60);

    if (workedHours >= fullDayHours) return "Full Day";
    if (workedHours >= halfDayHours) return "Half Day";

    if (isLeave || record.status === "LEAVE") return "Leave";
    if (isHoliday || record.status === "HOLIDAY") return "Holiday";
    if (isWeekOff) return "Week Off";
    return "Absent";
  }

  if (isBeforeStart) return "Not Joined";
  if (isLeave || record?.status === "LEAVE") return "Leave";
  if (isHoliday || record?.status === "HOLIDAY") return "Holiday";
  if (isWeekOff) return "Week Off";
  if (isFuture) return "Upcoming";
  return "Absent";
};

/**
 * Determines employee login status ("ON_TIME", "LATE", or "--") from the active
 * shift start time and grace period (respecting 0-minute grace and shift timezone),
 * falling back to stored apiStatus only when shift timings are unavailable.
 */
/**
 * Derives top-level shiftStartTime and shiftEndTime from dailyTimings so legacy
 * fields stay in sync with per-day Shift Management configuration.
 */
export const deriveShiftStartEndFromDailyTimings = (
  dailyTimings,
  weeklyOffDays = [],
  fallbackStart = "",
  fallbackEnd = ""
) => {
  if (!Array.isArray(dailyTimings) || dailyTimings.length === 0) {
    return { shiftStartTime: fallbackStart, shiftEndTime: fallbackEnd };
  }
  const offSet = new Set(Array.isArray(weeklyOffDays) ? weeklyOffDays.map(Number) : []);
  const validEntries = dailyTimings.filter(
    (entry) => entry && typeof entry.startTime === "string" && entry.startTime.includes(":")
  );
  if (validEntries.length === 0) {
    return { shiftStartTime: fallbackStart, shiftEndTime: fallbackEnd };
  }
  const preferred =
    validEntries.find((entry) => Number(entry.day) === 1 && !offSet.has(1)) ||
    validEntries.find((entry) => !offSet.has(Number(entry.day))) ||
    validEntries[0];
  return {
    shiftStartTime: preferred.startTime || fallbackStart,
    shiftEndTime: preferred.endTime || fallbackEnd,
  };
};

/**
 * Returns the weekday index (0=Sun..6=Sat) of a date in the given IANA timezone.
 */
export const getWeekdayInTimezone = (dateInput = new Date(), timeZone = "Asia/Kolkata") => {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  const dateStr = date.toLocaleDateString("en-CA", { timeZone });
  const midday = new Date(`${dateStr}T12:00:00Z`);
  return Number.isNaN(midday.getTime()) ? null : midday.getUTCDay();
};

/**
 * Resolves effective shift start/end/grace for a specific reference date by
 * checking shiftData.dailyTimings for that day of week before falling back to
 * top-level shiftStartTime / shiftEndTime.
 */
export const resolveShiftWindowForDate = (shiftData, referenceDate = new Date()) => {
  if (!shiftData) return null;
  const timezone = shiftData.timezone || "Asia/Kolkata";
  const weekday = getWeekdayInTimezone(referenceDate || new Date(), timezone);
  const dailyList = Array.isArray(shiftData.dailyTimings) ? shiftData.dailyTimings : [];
  const dayEntry =
    weekday !== null ? dailyList.find((d) => d && Number(d.day) === weekday) : null;

  const startTime =
    dayEntry && typeof dayEntry.startTime === "string" && dayEntry.startTime.includes(":")
      ? dayEntry.startTime
      : shiftData.shiftStartTime || "";
  const endTime =
    dayEntry && typeof dayEntry.endTime === "string" && dayEntry.endTime.includes(":")
      ? dayEntry.endTime
      : shiftData.shiftEndTime || "";

  const parsedGrace =
    shiftData.lateGracePeriod !== undefined && shiftData.lateGracePeriod !== null
      ? Number(shiftData.lateGracePeriod)
      : 15;
  const lateGracePeriod = Number.isNaN(parsedGrace) ? 15 : parsedGrace;

  return {
    startTime,
    endTime,
    lateGracePeriod,
    timezone,
    weekday,
  };
};

export const resolveEmployeeLoginStatus = (punchInTime, shiftData, apiStatus) => {
  if (!punchInTime) return "--";

  const shiftWindow = resolveShiftWindowForDate(shiftData, punchInTime);
  if (shiftWindow && typeof shiftWindow.startTime === "string" && shiftWindow.startTime.includes(":")) {
    try {
      const punchDate = new Date(punchInTime);
      if (!Number.isNaN(punchDate.getTime())) {
        const timeStr = punchDate.toLocaleTimeString("en-US", {
          timeZone: shiftWindow.timezone,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        });
        let [pHour, pMin] = timeStr.split(":").map(Number);
        if (pHour === 24) pHour = 0;
        const punchMinutes = pHour * 60 + pMin;

        const [sHour, sMin] = shiftWindow.startTime.split(":").map(Number);
        if (!Number.isNaN(sHour) && !Number.isNaN(sMin)) {
          const shiftMinutes = sHour * 60 + sMin + shiftWindow.lateGracePeriod;
          return punchMinutes > shiftMinutes ? "LATE" : "ON_TIME";
        }
      }
    } catch (e) {
      console.error("Date calc error", e);
    }
  }

  return apiStatus === "LATE" ? "LATE" : "ON_TIME";
};

/**
 * Formats a Date (or date-like value) into "YYYY-MM-DD" in Asia/Kolkata (IST)
 * to stay aligned with backend attendance date keys.
 */
export const formatISTDateStr = (dateInput = new Date()) => {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
};

const shiftISODateStr = (dateStr, deltaDays) => {
  const probe = new Date(`${dateStr}T12:00:00Z`);
  probe.setUTCDate(probe.getUTCDate() + deltaDays);
  return probe.toISOString().slice(0, 10);
};

const isDateInEntriesRange = (dateStr, entries = [], startKey, endKey, predicate = null) => {
  if (!Array.isArray(entries) || entries.length === 0) return false;
  return entries.some((entry) => {
    if (!entry) return false;
    if (predicate && !predicate(entry)) return false;
    const startStr = normalizeJoiningDateStr(entry[startKey]);
    const endStr = normalizeJoiningDateStr(entry[endKey] || entry[startKey]);
    if (!startStr || !endStr) return false;
    return dateStr >= startStr && dateStr <= endStr;
  });
};

/**
 * Finds the immediate previous working day's attendance log when it is missing
 * a punch-out, walking backward across Week Offs, Holidays, and Approved Leaves
 * without resurrecting older historical gaps once a closed or absent day is hit.
 */
export const findPreviousMissedPunchOutLog = (
  attendanceList,
  {
    weeklyOffDays = [0],
    holidays = [],
    leaves = [],
    referenceDate = new Date(),
    maxLookbackDays = 14,
  } = {}
) => {
  if (!Array.isArray(attendanceList) || attendanceList.length === 0) return null;

  const todayStr = formatISTDateStr(referenceDate);
  if (!todayStr) return null;

  const recordByDate = new Map();
  attendanceList.forEach((rec) => {
    const key = normalizeJoiningDateStr(rec?.date);
    if (key) recordByDate.set(key, rec);
  });

  const safeWeeklyOffs = Array.isArray(weeklyOffDays) ? weeklyOffDays : [0];

  for (let offset = 1; offset <= maxLookbackDays; offset++) {
    const checkDateStr = shiftISODateStr(todayStr, -offset);
    const rec = recordByDate.get(checkDateStr);

    if (rec) {
      return rec.punchIn && !rec.punchOut ? rec : null;
    }

    const dayOfWeek = new Date(`${checkDateStr}T12:00:00Z`).getUTCDay();
    const isWeekOff = safeWeeklyOffs.includes(dayOfWeek);
    const isHoliday = isDateInEntriesRange(checkDateStr, holidays, "startDate", "endDate");
    const isApprovedLeave = isDateInEntriesRange(
      checkDateStr,
      leaves,
      "from",
      "to",
      (l) => l.status === "Approved"
    );

    if (!isWeekOff && !isHoliday && !isApprovedLeave) {
      return null;
    }
  }

  return null;
};

/**
 * Resolves worked status for Admin attendance tables/history, distinguishing
 * today's active shift ("Working..") from past unclosed shifts ("Missed Punch Out").
 */
export const resolveAdminWorkedStatus = (
  punchIn,
  punchOut,
  apiStatus,
  fullDayThreshold,
  halfDayThreshold,
  recordDateStr = null,
  referenceDate = new Date()
) => {
  const statusUpper = (apiStatus || "").toUpperCase();
  if (statusUpper === "LEAVE") return "Leave";
  if (statusUpper === "HOLIDAY") return "Holiday";
  if (statusUpper === "ABSENT" && !punchIn) return "Absent";
  if (punchIn && !punchOut) {
    const normalizedRecordDate = normalizeJoiningDateStr(recordDateStr);
    const todayStr = formatISTDateStr(referenceDate);
    if (normalizedRecordDate && todayStr && normalizedRecordDate < todayStr) {
      return "Missed Punch Out";
    }
    return "Working..";
  }
  if (!punchIn) return "Absent";

  const workedMilliseconds = new Date(punchOut) - new Date(punchIn);
  const workedHours = workedMilliseconds / (1000 * 60 * 60);
  if (workedHours >= fullDayThreshold) return "Full Day";
  if (workedHours >= halfDayThreshold) return "Half Day";
  return "Absent";
};
