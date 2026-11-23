/**
 * Whether the gateway gives the media of sources (R178): on wherever
 * `mapo.ai` is, as links are, and off with `mapo.ai.readers.media: false`
 * (`NUXT_MAPO_AI_READERS_MEDIA=false`), with links, whose guard and
 * network the media share, or with no medium a source may give. Pure.
 */

import { linksAreOn } from "../links/link";
import { MAPO_AI_MEDIA_READER } from "../readers/registry";
import type { MapoAiRunOptions } from "../run/options";

/** Whether sources give their media. */
export function mediaAreOn(options: MapoAiRunOptions): boolean {
  const isMediaOn = options.readers[MAPO_AI_MEDIA_READER] !== false;
  const hasRoom = options.limits.mediaPerSource > 0;
  return isMediaOn && hasRoom && linksAreOn(options);
}
