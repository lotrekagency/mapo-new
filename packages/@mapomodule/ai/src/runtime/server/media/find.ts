/**
 * The media a source refers to, around its reader: the addresses of its
 * text whose path ends with the extension of a medium (R173), joined to
 * what the reader found (a page's images, videos and sounds), one candidate
 * for each address, each with a reference its text can carry (`M3`); past
 * the limit of a source, the rest left out, and the marks of the media
 * that do not stay taken out of the text. Pure.
 */

import { MAPO_AI_MAX_LINK } from "../../shared/gateway";
import type { MapoAiSourcePart } from "../../shared/gateway";
import {
  MAPO_AI_MEDIA_REF,
  type MapoAiMediaFound,
  mapoAiMediaKindOf,
  withoutMediaMarks,
} from "../../shared/media";

/**
 * An address of the web in a text: up to a space, a quote or a bracket, so
 * a Markdown link's address stops at its parenthesis. Linear: no part of it
 * can match the same characters two ways.
 */
const ADDRESS = /\bhttps?:\/\/[^\s<>"'`()[\]{}|\\^]+/gi;
/** What ends a sentence after an address, and is not part of it. */
const TRAILING = /[.,;:!?*_]+$/;
/** The most addresses read in one source. */
const MAX_ADDRESSES = 10_000;

/**
 * The addresses of the parts that point to a medium by their extension,
 * in the order they are written, each named after its part.
 */
export function addressMedia(
  parts: readonly MapoAiSourcePart[],
): MapoAiMediaFound[] {
  const found: MapoAiMediaFound[] = [];
  let read = 0;
  for (const part of parts) {
    for (const match of part.text.matchAll(ADDRESS)) {
      read += 1;
      if (read > MAX_ADDRESSES) return found;
      const written = match[0].replace(TRAILING, "");
      if (written.length > MAPO_AI_MAX_LINK) continue;
      const kind = mapoAiMediaKindOf(written);
      if (!kind) continue;
      found.push({
        url: new URL(written).href,
        kind,
        ...(part.name ? { part: part.name } : {}),
      });
    }
  }
  return found;
}

/** The media of a source, settled. */
export interface SettledMedia {
  /** The parts, without the marks of the media that do not stay. */
  parts: MapoAiSourcePart[];
  /** One for each address, each with its reference, up to the limit. */
  media: (MapoAiMediaFound & { ref: string })[];
  /** The media past the limit, left out. */
  leftOut: number;
}

/**
 * One candidate for each address, the first met; a reference for each,
 * its own when it has one no other candidate took; the first `max`, the
 * rest left out; and the marks of the references that do not stay taken
 * out of the parts.
 */
export function settleMedia(
  parts: readonly MapoAiSourcePart[],
  found: readonly MapoAiMediaFound[],
  max: number,
): SettledMedia {
  const byUrl = new Map<string, MapoAiMediaFound>();
  for (const medium of found) {
    if (!byUrl.has(medium.url)) byUrl.set(medium.url, medium);
  }
  const unique = [...byUrl.values()];
  const taken = new Set<string>();
  for (const medium of unique) {
    const ref = medium.ref;
    const isOwn = ref !== undefined && MAPO_AI_MEDIA_REF.test(ref);
    if (isOwn && !taken.has(ref)) taken.add(ref);
  }
  let next = 1;
  const nextRef = () => {
    while (taken.has(`M${next}`)) next += 1;
    const ref = `M${next}`;
    taken.add(ref);
    return ref;
  };
  const owned = new Set<string>();
  const media = unique.map((medium) => {
    const ref = medium.ref;
    const isOwn =
      ref !== undefined && MAPO_AI_MEDIA_REF.test(ref) && !owned.has(ref);
    const settled = isOwn ? ref : nextRef();
    owned.add(settled);
    return { ...medium, ref: settled };
  });
  const kept = media.slice(0, Math.max(0, max));
  const keptRefs = new Set(kept.map((medium) => medium.ref));
  return {
    parts: parts.map((part) => ({
      ...part,
      text: withoutMediaMarks(part.text, (ref) => keptRefs.has(ref)),
    })),
    media: kept,
    leftOut: media.length - kept.length,
  };
}
