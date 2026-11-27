/**
 * `search` wired to the app's Nitro server, as `run` is: the user's policy
 * with the admins' settings, the audit in the sealed storage, a limit of
 * its own in this process, and the app's `mapo-ai:source` hooks. The logic
 * lives in `search.ts`, which the tests run without Nitro.
 */

import type { H3Event } from "h3";
import type { MapoAiSearchMode } from "../../shared/gateway";
import type { MapoAiSession } from "../auth/nitro";
import { createRateLimiter } from "../run/limiter";
import { askSourceHooks, mapoAiUserPolicy } from "../run/nitro";
import type { MapoAiPolicy } from "../run/policy";
import { useMapoAiStorage } from "../storage/nitro";
import { searchModeOf } from "./search";
import type { SearchDependencies } from "./search";

/** The counts of the users' calls of `search`, in this process: apart from `run`'s. */
const limiter = createRateLimiter();

/**
 * What `search` needs from the server, for this request and its user.
 * @throws H3Error 503 when the storage is closed: a call that cannot be
 *   audited is not made; or when the admins' keys or settings cannot be read
 */
export async function mapoAiSearchDependencies(
  event: H3Event,
  session: MapoAiSession,
): Promise<SearchDependencies> {
  const audit = useMapoAiStorage(event).store("audit");
  return {
    policy: await mapoAiUserPolicy(event, session.user),
    audit,
    limiter,
    touchUpSource: (facts) => askSourceHooks(event, facts),
  };
}

/** Where the search is on for a user's policy, as `status` says it. */
export function mapoAiSearchMode(
  policy: MapoAiPolicy,
): MapoAiSearchMode | undefined {
  return searchModeOf(policy.options);
}
