import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The form renders in light and dark mode: its colours come from Nuxt UI's
// semantic tokens (`bg-default`, `text-muted`, `border-default`, `text-error`,
// …), which switch with the mode. A fixed palette class (`bg-white`,
// `text-gray-700`, `bg-primary-50`) keeps its light colour in dark mode, and a
// `dark:` twin is what a token makes unnecessary.

const componentsDir = fileURLToPath(
  new URL("../runtime/components", import.meta.url),
);

const utilities =
  "bg|text|border|ring|ring-offset|outline|divide|from|via|to|fill|stroke|placeholder|decoration|caret|accent";
const palettes =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|primary|secondary|success|info|warning|error";
const fixedColour = new RegExp(
  `(?<![\\w-])(?:[a-z-]+:)*(?:${utilities})-(?:(?:white|black)|(?:${palettes})-\\d{2,3})(?:/\\d+)?(?![\\w-])` +
    `|(?<![\\w-])dark:[\\w/[\\]-]+`,
  "g",
);

const vueFiles = (readdirSync(componentsDir, { recursive: true }) as string[])
  .filter((file) => file.endsWith(".vue"))
  .sort();

describe("form components colour through theme tokens", () => {
  it("finds the components", () => {
    expect(vueFiles.length).toBeGreaterThan(10);
  });

  it.each(vueFiles)("%s uses no fixed palette class", (file) => {
    const source = readFileSync(join(componentsDir, file), "utf8");
    expect(source.match(fixedColour) ?? []).toEqual([]);
  });
});
