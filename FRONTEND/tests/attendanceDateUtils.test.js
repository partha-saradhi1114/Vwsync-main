import { describe, it, expect } from "vitest";
import {
  normalizeJoiningDateStr,
  getEmployeeJoiningDateStr,
  getEffectiveEmployeeStartDateStr,
  isDateBeforeJoining,
  isCountedAsPresent,
  resolveEmployeeDayStatus,
  resolveEmployeeLoginStatus,
  formatISTDateStr,
  findPreviousMissedPunchOutLog,
  resolveAdminWorkedStatus,
  deriveShiftStartEndFromDailyTimings,
  resolveShiftWindowForDate,
} from "../src/utils/attendanceDateUtils";

describe("attendanceDateUtils", () => {
  describe("normalizeJoiningDateStr", () => {
    it("preserves YYYY-MM-DD and UTC-midnight ISO strings without shifting dates", () => {
      expect(normalizeJoiningDateStr("2026-11-26")).toBe("2026-11-26");
      expect(normalizeJoiningDateStr("2026-11-26T00:00:00.000Z")).toBe("2026-11-26");
      expect(normalizeJoiningDateStr("2026-11-26T00:00:00Z")).toBe("2026-11-26");
    });

    it("normalizes DD/MM/YYYY and DD-MM-YYYY strings", () => {
      expect(normalizeJoiningDateStr("26/11/2026")).toBe("2026-11-26");
      expect(normalizeJoiningDateStr("26-11-2026")).toBe("2026-11-26");
    });

    it("returns null for invalid or empty inputs", () => {
      expect(normalizeJoiningDateStr("")).toBeNull();
      expect(normalizeJoiningDateStr(null)).toBeNull();
      expect(normalizeJoiningDateStr(undefined)).toBeNull();
      expect(normalizeJoiningDateStr("2026-02-30")).toBeNull();
      expect(normalizeJoiningDateStr("not-a-date")).toBeNull();
    });
  });

  describe("getEmployeeJoiningDateStr", () => {
    it("reads joiningDate from current experienceDetails (lastWorkingDate === 'Present')", () => {
      const emp = {
        createdAt: "2026-11-20T10:00:00.000Z",
        experienceDetails: [
          { company: "Prev Corp", joiningDate: "2023-01-01", lastWorkingDate: "2025-12-31" },
          { company: "Current Corp", joiningDate: "2026-11-26", lastWorkingDate: "Present" },
        ],
      };
      expect(getEmployeeJoiningDateStr(emp)).toBe("2026-11-26");
    });

    it("uses top-level joiningDate when experienceDetails has no active entry", () => {
      const emp = {
        joiningDate: "2026-11-26",
        createdAt: "2026-11-20T10:00:00.000Z",
        experienceDetails: [
          { company: "Prev Corp", joiningDate: "2023-01-01", lastWorkingDate: "2025-12-31" },
        ],
      };
      expect(getEmployeeJoiningDateStr(emp)).toBe("2026-11-26");
    });

    it("falls back to createdAt only when explicit joiningDate fields are missing", () => {
      const supportAdmin = {
        createdAt: "2026-11-26T05:00:00.000Z",
      };
      expect(getEmployeeJoiningDateStr(supportAdmin)).toBe("2026-11-26");
    });

    it("returns null for missing or invalid employee object", () => {
      expect(getEmployeeJoiningDateStr(null)).toBeNull();
      expect(getEmployeeJoiningDateStr({})).toBeNull();
    });
  });

  describe("isDateBeforeJoining", () => {
    it("excludes days before joining date and keeps joining date and later days", () => {
      const joiningDate = "2026-11-26";
      expect(isDateBeforeJoining("2026-11-01", joiningDate)).toBe(true);
      expect(isDateBeforeJoining("2026-11-25", joiningDate)).toBe(true);
      expect(isDateBeforeJoining("2026-11-26", joiningDate)).toBe(false);
      expect(isDateBeforeJoining("2026-11-27", joiningDate)).toBe(false);
    });

    it("returns false when joiningDate is null so legacy records are unaffected", () => {
      expect(isDateBeforeJoining("2026-11-01", null)).toBe(false);
    });
  });

  describe("isCountedAsPresent", () => {
    it("counts Full Day, Half Day, and Working.. with punchIn as Present", () => {
      expect(isCountedAsPresent("2026-11-27T04:30:00Z", "Full Day", "COMPLETED")).toBe(true);
      expect(isCountedAsPresent("2026-11-24T04:30:00Z", "Half Day", "COMPLETED")).toBe(true);
      expect(isCountedAsPresent("2026-11-27T04:30:00Z", "Working..", "WORKING")).toBe(true);
    });

    it("does NOT count < 4.5h Absent days or missing punchIn as Present", () => {
      expect(isCountedAsPresent("2026-11-23T09:51:00Z", "Absent", "COMPLETED")).toBe(false);
      expect(isCountedAsPresent("2026-11-23T09:51:00Z", "Absent", "ABSENT")).toBe(false);
      expect(isCountedAsPresent(null, "Absent (Not Logged In)", null)).toBe(false);
    });
  });

  describe("getEffectiveEmployeeStartDateStr", () => {
    it("uses later of joiningDate and createdAt when onboarding occurs after joiningDate", () => {
      const emp = {
        createdAt: "2026-11-10T06:31:35.044Z",
        experienceDetails: [{ joiningDate: "2026-11-05", lastWorkingDate: "Present" }],
      };
      expect(getEffectiveEmployeeStartDateStr(emp)).toBe("2026-11-10");
    });

    it("uses joiningDate when account was created before joiningDate", () => {
      const emp = {
        createdAt: "2026-11-20T10:00:00.000Z",
        experienceDetails: [{ joiningDate: "2026-11-26", lastWorkingDate: "Present" }],
      };
      expect(getEffectiveEmployeeStartDateStr(emp)).toBe("2026-11-26");
    });

    it("falls back cleanly when only one date exists", () => {
      expect(getEffectiveEmployeeStartDateStr({ createdAt: "2026-11-10T06:31:35.044Z" })).toBe("2026-11-10");
      expect(getEffectiveEmployeeStartDateStr({ joiningDate: "2026-11-05" })).toBe("2026-11-05");
      expect(getEffectiveEmployeeStartDateStr(null)).toBeNull();
    });
  });

  describe("resolveEmployeeDayStatus", () => {
    const baseOpts = { fullDayHours: 8, halfDayHours: 4.5 };

    it("does not let stale automatic HALF_DAY override valid Full Day or < 4.5h Absent hours", () => {
      // 9h 06m span with stale HALF_DAY from DB
      const fullRec = {
        punchIn: "2026-11-11T04:20:00.000Z",
        punchOut: "2026-11-11T13:26:00.000Z",
        workedStatus: "HALF_DAY",
      };
      expect(resolveEmployeeDayStatus(fullRec, baseOpts)).toBe("Full Day");

      // 3h 47m (< 4.5h) with stale quarterDay HALF_DAY in DB -> Absent
      const shortRec = {
        punchIn: "2026-11-23T09:51:00.000Z",
        punchOut: "2026-11-23T13:38:33.000Z",
        workedStatus: "HALF_DAY",
      };
      expect(resolveEmployeeDayStatus(shortRec, baseOpts)).toBe("Absent");

      // 7h 13m span -> Half Day
      const halfRec = {
        punchIn: "2026-11-24T04:36:00.000Z",
        punchOut: "2026-11-24T11:49:00.000Z",
        workedStatus: "HALF_DAY",
      };
      expect(resolveEmployeeDayStatus(halfRec, baseOpts)).toBe("Half Day");
    });

    it("honors explicit admin full-day approvals and admin corrections", () => {
      const approvedFullDay = {
        punchIn: "2026-11-21T04:36:00.000Z",
        punchOut: "2026-11-21T11:33:00.000Z",
        workedStatus: "FULL_DAY",
        fullDayRequest: { hasRequest: true, status: "APPROVED" },
      };
      expect(resolveEmployeeDayStatus(approvedFullDay, baseOpts)).toBe("Full Day");

      const adminCorrected = {
        punchIn: "2026-11-23T04:30:00.000Z",
        punchOut: "2026-11-23T09:30:00.000Z",
        workedStatus: "FULL_DAY",
        isAdminCorrected: true,
      };
      expect(resolveEmployeeDayStatus(adminCorrected, baseOpts)).toBe("Full Day");
    });

    it("handles Working, Not Joined, Leave, Holiday, Week Off, Upcoming, and Absent consistently", () => {
      expect(resolveEmployeeDayStatus({ punchIn: "2026-12-01T04:30:00.000Z" }, { ...baseOpts, isToday: true })).toBe("Working");
      expect(resolveEmployeeDayStatus(null, { ...baseOpts, isBeforeStart: true })).toBe("Not Joined");
      expect(resolveEmployeeDayStatus(null, { ...baseOpts, isLeave: true })).toBe("Leave");
      expect(resolveEmployeeDayStatus(null, { ...baseOpts, isHoliday: true })).toBe("Holiday");
      expect(resolveEmployeeDayStatus(null, { ...baseOpts, isWeekOff: true })).toBe("Week Off");
      expect(resolveEmployeeDayStatus(null, { ...baseOpts, isFuture: true })).toBe("Upcoming");
      expect(resolveEmployeeDayStatus(null, baseOpts)).toBe("Absent");
    });
  });

  describe("resolveEmployeeLoginStatus", () => {
    const shift10amZeroGrace = {
      shiftStartTime: "10:00:00",
      lateGracePeriod: 0,
      timezone: "Asia/Kolkata",
    };

    it("evaluates shift start time before stale DB LATE status (e.g. Nov 11 09:50 IST on 10:00 shift)", () => {
      expect(
        resolveEmployeeLoginStatus("2026-11-11T04:20:56.678Z", shift10amZeroGrace, "LATE")
      ).toBe("ON_TIME");
      expect(
        resolveEmployeeLoginStatus("2026-11-19T04:30:58.796Z", shift10amZeroGrace, "LATE")
      ).toBe("ON_TIME");
    });

    it("respects 0-minute lateGracePeriod rather than treating 0 as 15", () => {
      // 10:01 AM IST -> LATE when grace is 0
      expect(
        resolveEmployeeLoginStatus("2026-11-13T04:31:58.424Z", shift10amZeroGrace, "ON_TIME")
      ).toBe("LATE");
      // 10:15 AM IST -> ON_TIME when grace is default/15
      expect(
        resolveEmployeeLoginStatus("2026-11-13T04:45:00.000Z", { shiftStartTime: "10:00", timezone: "Asia/Kolkata" }, "LATE")
      ).toBe("ON_TIME");
    });

    it("falls back cleanly when shift timings or punchIn are missing", () => {
      expect(resolveEmployeeLoginStatus(null, shift10amZeroGrace, "LATE")).toBe("--");
      expect(resolveEmployeeLoginStatus("2026-11-11T04:20:56.678Z", null, "LATE")).toBe("LATE");
      expect(resolveEmployeeLoginStatus("2026-11-11T04:20:56.678Z", null, "NOT_APPLICABLE")).toBe("ON_TIME");
    });
  });

  describe("formatISTDateStr", () => {
    it("formats UTC late-night timestamps into the next IST calendar date", () => {
      // 2026-12-06T20:00:00Z is 2026-12-07 01:30 AM IST
      expect(formatISTDateStr(new Date("2026-12-06T20:00:00.000Z"))).toBe("2026-12-07");
    });
  });

  describe("findPreviousMissedPunchOutLog", () => {
    // Monday Dec 7, 2026 (04:30 AM IST = Dec 6 23:00Z)
    const mondayMorningIST = new Date("2026-12-06T23:00:00.000Z");

    it("detects Saturday missed punch-out on Monday when Sunday is a Week Off", () => {
      const attendance = [
        { date: "2026-12-05", punchIn: "2026-12-05T04:30:00.000Z", punchOut: null },
      ];
      const missed = findPreviousMissedPunchOutLog(attendance, {
        weeklyOffDays: [0],
        referenceDate: mondayMorningIST,
      });
      expect(missed?.date).toBe("2026-12-05");
    });

    it("skips consecutive Week Off + Holiday / Approved Leave gaps to catch earlier missed punch-out", () => {
      const attendance = [
        { date: "2026-12-04", punchIn: "2026-12-04T04:30:00.000Z", punchOut: null },
      ];
      // Sat Dec 5 = Holiday, Sun Dec 6 = Week Off
      const missed = findPreviousMissedPunchOutLog(attendance, {
        weeklyOffDays: [0],
        holidays: [{ startDate: "2026-12-05", endDate: "2026-12-05" }],
        referenceDate: mondayMorningIST,
      });
      expect(missed?.date).toBe("2026-12-04");
    });

    it("stops at closed Saturday and does NOT resurrect older month-ago unclosed records", () => {
      const attendance = [
        { date: "2026-11-07", punchIn: "2026-11-07T04:34:00.000Z", punchOut: null },
        {
          date: "2026-12-05",
          punchIn: "2026-12-05T04:30:00.000Z",
          punchOut: "2026-12-05T13:30:00.000Z",
        },
      ];
      const missed = findPreviousMissedPunchOutLog(attendance, {
        weeklyOffDays: [0],
        referenceDate: mondayMorningIST,
      });
      expect(missed).toBeNull();
    });

    it("stops when previous working day was a plain absent day (no log, not weekoff/holiday/leave)", () => {
      const attendance = [
        { date: "2026-12-04", punchIn: "2026-12-04T04:30:00.000Z", punchOut: null },
      ];
      // Sat Dec 5 had no log and wasn't weekoff/holiday/leave
      const missed = findPreviousMissedPunchOutLog(attendance, {
        weeklyOffDays: [0],
        referenceDate: mondayMorningIST,
      });
      expect(missed).toBeNull();
    });
  });

  describe("resolveAdminWorkedStatus", () => {
    const refToday = new Date("2026-12-04T06:00:00.000Z"); // 2026-12-04 IST

    it("returns 'Missed Punch Out' for past dates missing punchOut and 'Working..' only for today", () => {
      expect(
        resolveAdminWorkedStatus("2026-11-07T04:34:00.000Z", null, "WORKING", 9, 4.5, "2026-11-07", refToday)
      ).toBe("Missed Punch Out");
      expect(
        resolveAdminWorkedStatus("2026-12-04T04:30:00.000Z", null, "WORKING", 9, 4.5, "2026-12-04", refToday)
      ).toBe("Working..");
    });
  });

  describe("dailyTimings shift resolution & login status", () => {
    const jayasriShift = {
      shiftStartTime: "09:30:00",
      shiftEndTime: "18:30:00",
      lateGracePeriod: 15,
      weeklyOffDays: [0],
      timezone: "Asia/Kolkata",
      dailyTimings: [
        { day: 0, startTime: "10:00:00", endTime: "18:00:00" },
        { day: 1, startTime: "10:00:00", endTime: "18:00:00" },
        { day: 5, startTime: "10:00:00", endTime: "18:00:00" },
        { day: 6, startTime: "11:00:00", endTime: "17:00:00" },
      ],
    };

    it("evaluates Jayasri's 09:53 AM IST punch-in on Friday 2026-12-04 as ON_TIME using Friday dailyTimings", () => {
      // 2026-12-04T04:23:35.464Z === 09:53:35 AM IST on Friday (day 5)
      expect(
        resolveEmployeeLoginStatus("2026-12-04T04:23:35.464Z", jayasriShift, "LATE")
      ).toBe("ON_TIME");
    });

    it("marks LATE when punching in past the day-specific dailyTimings + grace", () => {
      // 10:20 AM IST = 04:50:00Z on Friday (10:00 + 15m grace = 10:15 cutoff)
      expect(
        resolveEmployeeLoginStatus("2026-12-04T04:50:00.000Z", jayasriShift, "ON_TIME")
      ).toBe("LATE");
    });

    it("resolves per-day startTime/endTime in shift timezone and falls back cleanly for legacy shifts", () => {
      const saturdayWin = resolveShiftWindowForDate(jayasriShift, new Date("2026-12-05T05:00:00.000Z"));
      expect(saturdayWin.weekday).toBe(6);
      expect(saturdayWin.startTime).toBe("11:00:00");
      expect(saturdayWin.endTime).toBe("17:00:00");

      const legacyWin = resolveShiftWindowForDate(
        { shiftStartTime: "09:00", shiftEndTime: "18:00", lateGracePeriod: 10 },
        new Date("2026-12-04T05:00:00.000Z")
      );
      expect(legacyWin.startTime).toBe("09:00");
      expect(legacyWin.endTime).toBe("18:00");
      expect(legacyWin.lateGracePeriod).toBe(10);
    });

    it("derives synced shiftStartTime and shiftEndTime from Monday or first non-weekoff working day", () => {
      const synced = deriveShiftStartEndFromDailyTimings(
        jayasriShift.dailyTimings,
        jayasriShift.weeklyOffDays,
        "09:30:00",
        "18:30:00"
      );
      expect(synced).toEqual({ shiftStartTime: "10:00:00", shiftEndTime: "18:00:00" });

      const emptyDaily = deriveShiftStartEndFromDailyTimings([], [0], "09:00", "18:00");
      expect(emptyDaily).toEqual({ shiftStartTime: "09:00", shiftEndTime: "18:00" });
    });
  });
});
