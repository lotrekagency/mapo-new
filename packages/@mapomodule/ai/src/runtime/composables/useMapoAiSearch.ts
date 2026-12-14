import { useNuxtApp } from "nuxt/app";
import type {
  MapoAiSearchRequest,
  MapoAiSearchResponse,
} from "../shared/gateway";
import { searchMapoAi } from "../shared/search";
import { gatewayPoster } from "./poster";

/** What `useMapoAiSearch()` gives a page. */
export interface MapoAiSearch {
  /**
   * Asks the gateway's `search` for the pages of a record on the web: the
   * model of a provider that searches proposes pages, each one its search
   * returned, with why. Nothing is read or written: read the pages the
   * operator picks with `useMapoAiRead().readLink()`. Build the request of
   * a form with `mapoAiSearchRequest()`.
   * @throws The error of the call (403 when the search is off, with
   *   `data.reason` `search-off`, or the provider does not search,
   *   `no-search`; 422 with nothing to search for; 429 past
   *   `mapo.ai.limits.findsPerUserPerMinute`), or `MapoAiSearchAnswerError`
   *   for an answer that cannot be read.
   */
  find(
    request: MapoAiSearchRequest,
    options?: { signal?: AbortSignal },
  ): Promise<MapoAiSearchResponse>;
}

/**
 * Finds the pages of a record on the web through the AI gateway, for a
 * page that offers the web search itself: off unless the app turns it on
 * (`mapo.ai.search`), and `status.search` says where. Magic Fill offers it
 * already, as Find in its panel.
 *
 * @example
 * const { find } = useMapoAiSearch();
 * const answer = await find(
 *   mapoAiSearchRequest({ fields, schema, record: model.value, entity: { label: "Event", model: "event" } }),
 * );
 * if (answer.status === "found") pages.value = answer.pages;
 */
export function useMapoAiSearch(): MapoAiSearch {
  const post = gatewayPoster(useNuxtApp());
  return {
    find: (request, options) => searchMapoAi(request, { post }, options),
  };
}
