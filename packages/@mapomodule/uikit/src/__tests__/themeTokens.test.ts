import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The shell renders in light and dark mode: its colours come from Nuxt UI's
// semantic tokens (`bg-default`, `text-muted`, `border-default`, `text-error`,
// …), which switch with the mode. A fixed palette class (`bg-white`,
// `text-gray-700`, `text-primary-600`) keeps its light colour in dark mode,
// and a `dark:` twin is what a token makes unnecessary.

const runtimeDir = fileURLToPath(new URL("../runtime", import.meta.url));
const folders = ["components", "layouts", "pages"];

// Colours that must not follow the mode, by file.
const modeIndependent: Record<string, string[]> = {
  // Captions and buttons over a media preview: the image does not change.
  "components/MapoMediaGallery.vue": [
    "bg-black/50",
    "bg-black/60",
    "text-white",
    "text-white/60",
  ],
  // The toggle renders both icons and the mode's class on <html> shows one.
  "components/MapoThemeToggle.vue": ["dark:inline-block", "dark:hidden"],
  // Light and shade over the `bg-primary` login panel.
  "components/MapoLogin.vue": [
    "bg-white/5",
    "bg-white/10",
    "bg-white/20",
    "bg-black/15",
    "ring-white/20",
    "ring-white/30",
  ],
};

const utilities =
  "bg|text|border|ring|ring-offset|outline|divide|from|via|to|fill|stroke|placeholder|decoration|caret|accent";
const palettes =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|primary|secondary|success|info|warning|error";
const fixedColour = new RegExp(
  `(?<![\\w-])(?:[a-z-]+:)*(?:${utilities})-(?:(?:white|black)|(?:${palettes})-\\d{2,3})(?:/\\d+)?(?![\\w-])` +
    `|(?<![\\w-])dark:[\\w/[\\]-]+`,
  "g",
);

const vueFiles = folders
  .flatMap((folder) =>
    (readdirSync(join(runtimeDir, folder), { recursive: true }) as string[])
      .filter((file) => file.endsWith(".vue"))
      .map((file) => `${folder}/${file}`),
  )
  .sort();

describe("uikit components colour through theme tokens", () => {
  it("finds the components", () => {
    expect(vueFiles.length).toBeGreaterThan(30);
  });

  it.each(vueFiles)("%s uses no fixed palette class", (file) => {
    const source = readFileSync(join(runtimeDir, file), "utf8");
    const allowed = new Set(modeIndependent[file] ?? []);
    const fixed = (source.match(fixedColour) ?? []).filter(
      (match) => !allowed.has(match),
    );
    expect(fixed).toEqual([]);
  });
});
