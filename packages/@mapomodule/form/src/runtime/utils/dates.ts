import { DateFormatter } from "@internationalized/date";
import type { CalendarDate, CalendarDateTime } from "@internationalized/date";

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
