import { defineEventHandler, isError, setResponseHeader } from "h3";
import type { MapoAiSearchResponse } from "../../shared/gateway";
import { isRecord } from "../../shared/guards";
import { requireMapoAiSession } from "../auth/nitro";
import { clientGone } from "../gone";
import { mapoAiSearchDependencies } from "../search/nitro";
import { readSearchRequest } from "../search/request";
import { searchMapoAi } from "../search/search";

/**
 * `POST /_mapo/ai/search`: finds the pages of a record on the web, with
 * the web search of a provider that has one. The page sends the record's
 * entity, described as for `run`, the form's values, the operator's hint
 * and, optionally, one site; the gateway sends the provider the values of
 * the fields the AI may see, as the app's `mapo-ai:source` hooks leave
 * them, and the fields still empty. It answers the pages the model
 * proposes, each one the search returned, with why, and the queries it
 * searched with; or the model's refusal.
 *
 * The gateway reads no page and writes nothing: the operator picks pages,
 * which the page reads as links. Off unless the app turns it on
 * (`mapo.ai.search`). A page that goes away closes the request, and the
 * provider's call stops.
 */
export default defineEventHandler(
  async (event): Promise<MapoAiSearchResponse> => {
    setResponseHeader(event, "cache-control", "no-store");
    const gone = clientGone(event);
    try {
      const session = await requireMapoAiSession(event);
      const deps = await mapoAiSearchDependencies(event, session);
      const request = await readSearchRequest(
        event,
        deps.policy.options.limits,
      );
      return await searchMapoAi(session, request, deps, {
        signal: gone.signal,
      });
    } catch (error) {
      // 429 and a busy provider say when to try again.
      const data = isError(error) && isRecord(error.data) ? error.data : {};
      const retryAfter = data.retryAfter;
      if (typeof retryAfter === "number") {
        setResponseHeader(event, "retry-after", Math.ceil(retryAfter));
      }
      throw error;
    } finally {
      gone.stop();
    }
  },
);
