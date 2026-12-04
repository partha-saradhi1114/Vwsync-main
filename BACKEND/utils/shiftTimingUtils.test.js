import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveShiftTimingsForDate,
  syncShiftStartEndFromDailyTimings,
} from "./shiftTimingUtils.js";

test("syncShiftStartEndFromDailyTimings syncs top-level start/end from first working day", () => {
  const input = {
    shiftStartTime: "09:30:00",
    shiftEndTime: "18:30:00",
    weeklyOffDays: [0],
    dailyTimings: [
      { day: 0, startTime: "09:30:00", endTime: "18:30:00" },
      { day: 1, startTime: "10:00:00", endTime: "18:00:00" },
      { day: 5, startTime: "10:00:00", endTime: "18:00:00" },
    ],
  };

  const synced = syncShiftStartEndFromDailyTimings(input);
  assert.equal(synced.shiftStartTime, "10:00:00");
  assert.equal(synced.shiftEndTime, "18:00:00");
});

test("syncShiftStartEndFromDailyTimings preserves explicit top-level timings when dailyTimings absent", () => {
  const supportAdminShift = {
    shiftStartTime: "09:00",
    shiftEndTime: "18:00",
    lateGracePeriod: 15,
  };
  assert.deepEqual(syncShiftStartEndFromDailyTimings(supportAdminShift), supportAdminShift);
});

test("resolveShiftTimingsForDate uses Friday dailyTimings over stale top-level shiftStartTime", () => {
  const shift = {
    shiftStartTime: "09:30:00",
    shiftEndTime: "18:30:00",
    lateGracePeriod: 15,
    timezone: "Asia/Kolkata",
    dailyTimings: [
      { day: 1, startTime: "10:00:00", endTime: "18:00:00" },
      { day: 5, startTime: "10:00:00", endTime: "18:00:00" },
    ],
  };

  // 2026-12-04T04:23:35.464Z === 09:53:35 AM IST on Friday (day 5)
  const friday = resolveShiftTimingsForDate(shift, new Date("2026-12-04T04:23:35.464Z"));
  assert.equal(friday.weekday, 5);
  assert.equal(friday.shiftStartTime, "10:00:00");
  assert.equal(friday.shiftEndTime, "18:00:00");
  assert.equal(friday.lateGracePeriod, 15);

  const byDateStr = resolveShiftTimingsForDate(shift, "2026-12-04");
  assert.equal(byDateStr.weekday, 5);
  assert.equal(byDateStr.shiftStartTime, "10:00:00");
});
