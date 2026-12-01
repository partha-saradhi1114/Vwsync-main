import { describe, it, expect } from "vitest";
import {
  normalizeJoiningDateStr,
  getEmployeeJoiningDateStr,
  getEffectiveEmployeeStartDateStr,
  isDateBeforeJoining,
  isCountedAsPresent,
  resolveEmployeeDayStatus,
  resolveEmployeeLoginStatus,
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
});
