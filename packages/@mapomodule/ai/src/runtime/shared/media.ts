/**
 * The media of a source: the families of files the media library takes,
 * why the checks of a media file refuse one, and what the cleaning of an
 * image takes away. Shared by the gateway, which checks a file, and the
 * browser, which says why one was refused. Pure.
 */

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
 * - `unreadable`: it is damaged, or built so that it cannot be checked.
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
  | "unreadable";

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
