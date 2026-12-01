import { describe, expect, it } from "vitest";
import type { NuxtPage } from "@nuxt/schema";

import { MAPO_COLOR_MODE_DEFAULTS, forceColorMode } from "../colorMode";

describe("forceColorMode", () => {
  it("forces the mode on every page, nested ones included", () => {
    const pages: NuxtPage[] = [
      { path: "/", meta: { layout: "mapo-default" } },
      {
        path: "/articles",
        children: [
          { path: ":id" },
          { path: "new", meta: { colorMode: "dark" } },
        ],
      },
    ];

    forceColorMode(pages, "light");

    expect(pages[0]!.meta).toEqual({
      layout: "mapo-default",
      colorMode: "light",
    });
    expect(pages[1]!.meta).toEqual({ colorMode: "light" });
    expect(pages[1]!.children!.map((page) => page.meta)).toEqual([
      { colorMode: "light" },
      { colorMode: "light" },
    ]);
  });
});

describe("MAPO_COLOR_MODE_DEFAULTS", () => {
  it("starts light, under a key of Mapo's own", () => {
    expect(MAPO_COLOR_MODE_DEFAULTS).toEqual({
      preference: "light",
      storageKey: "mapo-color-mode",
    });
  });
});
