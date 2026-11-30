/**
 * Where the web search is on, and what a provider's search is told and
 * returns: shared by `search`, which finds a record's pages, and `run`,
 * whose `write` may search in its call. Its dependencies are passed in.
 */

import type {
  MapoAiSearchMode,
  MapoAiSearchPage,
  MapoAiUsage,
} from "../../shared/gateway";
import { MAPO_AI_MAX_SEARCH_PAGES } from "../../shared/gateway";
import { linksAreOn } from "../links/link";
import { refusalOf } from "../links/rules";
import type { MapoAiLinkRules } from "../links/rules";
import { MAX_SEARCH_DOMAINS, pageKeyOf } from "../providers/search";
import type { MapoAiProviderSearchFound } from "../providers/types";
import type { MapoAiRunOptions } from "../run/options";

/**
 * Where the search is on, from the options with the admins' settings:
 * `undefined` when the app or the admins leave it off, links are off (the
 * pages could not be read), or the limits allow no search.
 */
export function searchModeOf(
  options: MapoAiRunOptions,
): MapoAiSearchMode | undefined {
  if (options.search === false) return undefined;
  if (!linksAreOn(options)) return undefined;
  const { searchesPerCall, findsPerUserPerMinute, pagesPerFind } =
    options.limits;
  const isCapped =
    searchesPerCall <= 0 || findsPerUserPerMinute <= 0 || pagesPerFind <= 0;
  if (isCapped) return undefined;
  return options.search === "pages" ? "pages" : "all";
}

/**
 * The hosts the app keeps out, as a provider's search takes them: host
 * names, a pattern of subdomains as its domain (which also keeps the
 * domain out), never one with a port, an address or `*`; the pages of any
 * other are dropped all the same when they come back.
 */
export function keptOutDomains(rules: MapoAiLinkRules): string[] {
  const domains = new Set<string>();
  for (const pattern of rules.deny) {
    const isName =
      pattern.host !== "*" &&
      pattern.port === undefined &&
      pattern.host.includes(".") &&
      !pattern.host.startsWith("[") &&
      !/^[\d.]+$/.test(pattern.host);
    if (isName) domains.add(pattern.host);
    if (domains.size >= MAX_SEARCH_DOMAINS) break;
  }
  return [...domains];
}

/** The usage with the searches the provider's search counted, when the usage has fewer. */
export function withSearches(
  usage: MapoAiUsage,
  found: MapoAiProviderSearchFound | undefined,
): MapoAiUsage {
  const counted = found?.searches ?? 0;
  return counted > (usage.searches ?? 0)
    ? { ...usage, searches: counted }
    : usage;
}

/**
 * The pages a provider's search returned that the link reader would read
 * (not kept out, a web port, no credentials), each once, in its order, at
 * most {@link MAPO_AI_MAX_SEARCH_PAGES}: the sources of a text written
 * with a search, which no model judged.
 */
export function readablePages(
  found: MapoAiProviderSearchFound | undefined,
  rules: MapoAiLinkRules,
): MapoAiSearchPage[] {
  const pages = new Map<string, MapoAiSearchPage>();
  for (const result of found?.results ?? []) {
    if (pages.size >= MAPO_AI_MAX_SEARCH_PAGES) break;
    const isReadable = refusalOf(new URL(result.url), rules) === undefined;
    const key = pageKeyOf(result.url);
    if (isReadable && !pages.has(key)) pages.set(key, { ...result });
  }
  return [...pages.values()];
}
