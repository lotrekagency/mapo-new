/**
 * What Mapo's providers share for the web search of a call: the sites a
 * provider's search tool is told, and what the search did, read from the
 * provider's data as outside data (pages that are `http:` or `https:`,
 * each once, the texts cut). Pure.
 */

import { isRecord } from "../../shared/guards";
import type {
  MapoAiProvider,
  MapoAiProviderSearch,
  MapoAiProviderSearchFound,
  MapoAiSearchResult,
} from "./types";

/** Domains a search tool takes at most, in either list: OpenAI's limit. */
export const MAX_SEARCH_DOMAINS = 100;
/** Pages of a call's search kept at most. */
export const MAX_SEARCH_RESULTS = 50;
/** Queries of a call's search kept at most. */
const MAX_QUERIES = 20;
/** The longest query, title or date kept, in characters. */
const MAX_QUERY = 400;
const MAX_TITLE = 300;
const MAX_DATE = 40;
/** The longest address kept: longer ones are no page to read. */
const MAX_URL = 2048;

/**
 * Whether a provider searches the web: it says so in its capabilities. An
 * app's provider written without them searches nothing.
 */
export function providerSearches(provider: MapoAiProvider): boolean {
  const capabilities: unknown = provider.capabilities;
  return isRecord(capabilities) && capabilities.search === true;
}

/**
 * The sites a call's search is told: only `allowed` when the operator asked
 * for one site, since a provider may not take both lists (Anthropic does
 * not); else `blocked`, the hosts the app keeps out. Each list cut at
 * {@link MAX_SEARCH_DOMAINS}; the gateway drops a kept-out page that comes
 * back anyway.
 */
export function searchDomainsOf(search: MapoAiProviderSearch): {
  allowed?: string[];
  blocked?: string[];
} {
  const allowed = (search.allowedDomains ?? []).slice(0, MAX_SEARCH_DOMAINS);
  if (allowed.length) return { allowed };
  const blocked = (search.blockedDomains ?? []).slice(0, MAX_SEARCH_DOMAINS);
  return blocked.length ? { blocked } : {};
}

/**
 * A page of a search, read from a provider's data: `undefined` when its
 * address is not one of the web.
 */
export function searchResultOf(
  url: unknown,
  title?: unknown,
  date?: unknown,
): MapoAiSearchResult | undefined {
  const address = webAddress(url);
  if (!address) return undefined;
  const name = textOf(title, MAX_TITLE);
  const when = textOf(date, MAX_DATE);
  return {
    url: address,
    ...(name ? { title: name } : {}),
    ...(when ? { date: when } : {}),
  };
}

/**
 * What a call's search did, from what a provider read: the queries each
 * once and cut, the pages each once (an address with or without its `#…`
 * is one page; the first title and date given win), at most
 * {@link MAX_SEARCH_RESULTS}, and the searches as a whole number.
 */
export function searchFoundOf(read: {
  queries: readonly unknown[];
  results: readonly (MapoAiSearchResult | undefined)[];
  searches: number;
}): MapoAiProviderSearchFound {
  const queries: string[] = [];
  for (const one of read.queries) {
    const query = textOf(one, MAX_QUERY);
    if (query && !queries.includes(query)) queries.push(query);
    if (queries.length >= MAX_QUERIES) break;
  }
  const byPage = new Map<string, MapoAiSearchResult>();
  for (const result of read.results) {
    if (!result) continue;
    const key = pageKeyOf(result.url);
    const known = byPage.get(key);
    if (known) {
      byPage.set(key, {
        ...known,
        ...(!known.title && result.title ? { title: result.title } : {}),
        ...(!known.date && result.date ? { date: result.date } : {}),
      });
    } else if (byPage.size < MAX_SEARCH_RESULTS) {
      byPage.set(key, result);
    }
  }
  const searches =
    Number.isInteger(read.searches) && read.searches > 0 ? read.searches : 0;
  return { queries, results: [...byPage.values()], searches };
}

/**
 * An address as the key of its page: without its `#…`, nor the `utm_…`
 * parameters that say where a visit came from, which a provider may add
 * (OpenAI's citations carry `utm_source=openai`); so a page the search
 * returned, cited or named by the model with them is one page. The other
 * parameters are written again as a form writes them, in their order.
 */
export function pageKeyOf(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    const hash = url.indexOf("#");
    return hash >= 0 ? url.slice(0, hash) : url;
  }
  parsed.hash = "";
  const kept = [...parsed.searchParams].filter(
    ([name]) => !name.toLowerCase().startsWith("utm_"),
  );
  parsed.search = new URLSearchParams(kept).toString();
  return parsed.href;
}

/** An `http:` or `https:` address, as the URL parser writes it; `undefined` otherwise. */
function webAddress(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > MAX_URL) return undefined;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return undefined;
  }
  const isWeb = url.protocol === "http:" || url.protocol === "https:";
  const hasCredentials = url.username !== "" || url.password !== "";
  return isWeb && !hasCredentials ? url.href : undefined;
}

/** A text of outside data on one line, cut: `undefined` when there is none. */
function textOf(value: unknown, most: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim().slice(0, most);
  return text || undefined;
}
