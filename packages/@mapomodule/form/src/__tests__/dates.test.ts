import { describe, expect, it } from "vitest";
import { CalendarDate, CalendarDateTime } from "@internationalized/date";

import { formatDateLabel } from "../runtime/utils/dates.js";

// The date in the label of the date and datetime fields: written the way the
// active language does, on the stored day whatever the time zone.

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
