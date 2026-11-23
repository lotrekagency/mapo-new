/**
 * How `media` and `media/check` answer: a medium as its bytes, with its
 * type, its name and what its cleaning took away in the headers; any other
 * outcome as JSON, with a 200, as `read/link` answers, so a page that asks
 * for many media goes on with the others, and `$mapoFetch` shows no error
 * for a medium the checks refused.
 */

import { setResponseHeader } from "h3";
import type { H3Event } from "h3";
import type { MapoAiMediaOutcome } from "../../shared/media";
import type { MediaResult } from "./fetch";

/** The answer of a route of media: the medium's bytes, or the outcome to send as JSON. */
export function mediaAnswer(
  event: H3Event,
  result: MediaResult,
): Uint8Array | MapoAiMediaOutcome {
  if (result.status !== "ok") return result;
  setResponseHeader(event, "content-type", result.type);
  setResponseHeader(event, "content-disposition", dispositionOf(result.name));
  setResponseHeader(event, "x-content-type-options", "nosniff");
  setResponseHeader(event, "x-mapo-ai-media-cleaned", result.cleaned.join(","));
  return result.bytes;
}

/** An attachment's name: in ASCII for the old clients, and in UTF-8. */
function dispositionOf(name: string): string {
  const ascii = Array.from(name, (char) =>
    char.charCodeAt(0) < 128 && char !== '"' && char !== "\\" ? char : "_",
  ).join("");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
