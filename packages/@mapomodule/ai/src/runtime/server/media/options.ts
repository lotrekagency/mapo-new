/**
 * Whether the gateway gives the media of sources (R178): on wherever
 * `mapo.ai` is, as links are, and off with `mapo.ai.readers.media: false`
 * (`NUXT_MAPO_AI_READERS_MEDIA=false`), with links, whose guard and
 * network the media share, or with no medium a source may give or a user
 * may fetch. The operator's own files need no network: their check is
 * off only with `readers.media` or no medium a user may check (R182).
 * Pure.
 */

import { linksAreOn } from "../links/link";
import { MAPO_AI_MEDIA_READER } from "../readers/registry";
import type { MapoAiRunOptions } from "../run/options";

/** Whether sources give their media, and the gateway fetches them. */
export function mediaAreOn(options: MapoAiRunOptions): boolean {
  const hasRoom = options.limits.mediaPerSource > 0;
  return mediaFilesAreOn(options) && hasRoom && linksAreOn(options);
}

/** Whether the gateway checks the operator's own files. */
export function mediaFilesAreOn(options: MapoAiRunOptions): boolean {
  const isMediaOn = options.readers[MAPO_AI_MEDIA_READER] !== false;
  const { mediaPerUserPerMinute, mediaMemory } = options.limits;
  return isMediaOn && mediaPerUserPerMinute > 0 && mediaMemory > 0;
}
