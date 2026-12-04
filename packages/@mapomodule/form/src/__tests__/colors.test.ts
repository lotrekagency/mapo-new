import { describe, expect, it } from "vitest";

import { isWholeHexColor, readHexColor } from "../runtime/utils/colors.js";

// How the color field reads a color and when typed text counts as one.

describe("readHexColor", () => {
  it.each([
    ["#ff0080", "#ff0080"],
    ["#FF0080", "#ff0080"],
    ["ff0080", "#ff0080"],
    ["  #ff0080 ", "#ff0080"],
    ["#f08", "#ff0088"],
    ["F08", "#ff0088"],
  ])("reads %j as %j", (raw, expected) => {
    expect(readHexColor(raw)).toBe(expected);
  });

  it.each(["", "   ", "red", "#ff00", "#ff00800", "#gg0080", "rgb(0, 0, 0)"])(
    "reads nothing in %j",
    (raw) => {
      expect(readHexColor(raw)).toBeNull();
    },
  );

  it.each([null, undefined, 16711808, {}])("reads nothing in %j", (raw) => {
    expect(readHexColor(raw)).toBeNull();
  });
});

describe("isWholeHexColor", () => {
  it("counts six digits, with or without the #", () => {
    expect(isWholeHexColor("#ff0080")).toBe(true);
    expect(isWholeHexColor("FF0080")).toBe(true);
  });

  it("waits for six digits: three are a color only once the input is left", () => {
    expect(isWholeHexColor("#ff0")).toBe(false);
    expect(isWholeHexColor("#ff008")).toBe(false);
    expect(isWholeHexColor("")).toBe(false);
  });
});
