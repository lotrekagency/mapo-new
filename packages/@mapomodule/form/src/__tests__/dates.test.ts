import { describe, expect, it } from "vitest";
import { CalendarDate, CalendarDateTime, Time } from "@internationalized/date";

import {
  atGranularity,
  formatDateLabel,
  formatTime,
  readDate,
  readDateTime,
  readDateTimeBound,
  readTime,
  timeBoundOn,
  timeGranularity,
  timeInputLocale,
} from "../runtime/utils/dates.js";

// How the date, time and datetime fields read and write their values and their
// `min`, `max` and `granularity` attrs.

describe("formatDateLabel", () => {
  const date = new CalendarDate(2026, 12, 4);

  it("puts the day first in Italian and the month first in English", () => {
    expect(formatDateLabel(date, "it")).toBe("04/12/2026");
    expect(formatDateLabel(date, "en")).toBe("12/04/2026");
  });

  it("follows a regional locale", () => {
    expect(formatDateLabel(date, "en-GB")).toBe("04/12/2026");
  });

  it("keeps the day of a datetime near midnight", () => {
    expect(
      formatDateLabel(new CalendarDateTime(2026, 12, 4, 0, 15), "it"),
    ).toBe("04/12/2026");
    expect(
      formatDateLabel(new CalendarDateTime(2026, 12, 4, 23, 45), "it"),
    ).toBe("04/12/2026");
  });

  it("falls back to English for a locale Intl rejects", () => {
    expect(formatDateLabel(date, "zh_hans")).toBe("12/04/2026");
    expect(formatDateLabel(date, "")).toBe("12/04/2026");
  });
});

describe("timeGranularity", () => {
  it.each(["hour", "minute", "second"])("keeps %j", (value) => {
    expect(timeGranularity(value)).toBe(value);
  });

  it.each([undefined, "", "day", "minutes", 60])(
    "counts %j as minute",
    (value) => {
      expect(timeGranularity(value)).toBe("minute");
    },
  );
});

describe("formatTime and atGranularity", () => {
  const time = { hour: 9, minute: 5, second: 30 };

  it("writes HH:MM at the minute and HH:MM:SS at the second", () => {
    expect(formatTime(time, "minute")).toBe("09:05");
    expect(formatTime(time, "second")).toBe("09:05:30");
  });

  it("zeroes the units the input does not show", () => {
    expect(atGranularity(time, "hour")).toEqual({
      hour: 9,
      minute: 0,
      second: 0,
    });
    expect(atGranularity(time, "minute")).toEqual({
      hour: 9,
      minute: 5,
      second: 0,
    });
    expect(atGranularity(time, "second")).toEqual(time);
    expect(formatTime(atGranularity(time, "hour"), "hour")).toBe("09:00");
  });
});

describe("timeInputLocale", () => {
  it("writes the hour alone in English and the other units in the app's language", () => {
    expect(timeInputLocale("hour")).toBe("en");
    expect(timeInputLocale("minute")).toBeUndefined();
    expect(timeInputLocale("second")).toBeUndefined();
  });
});

describe("readTime", () => {
  it.each([
    ["09:05", 9, 5, 0],
    ["09:05:30", 9, 5, 30],
    ["09:05:30.123456", 9, 5, 30],
    ["2026-12-04T09:05:30+01:00", 9, 5, 30],
  ])("reads %s", (raw, hour, minute, second) => {
    expect(readTime(raw)).toMatchObject({ hour, minute, second });
  });

  it.each([undefined, null, "", "soon", 905])("reads nothing in %j", (raw) => {
    expect(readTime(raw)).toBeUndefined();
  });
});

describe("readDate", () => {
  it("reads a day and the day of a datetime", () => {
    expect(readDate("2026-12-04")).toEqual(new CalendarDate(2026, 12, 4));
    expect(readDate("2026-12-04T23:45:00Z")).toEqual(
      new CalendarDate(2026, 12, 4),
    );
  });

  it.each([undefined, null, "", "December", 20261204])(
    "reads nothing in %j",
    (raw) => {
      expect(readDate(raw)).toBeUndefined();
    },
  );
});

describe("readDateTime", () => {
  it("reads the wall time as written in naive mode", () => {
    const expected = new CalendarDateTime(2026, 12, 4, 14, 30, 15);
    expect(readDateTime("2026-12-04T14:30:15", "naive")).toEqual(expected);
    expect(readDateTime("2026-12-04T14:30:15.5Z", "naive")).toEqual(expected);
    expect(readDateTime("2026-12-04T14:30:15+01:00", "naive")).toEqual(
      expected,
    );
  });

  it("reads an instant as local time in utc mode", () => {
    const instant = new Date("2026-12-04T13:30:15Z");
    expect(readDateTime(instant.toISOString(), "utc")).toEqual(
      new CalendarDateTime(
        instant.getFullYear(),
        instant.getMonth() + 1,
        instant.getDate(),
        instant.getHours(),
        instant.getMinutes(),
        instant.getSeconds(),
      ),
    );
  });

  it.each([undefined, "", "soon"])("reads nothing in %j", (raw) => {
    expect(readDateTime(raw, "naive")).toBeUndefined();
    expect(readDateTime(raw, "utc")).toBeUndefined();
  });
});

describe("readDateTimeBound", () => {
  it("reads a day as the whole day, in either mode", () => {
    const day = new CalendarDate(2026, 12, 31);
    expect(readDateTimeBound("2026-12-31", "naive")).toEqual({ day });
    expect(readDateTimeBound("2026-12-31", "utc")).toEqual({ day });
  });

  it("reads a datetime as a day and a time", () => {
    expect(readDateTimeBound("2026-12-01T09:00", "naive")).toEqual({
      day: new CalendarDate(2026, 12, 1),
      time: new Time(9, 0),
    });
  });

  it.each([undefined, "", "soon"])("reads nothing in %j", (raw) => {
    expect(readDateTimeBound(raw, "naive")).toBeUndefined();
  });
});

describe("timeBoundOn", () => {
  const bound = { day: new CalendarDate(2026, 12, 1), time: new Time(9, 0) };

  it("bounds the time on the bound's day only", () => {
    expect(
      timeBoundOn(new CalendarDateTime(2026, 12, 1, 10, 0), bound),
    ).toEqual(new Time(9, 0));
    expect(
      timeBoundOn(new CalendarDateTime(2026, 12, 2, 10, 0), bound),
    ).toBeUndefined();
  });

  it("leaves the time free without a day or without a bound time", () => {
    expect(timeBoundOn(undefined, bound)).toBeUndefined();
    expect(
      timeBoundOn(new CalendarDate(2026, 12, 1), { day: bound.day }),
    ).toBeUndefined();
  });
});
