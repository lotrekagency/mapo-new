import {
  createError,
  defineEventHandler,
  isError,
  setResponseHeader,
} from "h3";
import type { H3Event } from "h3";
import { isRecord } from "../../shared/guards";
import type { MapoAiMediaOutcome } from "../../shared/media";
import { requireMapoAiSession } from "../auth/nitro";
import { readJsonBody } from "../body";
import { clientGone } from "../gone";
import { mediaAnswer } from "../media/answer";
import { fetchSourceMedium } from "../media/fetch";
import { mapoAiMediaFetchDependencies } from "../media/nitro";

/** Bytes of the body of `media`: a ticket, and room for its JSON. */
const MAX_BODY_BYTES = 16 * 1024;

/**
 * `POST /_mapo/ai/media`: fetches a medium a source refers to, for the
 * ticket `read` or `read/link` gave it, and gives it to the browser
 * checked and cleaned. The page sends `{ ticket }`; the gateway checks the
 * ticket (the user's, not expired), the rules of links of now (a host
 * `allow` opens only for the operator's own files and that host's
 * pages), the user's limit and the server's memory for media, fetches the
 * medium as `read/link` fetches a page, checks it by its bytes and cleans
 * an image without re-encoding it, and lets the app's `mapo-ai:media`
 * hooks refuse it. It answers the medium's bytes, or why there are none,
 * as JSON. The gateway keeps nothing of it.
 */
export default defineEventHandler(
  async (event): Promise<Uint8Array | MapoAiMediaOutcome> => {
    setResponseHeader(event, "cache-control", "no-store");
    const gone = clientGone(event);
    try {
      const session = await requireMapoAiSession(event);
      const deps = await mapoAiMediaFetchDependencies(event, session);
      const ticket = await readTicket(event);
      const result = await fetchSourceMedium(ticket, deps, {
        signal: gone.signal,
      });
      return mediaAnswer(event, result);
    } catch (error) {
      // Past the limit, or with the memory full, the answer says when to try again.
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

/**
 * The ticket of a request: `{ ticket }`, a text.
 * @throws H3Error 415, 413 or 400
 */
async function readTicket(event: H3Event): Promise<string> {
  const body = await readJsonBody(event, MAX_BODY_BYTES);
  const ticket = isRecord(body) ? body.ticket : undefined;
  if (typeof ticket !== "string" || ticket === "") {
    throw createError({
      statusCode: 400,
      statusMessage: "Send { ticket }: the ticket read gave the medium",
    });
  }
  return ticket;
}
