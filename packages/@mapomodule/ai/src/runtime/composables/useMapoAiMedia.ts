import { useNuxtApp } from "nuxt/app";
import {
  checkMapoAiMediaFile,
  fetchMapoAiMedium,
  type MapoAiMediaAnswer,
} from "../shared/media";
import { gatewayFilePoster } from "./poster";

/** What `useMapoAiMedia()` gives a page. */
export interface MapoAiMedia {
  /**
   * Asks the gateway for a medium a source refers to, by the ticket
   * `read` or `read/link` gave it: the gateway fetches it with the guard
   * of links, checks it by its bytes and cleans it, and the file comes
   * back, named with the extension its bytes make. When there is no file
   * the answer says why: `off`, `invalid`, `expired`, `blocked`,
   * `unreachable`, `http-error`, `too-large`, `refused`.
   * @throws The error of the call (429 past
   *   `mapo.ai.limits.mediaPerUserPerMinute`, 503 when the server's memory
   *   for media is full, both with `Retry-After` in the error's
   *   `response.headers`, its `data` a `Blob`; 403 for a user the app
   *   keeps out), or `MapoAiMediaAnswerError` for an answer that cannot be
   *   read.
   */
  fetchMedium(
    candidate: { ticket: string },
    options?: { signal?: AbortSignal },
  ): Promise<MapoAiMediaAnswer>;
  /**
   * Sends a file of the operator's to the gateway, which checks and cleans
   * it as a source's medium, and gives it back; or says why not.
   * @throws As `fetchMedium`, and 413 for a file larger than the largest
   *   medium.
   */
  checkFile(
    file: Blob,
    options?: { name?: string; signal?: AbortSignal },
  ): Promise<MapoAiMediaAnswer>;
}

/**
 * The media of the operator's sources, through the AI gateway: a medium a
 * file or a page refers to, fetched for its ticket, and a file of the
 * operator's, each checked and cleaned before the page gets it, for the
 * operator to upload to the media library. `status` says whether sources
 * give their media (`media`) and whether the gateway checks files
 * (`mediaFiles`).
 *
 * @example
 * const { fetchMedium } = useMapoAiMedia();
 * const answer = await fetchMedium(read.media[0]);
 * if (answer.status === "ready") await useMediaStore().uploadMedia({ file: answer.file });
 */
export function useMapoAiMedia(): MapoAiMedia {
  const post = gatewayFilePoster(useNuxtApp());
  return {
    fetchMedium: (candidate, options) =>
      fetchMapoAiMedium(candidate, { post }, options),
    checkFile: (file, options) => checkMapoAiMediaFile(file, { post }, options),
  };
}
