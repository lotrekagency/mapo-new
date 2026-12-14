/**
 * The media of a source: the families of files the media library takes,
 * why the checks of a media file refuse one, and what the cleaning of an
 * image takes away. Shared by the gateway, which checks a file, and the
 * browser, which says why one was refused. Pure.
 */

import { MAPO_AI_GATEWAY_PATH } from "./gateway";
import type { MapoAiLinkBlock, MapoAiLinkFailure } from "./gateway";
import { isRecord } from "./guards";

/** A family of media files, as a media field takes them (its `mime`). */
export type MapoAiMediaKind = "image" | "video" | "audio" | "document";

/**
 * Why the checks refuse a media file:
 * - `empty`: it has no bytes;
 * - `unknown`: its bytes make no type Mapo knows;
 * - `active`: it can run code: SVG, HTML or XML, a script, a program, Flash;
 * - `archive`: an archive (ZIP, RAR, 7z…), whose content Mapo does not check;
 * - `image-format`: an image of a format Mapo cannot clean (TIFF, BMP, ICO,
 *   JPEG XL…), and less common, so more exposed, in the libraries that make
 *   a backend's thumbnails;
 * - `office-legacy`: an Office document in the old format, whose macros
 *   Mapo cannot see;
 * - `macros`: a document with macros, ActiveX controls or embedded objects;
 * - `external`: a document that reaches outside itself when it opens: a
 *   template, an object, a frame or a picture on another server, a DDE or
 *   OLE link;
 * - `pdf-active`: a PDF with JavaScript, actions that launch programs,
 *   embedded files, rich media or an XFA form;
 * - `pdf-encrypted`: an encrypted PDF, even one that opens without a
 *   password: its objects cannot be checked;
 * - `not-image`, `not-video`, `not-audio`, `not-document`: it says it is one
 *   kind of file (its name, its tag in a page) and its bytes make another;
 * - `pixels`: more pixels than the limit;
 * - `frames`: more frames than the limit;
 * - `unreadable`: it is damaged, or built so that it cannot be checked;
 * - `app`: the app's own checks refused it (the `mapo-ai:media` hook).
 */
export type MapoAiMediaRefusal =
  | "empty"
  | "unknown"
  | "active"
  | "archive"
  | "image-format"
  | "office-legacy"
  | "macros"
  | "external"
  | "pdf-active"
  | "pdf-encrypted"
  | "not-image"
  | "not-video"
  | "not-audio"
  | "not-document"
  | "pixels"
  | "frames"
  | "unreadable"
  | "app";

/**
 * What the cleaning of an image took away, without touching its pixels:
 * - `exif`: its Exif block (the camera, the date, the thumbnail), all but
 *   the orientation;
 * - `gps`: the position the Exif block held;
 * - `xmp`: its XMP metadata;
 * - `iptc`: its IPTC and Photoshop metadata;
 * - `comment`: its comments;
 * - `text`: its text blocks;
 * - `trailing`: what followed the end of the image, such as another
 *   image or a hidden file;
 * - `other`: other blocks that do not show the image: thumbnails, content
 *   credentials, blocks of other programs.
 */
export type MapoAiMediaCleaned =
  | "exif"
  | "gps"
  | "xmp"
  | "iptc"
  | "comment"
  | "text"
  | "trailing"
  | "other";

/** What the cleaning takes away, in the order it is listed. */
export const MAPO_AI_MEDIA_CLEANED: readonly MapoAiMediaCleaned[] = [
  "exif",
  "gps",
  "xmp",
  "iptc",
  "comment",
  "text",
  "trailing",
  "other",
];

// ─── The media of a source ───────────────────────────────────────────────────

/**
 * The extensions an address of a text must end with to point to a medium,
 * by kind: what a medium field takes, the types that can run code, the
 * archives and the images Mapo does not clean left out. An address without
 * one, as some CDNs write them, stays a link.
 */
export const MAPO_AI_MEDIA_EXTENSIONS: Readonly<
  Record<MapoAiMediaKind, readonly string[]>
> = {
  image: ["jpg", "jpeg", "png", "gif", "webp", "avif", "heic", "heif"],
  video: ["mp4", "m4v", "mov", "webm", "ogv"],
  audio: ["mp3", "m4a", "aac", "oga", "ogg", "opus", "wav", "flac"],
  document: ["pdf", "docx", "xlsx", "pptx", "odt", "ods", "odp", "rtf"],
};

const MEDIA_KINDS = Object.keys(MAPO_AI_MEDIA_EXTENSIONS) as MapoAiMediaKind[];

/**
 * The kind of medium an address points to, by the extension of its path;
 * `undefined` for an address that is not the web's, or ends with none.
 */
export function mapoAiMediaKindOf(
  address: string,
): MapoAiMediaKind | undefined {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return undefined;
  }
  const isWeb = url.protocol === "http:" || url.protocol === "https:";
  if (!isWeb) return undefined;
  const extension = /\.([a-z0-9]{1,5})$/i
    .exec(url.pathname)?.[1]
    ?.toLowerCase();
  if (!extension) return undefined;
  return MEDIA_KINDS.find((kind) =>
    MAPO_AI_MEDIA_EXTENSIONS[kind].includes(extension),
  );
}

/** A medium a source refers to, as a reader finds it. */
export interface MapoAiMediaFound {
  /**
   * Its reference: `M` and a number. Where the text shows the medium, its
   * place is marked with it, `![alt](M3)`. A reader may leave it out: the
   * gateway gives one.
   */
  ref?: string;
  /** Its address: `http:` or `https:`. */
  url: string;
  /** Its kind, as the source says it: its tag, or the extension of its address. */
  kind: MapoAiMediaKind;
  /** The media type the source declares for it (`<source type>`, `og:image:type`). */
  type?: string;
  /** Its alternative text, as the source writes it. */
  alt?: string;
  /** Its caption, as the source writes it (`<figcaption>`). */
  caption?: string;
  /** The part of the source it was found in, by the part's name. */
  part?: string;
}

/** A medium a source refers to, as `read` and `read/link` answer it. */
export interface MapoAiMediaCandidate extends MapoAiMediaFound {
  ref: string;
  /**
   * What lets the gateway fetch it for the user it was given to, for seven
   * days: opaque, and no use to anyone else.
   */
  ticket: string;
}

/** A medium's reference: `M` and a number from 1. */
export const MAPO_AI_MEDIA_REF = /^M[1-9]\d{0,3}$/;
/** Characters of a medium's alternative text or caption that are kept. */
export const MAPO_AI_MAX_MEDIA_TEXT = 300;
/** Characters of a ticket. */
const MAX_TICKET = 8192;
/** Characters of an address. */
const MAX_ADDRESS = 2048;
/** The mark of a medium in a source's text, `![alt](M3)`, with the spaces around it. */
const MEDIA_MARK = /( ?)!\[[^\]\n]{0,300}\]\((M[1-9]\d{0,3})\)( ?)/g;

/** A medium's mark in a text, its alternative text on one line, without brackets. */
export function mapoAiMediaMark(ref: string, alt = ""): string {
  const text = alt
    .replace(/[[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAPO_AI_MAX_MEDIA_TEXT);
  return `![${text}](${ref})`;
}

/**
 * A text without the marks of media; with `keep`, without the marks of
 * the references it does not keep.
 */
export function withoutMediaMarks(
  text: string,
  keep: (ref: string) => boolean = () => false,
): string {
  // A mark between two words leaves one space between them.
  return text.replace(
    MEDIA_MARK,
    (mark, before: string, ref: string, after: string) => {
      if (keep(ref)) return mark;
      return before && after ? " " : "";
    },
  );
}

/** What closes a mark after its alternative text: `](M3)`, read from the `(`. */
const MARK_END = /^\((M[1-9]\d{0,3})\)/;
/** Characters of `(M9999)`, the longest end of a mark after its `]`. */
const MARK_END_LENGTH = 7;

/**
 * A text whose marks of media have an alternative text of
 * {@link MAPO_AI_MAX_MEDIA_TEXT} characters at most: a longer one, as an
 * app's reader or a `mapo-ai:read` hook may write it, or a model copy it,
 * is cut to that. Every other part of Mapo reads a mark only within that
 * length, so a longer one would stay in the text as words, and be searched
 * for quotes.
 *
 * Linear: an alternative text holds no `]` and no line break, so each
 * stretch between two of them is read once, from its first `![`.
 */
export function withMediaMarksCut(text: string): string {
  if (!text.includes("![")) return text;
  let out = "";
  let copied = 0;
  // Where the mark that the next `]` would close starts: the first `![`
  // since the last `]` or line break.
  let opened = -1;
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (char === "\n") {
      opened = -1;
      continue;
    }
    const opens = char === "!" && text[at + 1] === "[";
    if (opens && opened === -1) {
      opened = at;
      continue;
    }
    if (char !== "]") continue;
    const start = opened;
    opened = -1;
    const altLength = at - (start + 2);
    const isLong = start !== -1 && altLength > MAPO_AI_MAX_MEDIA_TEXT;
    if (!isLong) continue;
    const end = MARK_END.exec(text.slice(at + 1, at + 1 + MARK_END_LENGTH));
    const ref = end?.[1];
    if (!end || !ref) continue;
    out += text.slice(copied, start);
    out += mapoAiMediaMark(ref, text.slice(start + 2, at));
    copied = at + 1 + end[0].length;
    at = copied - 1;
  }
  return copied === 0 ? text : out + text.slice(copied);
}

/** The kinds of media a MIME type of a media field names, by its first part. */
const KIND_BY_MIME_TYPE: Readonly<Record<string, MapoAiMediaKind>> = {
  image: "image",
  video: "video",
  audio: "audio",
  application: "document",
};

/**
 * The kinds of media a media field takes, by its `mime` (`image/*`,
 * `video/mp4`, `application/pdf`, several joined by commas): all of them
 * without one, none for a type of another family (`text/*`).
 */
export function mapoAiMediaKindsOf(mime: unknown): MapoAiMediaKind[] {
  const isGiven = typeof mime === "string" && mime.trim() !== "";
  if (!isGiven) return [...MEDIA_KINDS];
  const kinds = new Set<MapoAiMediaKind>();
  for (const type of mime.split(",")) {
    const family = type.trim().toLowerCase().split("/")[0] ?? "";
    const kind = Object.hasOwn(KIND_BY_MIME_TYPE, family)
      ? KIND_BY_MIME_TYPE[family]
      : undefined;
    if (kind) kinds.add(kind);
  }
  return MEDIA_KINDS.filter((kind) => kinds.has(kind));
}

/**
 * A medium's place in rich text the AI wrote, before the operator uploads
 * it: Mapo writes it from the medium's mark, and only Mapo can, since the
 * rest of the text is escaped. It never reaches a record: the browser
 * replaces it with the medium of the library, or takes it out.
 */
const MEDIA_PLACEHOLDER =
  /<img data-mapo-ai-media="(M[1-9]\d{0,3})" alt="[^"<>]*">/g;

/** The placeholder of a medium in rich text, its alternative text escaped as the rest. */
export function mapoAiMediaPlaceholder(
  ref: string,
  escapedAlt: string,
): string {
  return `<img data-mapo-ai-media="${ref}" alt="${escapedAlt}">`;
}

/** The references of the media rich text holds a placeholder of, in order, once each. */
export function mediaPlaceholdersOf(html: string): string[] {
  const refs = new Set<string>();
  for (const match of html.matchAll(MEDIA_PLACEHOLDER)) {
    const ref = match[1];
    if (ref) refs.add(ref);
  }
  return [...refs];
}

/**
 * Rich text with each placeholder of a medium replaced: by what `replace`
 * gives for its reference, or by nothing.
 */
export function withMediaPlaceholders(
  html: string,
  replace: (ref: string) => string = () => "",
): string {
  return html.replace(MEDIA_PLACEHOLDER, (_placeholder, ref: string) =>
    replace(ref),
  );
}

/** The media of an answer of `read` or `read/link`, read as outside data: those that are not candidates go. */
export function readMapoAiMediaCandidates(
  value: unknown,
): MapoAiMediaCandidate[] {
  if (!Array.isArray(value)) return [];
  const refs = new Set<string>();
  return value.flatMap((entry: unknown): MapoAiMediaCandidate[] => {
    const medium = isRecord(entry) ? entry : {};
    const { ref, url, kind, ticket } = medium;
    const isRef = typeof ref === "string" && MAPO_AI_MEDIA_REF.test(ref);
    const isUrl =
      typeof url === "string" &&
      url.length <= MAX_ADDRESS &&
      mapoAiMediaUrl(url);
    const isKind = typeof kind === "string" && isMediaKind(kind);
    const isTicket =
      typeof ticket === "string" &&
      ticket !== "" &&
      ticket.length <= MAX_TICKET;
    if (!isRef || !isUrl || !isKind || !isTicket || refs.has(ref)) return [];
    refs.add(ref);
    const text = (name: "type" | "alt" | "caption" | "part") => {
      const given = medium[name];
      const isText = typeof given === "string" && given.trim() !== "";
      return isText ? { [name]: given.slice(0, MAPO_AI_MAX_MEDIA_TEXT) } : {};
    };
    return [
      {
        ref,
        url,
        kind,
        ...text("type"),
        ...text("alt"),
        ...text("caption"),
        ...text("part"),
        ticket,
      },
    ];
  });
}

/** Whether a text is a kind of medium. */
export function isMediaKind(value: string): value is MapoAiMediaKind {
  return (MEDIA_KINDS as string[]).includes(value);
}

/** Whether an address is the web's: `http:` or `https:`. */
function mapoAiMediaUrl(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

// ─── Fetching and checking a medium ──────────────────────────────────────────

/** Every refusal: one the type adds and this leaves out fails the type check. */
const REFUSAL_NAMES: Record<MapoAiMediaRefusal, true> = {
  empty: true,
  unknown: true,
  active: true,
  archive: true,
  "image-format": true,
  "office-legacy": true,
  macros: true,
  external: true,
  "pdf-active": true,
  "pdf-encrypted": true,
  "not-image": true,
  "not-video": true,
  "not-audio": true,
  "not-document": true,
  pixels: true,
  frames: true,
  unreadable: true,
  app: true,
};
const REFUSALS = new Set<string>(Object.keys(REFUSAL_NAMES));
const BLOCKS = new Set<string>([
  "scheme",
  "credentials",
  "port",
  "address",
  "denied",
]);
const FAILURES = new Set<string>([
  "dns",
  "connection",
  "tls",
  "timeout",
  "redirects",
]);

/**
 * Why the gateway gives no file for a medium, as `media` and `media/check`
 * answer it:
 * - `off`: the app gives no media of sources (`media`), or checks no
 *   operator's file (`media/check`);
 * - `invalid`: the ticket is not one, or not the user's;
 * - `expired`: the ticket's seven days are over: read the source again;
 * - `blocked`: the rules of links refuse its address (`reason`);
 * - `unreachable`: its server did not answer (`reason`);
 * - `http-error`: its server answered an error (`httpStatus`);
 * - `too-large`: it has more bytes than its kind may (`maxBytes`);
 * - `refused`: the checks refused it (`reason`).
 */
export type MapoAiMediaOutcome =
  | { status: "off" }
  | { status: "invalid" }
  | { status: "expired" }
  | { status: "blocked"; reason: MapoAiLinkBlock }
  | { status: "unreachable"; reason: MapoAiLinkFailure }
  | { status: "http-error"; httpStatus: number }
  | { status: "too-large"; maxBytes: number }
  | { status: "refused"; reason: MapoAiMediaRefusal };

/** A medium the gateway fetched, or the operator's file it checked, or why there is none. */
export type MapoAiMediaAnswer =
  | {
      status: "ready";
      /** The file, cleaned, named with the extension its bytes make. */
      file: File;
      /** What the cleaning took away. */
      cleaned: MapoAiMediaCleaned[];
    }
  | MapoAiMediaOutcome;

/** The answer of `media` or `media/check` that is no file, read as outside data; `undefined` when it is none. */
export function readMapoAiMediaOutcome(
  value: unknown,
): MapoAiMediaOutcome | undefined {
  const answer = isRecord(value) ? value : {};
  const { status, reason } = answer;
  if (status === "off" || status === "invalid" || status === "expired") {
    return { status };
  }
  if (status === "blocked" && isBlock(reason)) return { status, reason };
  if (status === "unreachable" && isFailure(reason)) return { status, reason };
  if (status === "refused" && isRefusal(reason)) return { status, reason };
  const isCount = (count: unknown, min: number, max: number) =>
    Number.isInteger(count) && Number(count) >= min && Number(count) <= max;
  if (status === "http-error" && isCount(answer.httpStatus, 100, 599)) {
    return { status, httpStatus: Number(answer.httpStatus) };
  }
  if (
    status === "too-large" &&
    isCount(answer.maxBytes, 0, Number.MAX_SAFE_INTEGER)
  ) {
    return { status, maxBytes: Number(answer.maxBytes) };
  }
  return undefined;
}

function isBlock(value: unknown): value is MapoAiLinkBlock {
  return typeof value === "string" && BLOCKS.has(value);
}

function isFailure(value: unknown): value is MapoAiLinkFailure {
  return typeof value === "string" && FAILURES.has(value);
}

function isRefusal(value: unknown): value is MapoAiMediaRefusal {
  return typeof value === "string" && REFUSALS.has(value);
}

/** What the browser's half needs from the app. */
export interface MapoAiMediaDependencies {
  /**
   * Posts a body to a path of the app's server and resolves with the
   * answer: its bytes and the headers that say what they are. It rejects
   * on an error status. In a Mapo app: `$mapoFetch.raw` with
   * `responseType: "blob"`.
   */
  post(
    path: string,
    body: { ticket: string } | FormData,
    options: { signal?: AbortSignal },
  ): Promise<{ body: Blob; headers: Headers }>;
}

/** The server answered something that is no answer of `media` or `media/check`. */
export class MapoAiMediaAnswerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MapoAiMediaAnswerError";
  }
}

/**
 * Asks the gateway for a medium a source refers to, by its ticket: the
 * gateway fetches it with the guard of links, checks it and cleans it.
 * The file comes back in the browser, for the operator to upload or to
 * keep; the gateway keeps nothing of it.
 * @throws The rejection of `post` (429 past the user's limit, 503 when
 *   the server's memory for media is full, both with `Retry-After`; 401,
 *   403), or {@link MapoAiMediaAnswerError} for an answer that cannot be
 *   read.
 */
export async function fetchMapoAiMedium(
  candidate: { ticket: string },
  dependencies: MapoAiMediaDependencies,
  options: { signal?: AbortSignal } = {},
): Promise<MapoAiMediaAnswer> {
  const answer = await dependencies.post(
    `${MAPO_AI_GATEWAY_PATH}/media`,
    { ticket: candidate.ticket },
    options,
  );
  return readMediaAnswer(answer);
}

/**
 * Sends a file of the operator's to the gateway, which checks it and cleans
 * it as it does a source's media, and gives it back.
 * @throws As {@link fetchMapoAiMedium}, and 413 for a file larger than
 *   the largest medium.
 */
export async function checkMapoAiMediaFile(
  file: Blob,
  dependencies: MapoAiMediaDependencies,
  options: { name?: string; signal?: AbortSignal } = {},
): Promise<MapoAiMediaAnswer> {
  const form = new FormData();
  const name = options.name ?? (file instanceof File ? file.name : "file");
  form.append("file", file, name);
  const answer = await dependencies.post(
    `${MAPO_AI_GATEWAY_PATH}/media/check`,
    form,
    { signal: options.signal },
  );
  return readMediaAnswer(answer);
}

/** A file, or an outcome in JSON: told apart by the answer's type. */
async function readMediaAnswer(answer: {
  body: Blob;
  headers: Headers;
}): Promise<MapoAiMediaAnswer> {
  const type = (answer.headers.get("content-type") ?? "")
    .split(";")[0]
    ?.trim()
    .toLowerCase();
  if (type === "application/json") {
    let value: unknown;
    try {
      value = JSON.parse(await answer.body.text());
    } catch {
      value = undefined;
    }
    const outcome = readMapoAiMediaOutcome(value);
    if (!outcome) {
      throw new MapoAiMediaAnswerError(
        "The server's answer is no answer of media",
      );
    }
    return outcome;
  }
  if (!type)
    throw new MapoAiMediaAnswerError("The server's answer has no type");
  const name = fileNameOf(answer.headers.get("content-disposition") ?? "");
  const cleaned = (answer.headers.get("x-mapo-ai-media-cleaned") ?? "")
    .split(",")
    .map((what) => what.trim())
    .filter((what): what is MapoAiMediaCleaned =>
      (MAPO_AI_MEDIA_CLEANED as readonly string[]).includes(what),
    );
  return {
    status: "ready",
    file: new File([answer.body], name || "medium", { type }),
    cleaned,
  };
}

/** The name a `Content-Disposition` gives: its UTF-8 one first. */
function fileNameOf(disposition: string): string {
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(disposition)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      // A name that does not decode falls back to the plain one.
    }
  }
  return /filename\s*=\s*"([^"]*)"/i.exec(disposition)?.[1] ?? "";
}
