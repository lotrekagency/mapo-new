import type { NuxtPage } from "@nuxt/schema";

/**
 * Defaults Mapo gives `@nuxtjs/color-mode`, which Nuxt UI installs: the
 * backoffice starts light, and the mode an editor picks is kept under a key of
 * Mapo's own. The plugin stores `system` on a browser's first visit, so under
 * its default key every browser that opened a Mapo app before would keep
 * following the system. The app's `colorMode` config wins over both.
 */
export const MAPO_COLOR_MODE_DEFAULTS = {
  preference: "light",
  storageKey: "mapo-color-mode",
};

/**
 * Forces one colour mode on every page, nested ones included, through
 * `meta.colorMode`: `@nuxtjs/color-mode` applies it on the server and before
 * the first paint, and ignores the mode stored in the browser.
 * `mapo.uikit.darkMode: false` uses it to keep the backoffice light.
 */
export function forceColorMode(
  pages: NuxtPage[],
  mode: "light" | "dark",
): void {
  for (const page of pages) {
    page.meta = { ...page.meta, colorMode: mode };
    if (page.children) forceColorMode(page.children, mode);
  }
}
