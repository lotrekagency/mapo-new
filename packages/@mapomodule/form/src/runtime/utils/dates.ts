import {
  CalendarDateTime,
  DateFormatter,
  isSameDay,
  parseDate,
  parseDateTime,
  parseTime,
  toCalendarDate,
  toTime,
} from "@internationalized/date";
import type { CalendarDate, Time } from "@internationalized/date";

// Reading and writing the values of the date, time and datetime fields, and
// their `min`, `max` and `granularity` attrs.

// Two-digit day and month and the full year; the locale decides their order
// and the separator. Formatted in UTC, the zone the date is read in below.
const DATE_LABEL: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
};

/**
 * Writes a date the way `locale` does, for a field's label: `04/12/2026` in
 * Italian, `12/04/2026` in English. Only the day counts, read in UTC, so the
 * label never moves to another day in the browser's time zone. A locale that
 * `Intl` rejects falls back to English.
 */
export function formatDateLabel(
  value: CalendarDate | CalendarDateTime,
  locale: string,
): string {
  return dateLabelFormatter(locale).format(value.toDate("UTC"));
}

function dateLabelFormatter(locale: string): DateFormatter {
  try {
    return new DateFormatter(locale, DATE_LABEL);
  } catch {
    // RangeError: not a language tag, such as an i18n code like `zh_hans`.
    return new DateFormatter("en", DATE_LABEL);
  }
}

/** The units a time input shows: hours, hours and minutes, or seconds too. */
export type TimeGranularity = "hour" | "minute" | "second";

/** How a datetime field reads and writes its value: see `DateDescriptor`'s `tz`. */
export type TzMode = "naive" | "utc";

/** A time of day by its units, as `Time` and `CalendarDateTime` hold it. */
export interface TimeUnits {
  hour: number;
  minute: number;
  second: number;
}

/** `attrs.granularity` when the time input knows it; any other value counts as `"minute"`. */
export function timeGranularity(value: unknown): TimeGranularity {
  const isHour = value === "hour";
  if (isHour) return "hour";
  const isSecond = value === "second";
  if (isSecond) return "second";
  return "minute";
}

/** A time at a granularity: the units the input does not show become zero. */
export function atGranularity(
  time: TimeUnits,
  granularity: TimeGranularity,
): TimeUnits {
  const keepsMinutes = granularity !== "hour";
  const keepsSeconds = granularity === "second";
  return {
    hour: time.hour,
    minute: keepsMinutes ? time.minute : 0,
    second: keepsSeconds ? time.second : 0,
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

/** `HH:MM`, with `:SS` at the second: how the time fields write a time. */
export function formatTime(
  time: TimeUnits,
  granularity: TimeGranularity,
): string {
  const hoursAndMinutes = `${pad(time.hour)}:${pad(time.minute)}`;
  const showsSeconds = granularity === "second";
  return showsSeconds
    ? `${hoursAndMinutes}:${pad(time.second)}`
    : hoursAndMinutes;
}

/**
 * The language a time input writes its units in: the app's (`undefined`), or
 * English by the hour. Nuxt UI's time input formats the time with its zone and
 * hides the zone; with the hour alone, most languages then add an hour mark
 * (`h15` in Italian, `15 h` in Spanish) that Node's ICU data and the browsers'
 * do not agree on, so a field rendered on the server would not match the
 * browser's and break on hydration. English writes the bare hour in both.
 */
export function timeInputLocale(
  granularity: TimeGranularity,
): string | undefined {
  const isHour = granularity === "hour";
  return isHour ? "en" : undefined;
}

/**
 * The time a value holds: `HH:MM`, `HH:MM:SS` or `HH:MM:SS.ffffff` (the way
 * Django REST Framework returns a TimeField), or the time part of an ISO
 * datetime, read without its `Z` or UTC offset. `undefined` when there is none.
 */
export function readTime(raw: unknown): Time | undefined {
  const isText = typeof raw === "string";
  if (!isText) return undefined;
  const isEmpty = raw === "";
  if (isEmpty) return undefined;
  // Everything after the `T`, or the whole string when there is none.
  const timePart = raw.slice(raw.indexOf("T") + 1);
  const wallTime = timePart.replace(/(?:Z|[+-]\d{2}:?\d{2})$/, "");
  try {
    return parseTime(wallTime);
  } catch {
    return undefined;
  }
}

/**
 * The day a value holds: `YYYY-MM-DD`, or the date part of an ISO datetime.
 * `undefined` when there is none.
 */
export function readDate(raw: unknown): CalendarDate | undefined {
  const isText = typeof raw === "string";
  if (!isText) return undefined;
  const isEmpty = raw === "";
  if (isEmpty) return undefined;
  try {
    // split() always returns at least one element.
    return parseDate(raw.split("T")[0]!);
  } catch {
    return undefined;
  }
}

/**
 * The date and wall-clock time a datetime value holds. `naive` reads the
 * string as written, without a `Z` or a UTC offset; `utc` reads it as an
 * instant and converts it to the browser's local time. `undefined` when the
 * value is not a datetime.
 */
export function readDateTime(
  raw: unknown,
  tz: TzMode,
): CalendarDateTime | undefined {
  const isText = typeof raw === "string";
  if (!isText) return undefined;
  const isEmpty = raw === "";
  if (isEmpty) return undefined;
  const isUtc = tz === "utc";
  if (isUtc) {
    const instant = new Date(raw);
    const isInvalid = Number.isNaN(instant.getTime());
    if (isInvalid) return undefined;
    return new CalendarDateTime(
      instant.getFullYear(),
      instant.getMonth() + 1,
      instant.getDate(),
      instant.getHours(),
      instant.getMinutes(),
      instant.getSeconds(),
    );
  }
  // Strip any stray Z/offset suffix and the fraction of a second.
  // split() always returns at least one element.
  const wallTime = raw
    .replace(/Z$/, "")
    .replace(/[+-]\d{2}:\d{2}$/, "")
    .split(".")[0]!;
  try {
    return parseDateTime(wallTime);
  } catch {
    return undefined;
  }
}

/**
 * A datetime field's `min` or `max`: the day, and the time on that day when
 * the bound has one. A bound without a time leaves the whole day.
 */
export interface DateTimeBound {
  day: CalendarDate;
  time?: Time;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Reads a datetime field's `min` or `max`: a day (`YYYY-MM-DD`), or a datetime
 * read like the field's value (see {@link readDateTime}). `undefined` when it
 * is neither.
 */
export function readDateTimeBound(
  raw: unknown,
  tz: TzMode,
): DateTimeBound | undefined {
  // `String()` turns anything that is not a string into text that never matches.
  const isDateOnly = DATE_ONLY.test(String(raw));
  if (isDateOnly) {
    // A day is a day in either mode: read as an instant it could move.
    const day = readDate(raw);
    return day ? { day } : undefined;
  }
  const value = readDateTime(raw, tz);
  if (!value) return undefined;
  return { day: toCalendarDate(value), time: toTime(value) };
}

/**
 * The time a bound sets on `day`: its time on the bound's own day, nothing on
 * any other day.
 */
export function timeBoundOn(
  day: CalendarDate | CalendarDateTime | undefined,
  bound: DateTimeBound | undefined,
): Time | undefined {
  const hasDay = day !== undefined;
  const hasBound = bound !== undefined;
  if (!hasDay || !hasBound) return undefined;
  const isBoundDay = isSameDay(day, bound.day);
  return isBoundDay ? bound.time : undefined;
}
