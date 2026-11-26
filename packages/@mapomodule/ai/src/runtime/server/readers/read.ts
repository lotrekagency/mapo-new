/**
 * `read`, the operation: the reader of a file, what it reads, the media the
 * file refers to (those the reader found, then the addresses of its text
 * that point to one), the app's `mapo-ai:read` hooks on all of that, and
 * the parts and the media checked as outside data, the reader's and the
 * hooks' alike, since both may be the app's code. A file becomes a source
 * `run` takes whole, with its media and their tickets, or an answer that
 * says why not. Its dependencies are passed in, and `nitro.ts` wires them
 * to the server.
 */

import type {
  MapoAiReadResponse,
  MapoAiSourcePart,
} from "../../shared/gateway";
import { isRecord } from "../../shared/guards";
import {
  MAPO_AI_MAX_MEDIA_TEXT,
  isMediaKind,
  type MapoAiMediaCandidate,
  type MapoAiMediaFound,
  withMediaMarksCut,
  withoutMediaMarks,
} from "../../shared/media";
import { addressMedia, settleMedia } from "../media/find";
import { OPERATOR_ORIGIN, mediaHostOf } from "../media/ticket";
import { DEFAULT_LIMITS } from "../run/options";
import { MAX_PARTS } from "../run/request";
import { MapoAiReadRefused } from "./refused";
import { readerOf } from "./registry";
import type {
  MapoAiReadContext,
  MapoAiReadFile,
  MapoAiReader,
  MapoAiReaderLimits,
} from "./types";

/** Characters of a part's name `run` takes. */
const MAX_PART_NAME = 200;
/** Characters of a medium's address. */
const MAX_ADDRESS = 2048;
/** The most media a reader or a hook may give: past them they are left out. */
const MAX_FOUND = 1000;

/** What {@link readSourceFile} needs from the server. */
export interface ReadDependencies {
  /** Every reader, in the order a file is matched against them. */
  readers: readonly MapoAiReader[];
  /** Whether a reader is on, by its id. */
  isOn(id: string): boolean;
  /** The characters `run` takes, all the parts together. */
  maxChars: number;
  /** The pages and the seconds of a PDF; Mapo's defaults when absent. */
  pdf?: { maxPages: number; seconds: number };
  /**
   * Runs the app's `mapo-ai:read` hooks: the parts and the media they
   * leave, `{ parts, media }`, as outside data.
   */
  touchUp(
    facts: Pick<MapoAiReadContext, "file" | "reader" | "parts" | "media">,
  ): Promise<unknown>;
  /** The media of sources; absent when the app gives none. */
  media?: MediaDependencies;
}

/** What the media of a source need from the server. */
export interface MediaDependencies {
  /** The media one source gives at most. */
  perSource: number;
  /**
   * The media found, as candidates with their tickets, for where they were
   * found: `OPERATOR_ORIGIN` for a file, a page's host for a link. None
   * when the gateway cannot sign tickets.
   */
  issue(
    media: (MapoAiMediaFound & { ref: string })[],
    origin: string,
  ): Promise<MapoAiMediaCandidate[]>;
}

/**
 * Reads a file into the parts of a source, and its media: `unsupported`
 * when no reader takes it, `failed` when its reader or a hook throws,
 * `empty` when no text is left, `too-long` when `run` would not take it
 * whole.
 */
export async function readSourceFile(
  file: MapoAiReadFile,
  deps: ReadDependencies,
): Promise<MapoAiReadResponse> {
  const reader = readerOf(deps.readers, file, deps.isOn);
  if (!reader) return { status: "unsupported" };
  const failed = { status: "failed" as const, reader: reader.id };
  const size = file.bytes.byteLength;

  let read: {
    parts: MapoAiSourcePart[];
    media: MapoAiMediaFound[];
    pagesUnread: number;
  };
  const limits: MapoAiReaderLimits = {
    maxChars: deps.maxChars,
    maxPdfPages: deps.pdf?.maxPages ?? DEFAULT_LIMITS.maxPdfPages,
    pdfSeconds: deps.pdf?.seconds ?? DEFAULT_LIMITS.pdfSeconds,
  };
  try {
    read = resultOf(
      await reader.read(file, limits),
      `The reader "${reader.id}"`,
    );
  } catch (error) {
    // A reader of Mapo that read the file to say why it gives no text.
    if (error instanceof MapoAiReadRefused) {
      return { ...error.answer, reader: reader.id };
    }
    console.warn(
      `[mapo-ai] The reader "${reader.id}" could not read a file of ${size} bytes: ${describe(error)}`,
    );
    return failed;
  }
  const found = deps.media
    ? [...read.media, ...addressMedia(read.parts)].slice(0, MAX_FOUND)
    : [];
  let parts: MapoAiSourcePart[];
  let media: MapoAiMediaFound[];
  try {
    const touched = await deps.touchUp({
      file: Object.freeze({
        name: file.name,
        type: file.type,
        size,
        ...(file.url ? { url: file.url } : {}),
      }),
      reader: reader.id,
      parts: read.parts,
      media: found,
    });
    const hooks = "The mapo-ai:read hooks";
    // A list alone is the parts, the media as they were.
    const result = Array.isArray(touched)
      ? { parts: touched, media: found }
      : isRecord(touched)
        ? touched
        : {};
    // A mark the app's reader or hooks wrote with a longer alternative text
    // is cut, so the marks of the media that do not stay leave the text.
    parts = partsOf(result.parts, hooks).map((part) => ({
      ...part,
      text: withMediaMarksCut(part.text),
    }));
    media = deps.media ? mediaOf(result.media, hooks) : [];
  } catch (error) {
    console.warn(
      `[mapo-ai] A mapo-ai:read hook failed on what the reader "${reader.id}" read: ${describe(error)}`,
    );
    return failed;
  }

  const settled = deps.media
    ? settleMedia(parts, media, deps.media.perSource)
    : { parts: withoutMarks(parts), media: [], leftOut: 0 };
  parts = settled.parts.filter((part) => part.text.trim() !== "");
  if (!parts.length) return { status: "empty", reader: reader.id };
  if (parts.length > MAX_PARTS) {
    console.warn(
      `[mapo-ai] The reader "${reader.id}" and the mapo-ai:read hooks left ${parts.length} parts, more than the ${MAX_PARTS} run takes.`,
    );
    return failed;
  }
  const chars = parts.reduce((sum, part) => sum + part.text.length, 0);
  if (chars > deps.maxChars) {
    return { status: "too-long", reader: reader.id, chars };
  }
  const candidates =
    deps.media && settled.media.length
      ? await deps.media.issue(settled.media, originOf(file))
      : [];
  // Without their candidates, the marks would point to nothing.
  if (!candidates.length) parts = withoutMarks(parts);
  return {
    status: "read",
    reader: reader.id,
    parts,
    ...(candidates.length ? { media: candidates } : {}),
    ...(candidates.length && settled.leftOut
      ? { mediaLeftOut: settled.leftOut }
      : {}),
    ...(read.pagesUnread ? { pagesUnread: read.pagesUnread } : {}),
  };
}

/**
 * Where a file's media were found: the operator, for a file; the page's
 * host, for a link; for a link that cannot be read, nothing a host is.
 */
function originOf(file: MapoAiReadFile): string {
  if (!file.url) return OPERATOR_ORIGIN;
  try {
    return mediaHostOf(new URL(file.url));
  } catch {
    return "";
  }
}

/** The parts without the marks of media. */
function withoutMarks(parts: MapoAiSourcePart[]): MapoAiSourcePart[] {
  return parts.map((part) => ({ ...part, text: withoutMediaMarks(part.text) }));
}

/**
 * What a reader gave, as outside data: a list of parts, or its parts and
 * its media.
 * @throws Error when it is neither
 */
function resultOf(
  value: unknown,
  who: string,
): {
  parts: MapoAiSourcePart[];
  media: MapoAiMediaFound[];
  pagesUnread: number;
} {
  if (Array.isArray(value)) {
    return { parts: partsOf(value, who), media: [], pagesUnread: 0 };
  }
  if (!isRecord(value)) throw new Error(`${who} gave no list of parts`);
  const unread = value.pagesUnread;
  const isCount = Number.isInteger(unread) && Number(unread) > 0;
  return {
    parts: partsOf(value.parts, who),
    media: value.media === undefined ? [] : mediaOf(value.media, who),
    pagesUnread: isCount ? Number(unread) : 0,
  };
}

/**
 * The parts a reader or a hook gave, as outside data: text parts, their
 * text trimmed, a name cut to what `run` takes. A blank part goes; an
 * entry that is no text part goes too, and the log says so.
 * @throws Error when it is no list
 */
export function partsOf(value: unknown, who: string): MapoAiSourcePart[] {
  if (!Array.isArray(value)) throw new Error(`${who} gave no list of parts`);
  let others = 0;
  const parts = value.flatMap((entry: unknown): MapoAiSourcePart[] => {
    const part = isRecord(entry) ? entry : {};
    const isText = part.kind === "text" && typeof part.text === "string";
    if (!isText) {
      others += 1;
      return [];
    }
    const text = String(part.text).trim();
    if (!text) return [];
    const name =
      typeof part.name === "string"
        ? part.name.trim().slice(0, MAX_PART_NAME)
        : "";
    return [{ kind: "text", text, ...(name ? { name } : {}) }];
  });
  if (others) {
    console.warn(
      `[mapo-ai] ${who} gave ${others} entries that are no text part: they are left out.`,
    );
  }
  return parts;
}

/**
 * The media a reader or a hook gave, as outside data: an address of the
 * web and a kind each, the rest as text cut to what a medium keeps. An
 * entry that is no medium goes, and the log says so.
 * @throws Error when it is no list
 */
function mediaOf(value: unknown, who: string): MapoAiMediaFound[] {
  if (!Array.isArray(value)) throw new Error(`${who} gave no list of media`);
  let others = 0;
  const media = value
    .slice(0, MAX_FOUND)
    .flatMap((entry: unknown): MapoAiMediaFound[] => {
      const medium = isRecord(entry) ? entry : {};
      const { url, kind } = medium;
      const isUrl =
        typeof url === "string" &&
        url.length <= MAX_ADDRESS &&
        isWebAddress(url);
      const isKind = typeof kind === "string" && isMediaKind(kind);
      if (!isUrl || !isKind) {
        others += 1;
        return [];
      }
      const text = (name: "ref" | "type" | "alt" | "caption" | "part") => {
        const given = medium[name];
        const isText = typeof given === "string" && given.trim() !== "";
        return isText
          ? { [name]: given.trim().slice(0, MAPO_AI_MAX_MEDIA_TEXT) }
          : {};
      };
      return [
        {
          url: new URL(url).href,
          kind,
          ...text("ref"),
          ...text("type"),
          ...text("alt"),
          ...text("caption"),
          ...text("part"),
        },
      ];
    });
  if (others) {
    console.warn(
      `[mapo-ai] ${who} gave ${others} entries that are no medium: they are left out.`,
    );
  }
  return media;
}

function isWebAddress(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** An error, for the server's log: one line, a few hundred characters at most. */
function describe(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/\s+/g, " ").slice(0, 300);
}
