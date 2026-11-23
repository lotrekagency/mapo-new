/**
 * The type of a media file, from its bytes: its name and the type a server
 * declares are never trusted. `file-type` reads the binary formats, within
 * its own bounds; markup (SVG, HTML, XML) and scripts (`#!`), which are
 * text, are read here first. The formats Mapo checks pass; Office documents with macros, the
 * old Office format, programs, archives and the images Mapo cannot clean
 * are refused, each with its reason and, where it has one, its family, so
 * a file that says it is an image and is an SVG hears why; anything else
 * is unknown, and refused too. Pure: web APIs and `file-type`.
 */

import { fileTypeFromBuffer } from "file-type";
import type {
  MapoAiMediaKind,
  MapoAiMediaRefusal,
} from "../../../shared/media";

/** A format Mapo checks: its families, its media type, its extensions (the usual one first). */
export interface MediaFormat {
  id: MediaFormatId;
  kinds: readonly MapoAiMediaKind[];
  type: string;
  extensions: readonly string[];
}

export type MediaFormatId =
  | "jpeg"
  | "png"
  | "gif"
  | "webp"
  | "avif"
  | "heic"
  | "heif"
  | "mp4"
  | "m4a"
  | "mov"
  | "3gp"
  | "webm"
  | "mkv"
  | "ogv"
  | "ogg"
  | "mp3"
  | "aac"
  | "wav"
  | "flac"
  | "pdf"
  | "docx"
  | "xlsx"
  | "pptx"
  | "odt"
  | "ods"
  | "odp"
  | "rtf";

const IMAGE = ["image"] as const;
const VIDEO = ["video"] as const;
const AUDIO = ["audio"] as const;
const MOVING = ["video", "audio"] as const;
const DOCUMENT = ["document"] as const;

/** The formats Mapo checks, by id. */
export const MEDIA_FORMATS: Record<MediaFormatId, MediaFormat> = {
  jpeg: {
    id: "jpeg",
    kinds: IMAGE,
    type: "image/jpeg",
    extensions: ["jpg", "jpeg", "jpe", "jfif"],
  },
  png: { id: "png", kinds: IMAGE, type: "image/png", extensions: ["png"] },
  gif: { id: "gif", kinds: IMAGE, type: "image/gif", extensions: ["gif"] },
  webp: { id: "webp", kinds: IMAGE, type: "image/webp", extensions: ["webp"] },
  avif: { id: "avif", kinds: IMAGE, type: "image/avif", extensions: ["avif"] },
  heic: {
    id: "heic",
    kinds: IMAGE,
    type: "image/heic",
    extensions: ["heic", "heif"],
  },
  heif: {
    id: "heif",
    kinds: IMAGE,
    type: "image/heif",
    extensions: ["heif", "heic"],
  },
  mp4: {
    id: "mp4",
    kinds: MOVING,
    type: "video/mp4",
    extensions: ["mp4", "m4v"],
  },
  m4a: {
    id: "m4a",
    kinds: AUDIO,
    type: "audio/mp4",
    extensions: ["m4a", "m4b"],
  },
  mov: {
    id: "mov",
    kinds: VIDEO,
    type: "video/quicktime",
    extensions: ["mov", "qt"],
  },
  "3gp": {
    id: "3gp",
    kinds: MOVING,
    type: "video/3gpp",
    extensions: ["3gp", "3g2"],
  },
  webm: { id: "webm", kinds: MOVING, type: "video/webm", extensions: ["webm"] },
  mkv: {
    id: "mkv",
    kinds: MOVING,
    type: "video/x-matroska",
    extensions: ["mkv"],
  },
  ogv: {
    id: "ogv",
    kinds: VIDEO,
    type: "video/ogg",
    extensions: ["ogv", "ogg"],
  },
  ogg: {
    id: "ogg",
    kinds: AUDIO,
    type: "audio/ogg",
    extensions: ["ogg", "oga", "opus"],
  },
  mp3: { id: "mp3", kinds: AUDIO, type: "audio/mpeg", extensions: ["mp3"] },
  aac: { id: "aac", kinds: AUDIO, type: "audio/aac", extensions: ["aac"] },
  wav: { id: "wav", kinds: AUDIO, type: "audio/wav", extensions: ["wav"] },
  flac: { id: "flac", kinds: AUDIO, type: "audio/flac", extensions: ["flac"] },
  pdf: {
    id: "pdf",
    kinds: DOCUMENT,
    type: "application/pdf",
    extensions: ["pdf"],
  },
  docx: {
    id: "docx",
    kinds: DOCUMENT,
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extensions: ["docx"],
  },
  xlsx: {
    id: "xlsx",
    kinds: DOCUMENT,
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extensions: ["xlsx"],
  },
  pptx: {
    id: "pptx",
    kinds: DOCUMENT,
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    extensions: ["pptx"],
  },
  odt: {
    id: "odt",
    kinds: DOCUMENT,
    type: "application/vnd.oasis.opendocument.text",
    extensions: ["odt"],
  },
  ods: {
    id: "ods",
    kinds: DOCUMENT,
    type: "application/vnd.oasis.opendocument.spreadsheet",
    extensions: ["ods"],
  },
  odp: {
    id: "odp",
    kinds: DOCUMENT,
    type: "application/vnd.oasis.opendocument.presentation",
    extensions: ["odp"],
  },
  rtf: {
    id: "rtf",
    kinds: DOCUMENT,
    type: "application/rtf",
    extensions: ["rtf"],
  },
};

/** The formats Mapo checks, by the extension `file-type` gives them. */
const ACCEPTED: Readonly<Record<string, MediaFormatId>> = {
  jpg: "jpeg",
  png: "png",
  apng: "png",
  gif: "gif",
  webp: "webp",
  avif: "avif",
  heic: "heic",
  mp4: "mp4",
  m4v: "mp4",
  m4a: "m4a",
  m4b: "m4a",
  mov: "mov",
  "3gp": "3gp",
  "3g2": "3gp",
  webm: "webm",
  mkv: "mkv",
  ogv: "ogv",
  ogg: "ogg",
  oga: "ogg",
  opus: "ogg",
  spx: "ogg",
  mp3: "mp3",
  aac: "aac",
  wav: "wav",
  flac: "flac",
  pdf: "pdf",
  docx: "docx",
  xlsx: "xlsx",
  pptx: "pptx",
  odt: "odt",
  ods: "ods",
  odp: "odp",
  rtf: "rtf",
};

/** Why the other formats `file-type` knows are refused, and their family. */
const REFUSED: Readonly<
  Record<
    string,
    { reason: MapoAiMediaRefusal; kinds: readonly MapoAiMediaKind[] }
  >
> = {
  ...refusing("macros", DOCUMENT, [
    "docm",
    "dotm",
    "xlsm",
    "xltm",
    "pptm",
    "potm",
    "ppsm",
  ]),
  ...refusing("office-legacy", DOCUMENT, ["cfb"]),
  ...refusing(
    "active",
    [],
    [
      "exe",
      "elf",
      "macho",
      "class",
      "wasm",
      "swf",
      "crx",
      "apk",
      "jar",
      "xpi",
      "lnk",
      "chm",
      "reg",
      "ps",
      "eps",
    ],
  ),
  ...refusing(
    "archive",
    [],
    [
      "zip",
      "rar",
      "7z",
      "gz",
      "bz2",
      "xz",
      "zst",
      "lz",
      "lz4",
      "lzh",
      "tar",
      "cab",
      "ar",
      "arj",
      "ace",
      "cpio",
      "deb",
      "rpm",
      "dmg",
      "iso",
      "asar",
      "epub",
    ],
  ),
};

function refusing(
  reason: MapoAiMediaRefusal,
  kinds: readonly MapoAiMediaKind[],
  extensions: readonly string[],
): Record<
  string,
  { reason: MapoAiMediaRefusal; kinds: readonly MapoAiMediaKind[] }
> {
  return Object.fromEntries(
    extensions.map((extension) => [extension, { reason, kinds }]),
  );
}

/** What the bytes make: a format, or a refusal with the family it has, if any. */
export type Sniffed =
  | { status: "format"; format: MediaFormat }
  | {
      status: "refused";
      reason: MapoAiMediaRefusal;
      kinds: readonly MapoAiMediaKind[];
    };

/** The type a file's bytes make. */
export async function sniffMedia(input: Uint8Array): Promise<Sniffed> {
  const refused = (
    reason: MapoAiMediaRefusal,
    kinds: readonly MapoAiMediaKind[] = [],
  ): Sniffed => ({ status: "refused", reason, kinds });

  // Text first: `file-type` reads binary formats only.
  const isScript = input[0] === 0x23 && input[1] === 0x21;
  if (isScript) return refused("active");
  const markup = markupOf(input);
  if (markup === "svg") return refused("active", IMAGE);
  if (markup === "markup") return refused("active");

  const found = await fileTypeFromBuffer(input);
  if (!found) return refused("unknown");
  const accepted = ACCEPTED[found.ext];
  if (accepted) {
    // `file-type` names every HEIF image `heic`; its media type tells them apart.
    const isPlainHeif =
      accepted === "heic" && found.mime.startsWith("image/heif");
    const format = MEDIA_FORMATS[isPlainHeif ? "heif" : accepted];
    return { status: "format", format };
  }
  const known = REFUSED[found.ext];
  if (known) return refused(known.reason, known.kinds);
  // An image of another format, a video or a sound Mapo does not check.
  if (found.mime.startsWith("image/")) return refused("image-format", IMAGE);
  if (found.mime.startsWith("video/")) return refused("unknown", VIDEO);
  if (found.mime.startsWith("audio/")) return refused("unknown", AUDIO);
  return refused("unknown");
}

/**
 * Whether a file is markup: text (UTF-8, or UTF-16 by its byte order mark)
 * whose first sign, after the spaces, is `<`; `svg` when its first
 * kilobytes open an `<svg>`.
 */
function markupOf(input: Uint8Array): "svg" | "markup" | undefined {
  const head = input.subarray(0, 4096);
  const isUtf16Le = head[0] === 0xff && head[1] === 0xfe;
  const isUtf16Be = head[0] === 0xfe && head[1] === 0xff;
  const encoding = isUtf16Le ? "utf-16le" : isUtf16Be ? "utf-16be" : "utf-8";
  const text = new TextDecoder(encoding).decode(head).replace(/^\uFEFF/, "");
  if (!text.trimStart().startsWith("<")) return undefined;
  return /<svg[\s>]/i.test(text) ? "svg" : "markup";
}
