import { describe, expect, it } from "vitest";

import {
  pageSizeChoices,
  pageSizeFromQuery,
  queryWithPageSize,
} from "../runtime/utils/mediaPageSize";

describe("pageSizeChoices", () => {
  it("adds the default when missing and sorts the sizes", () => {
    expect(pageSizeChoices([100, 20, 50], 30)).toEqual([20, 30, 50, 100]);
  });

  it("lists a size once", () => {
    expect(pageSizeChoices([20, 50, 20], 20)).toEqual([20, 50]);
  });
});

describe("pageSizeFromQuery", () => {
  const choices = [20, 50, 100];

  it("takes an offered size from the URL", () => {
    expect(pageSizeFromQuery("50", choices, 20)).toBe(50);
  });

  // A size typed in the address bar cannot load more than the select offers.
  it("falls back for a size the library does not offer", () => {
    expect(pageSizeFromQuery("5000", choices, 20)).toBe(20);
    expect(pageSizeFromQuery("all", choices, 20)).toBe(20);
    expect(pageSizeFromQuery(undefined, choices, 20)).toBe(20);
  });
});

describe("queryWithPageSize", () => {
  it("writes a size that is not the default, keeping the rest", () => {
    expect(queryWithPageSize({ lang: "it" }, 50, 20)).toEqual({
      lang: "it",
      page_size: "50",
    });
  });

  it("drops the size when it is the default", () => {
    expect(queryWithPageSize({ lang: "it", page_size: "50" }, 20, 20)).toEqual({
      lang: "it",
    });
  });
});
