/**
 * The media of sources wired to the app's Nitro server: whether they are
 * on, from the runtime config, and their tickets, signed with a key derived
 * from the module's secret for the user of the request. The logic lives in
 * `find.ts` and `ticket.ts`, which the tests run without Nitro.
 */

import type { H3Event } from "h3";
import type {
  MapoAiMediaCandidate,
  MapoAiMediaFound,
} from "../../shared/media";
import type { MapoAiSession } from "../auth/nitro";
import type { MediaDependencies } from "../readers/read";
import { mapoAiRunOptions } from "../run/nitro";
import { canSeal } from "../storage/secret";
import { useMapoAiSecret } from "../storage/nitro";
import { mediaAreOn } from "./options";
import { MEDIA_TICKET_DAYS, issueMediaTicket, mediaTicketKey } from "./ticket";

let warnedNoSecret = false;

/** What `read` and `read/link` need for the media of a source; `undefined` when the app gives none. */
export function mapoAiMediaDependencies(
  event: H3Event,
  session: MapoAiSession,
): MediaDependencies | undefined {
  const options = mapoAiRunOptions(event);
  if (!mediaAreOn(options)) return undefined;
  return {
    perSource: options.limits.mediaPerSource,
    issue: (media, origin) =>
      issueCandidates(event, session.user.id, media, origin),
  };
}

/**
 * The candidates of the media found, each with its ticket, valid seven
 * days; none without a secret to sign them with, and the log says so once.
 */
async function issueCandidates(
  event: H3Event,
  user: string,
  media: (MapoAiMediaFound & { ref: string })[],
  origin: string,
): Promise<MapoAiMediaCandidate[]> {
  const secret = useMapoAiSecret(event);
  if (!canSeal(secret)) {
    if (!warnedNoSecret) {
      warnedNoSecret = true;
      console.warn(
        "[mapo-ai] NUXT_MAPO_AI_SECRET is not usable, so the media of sources get no ticket and are left out.",
      );
    }
    return [];
  }
  const key = await mediaTicketKey(secret.secret);
  const expires = Math.floor(Date.now() / 1000) + MEDIA_TICKET_DAYS * 86_400;
  return Promise.all(
    media.map(async (medium) => ({
      ...medium,
      ticket: await issueMediaTicket(
        { user, url: medium.url, kind: medium.kind, origin, expires },
        key,
      ),
    })),
  );
}
