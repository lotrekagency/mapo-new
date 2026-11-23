/**
 * The checks of a media file, before it reaches the operator's browser and
 * the media library: its bytes decide its type (`sniff.ts`), a file that
 * says it is another kind is refused, the types that can run code, the
 * archives and the images Mapo cannot clean are refused, an image beyond
 * the limits of pixels and frames is refused, and an image is cleaned
 * without re-encoding it (JPEG, PNG, GIF, WebP; AVIF and HEIC in place).
 * Videos, sounds and documents are checked, never changed. A file whose
 * structure cannot be read is refused: what cannot be checked does not
 * pass. Pure: web APIs and `file-type`.
 */

import {
  MAPO_AI_MEDIA_CLEANED,
  type MapoAiMediaCleaned,
  type MapoAiMediaKind,
  type MapoAiMediaRefusal,
} from "../../../shared/media";
import { cleanGif } from "./gif";
import { cleanHeif } from "./isobmff";
import { cleanJpeg } from "./jpeg";
import { documentRefusal } from "./office";
import { PDF_CHECK_LIMITS, type PdfCheckLimits, pdfRefusal } from "./pdf";
import { cleanPng } from "./png";
import { rtfRefusal } from "./rtf";
import { type MediaFormat, type MediaFormatId, sniffMedia } from "./sniff";
import type { CleanedImage } from "./types";
import { cleanWebp } from "./webp";

/** How much a media file may hold. */
export interface MediaCheckLimits extends PdfCheckLimits {
  /** Pixels of an image, its width by its height: an animation's canvas. */
  maxPixels: number;
  /** Frames of an animated image. */
  maxFrames: number;
}

/** The limits, unless the caller says otherwise. */
export const MEDIA_CHECK_LIMITS: MediaCheckLimits = {
  ...PDF_CHECK_LIMITS,
  maxPixels: 50_000_000,
  maxFrames: 500,
};

/** A media file that passed its checks. */
export interface CheckedMedia {
  status: "ok";
  /** Its family: the one it said it was, when it said one. */
  kind: MapoAiMediaKind;
  /** The format its bytes make. */
  format: MediaFormat;
  /** Its bytes, cleaned for an image, as they were for any other file. */
  bytes: Uint8Array;
  /** What the cleaning took away, in the order of `MAPO_AI_MEDIA_CLEANED`. */
  cleaned: MapoAiMediaCleaned[];
}

/** What the checks say of a media file. */
export type MediaCheckResult =
  | CheckedMedia
  | { status: "refused"; reason: MapoAiMediaRefusal };

/** What the caller knows of a media file. */
export interface MediaCheckOptions {
  /**
   * The family it says it is: from its name, from the tag of the page that
   * shows it. A file of another family is refused (`not-image`…).
   */
  kind?: MapoAiMediaKind;
  limits?: Partial<MediaCheckLimits>;
}

/** The cleaner of each image format. */
const CLEANERS: Partial<
  Record<MediaFormatId, (input: Uint8Array) => CleanedImage>
> = {
  jpeg: cleanJpeg,
  png: cleanPng,
  gif: cleanGif,
  webp: cleanWebp,
  avif: cleanHeif,
  heic: cleanHeif,
  heif: cleanHeif,
};
/** The documents built on a ZIP, whose parts may run code. */
const ZIP_DOCUMENTS = new Set<MediaFormatId>([
  "docx",
  "xlsx",
  "pptx",
  "odt",
  "ods",
  "odp",
]);

/**
 * Checks a media file, and cleans it when it is an image. Never throws:
 * a file that cannot be read is `unreadable`.
 */
export async function checkMediaFile(
  input: Uint8Array,
  options: MediaCheckOptions = {},
): Promise<MediaCheckResult> {
  const limits = { ...MEDIA_CHECK_LIMITS, ...options.limits };
  const refused = (reason: MapoAiMediaRefusal): MediaCheckResult => ({
    status: "refused",
    reason,
  });
  if (input.byteLength === 0) return refused("empty");
  try {
    const sniffed = await sniffMedia(input);
    if (sniffed.status === "refused") {
      return refused(
        kindRefusal(options.kind, sniffed.kinds) ?? sniffed.reason,
      );
    }
    const format = sniffed.format;

    const wrongKind = kindRefusal(options.kind, format.kinds);
    if (wrongKind) return refused(wrongKind);
    const kind = options.kind ?? format.kinds[0] ?? "document";
    const ok = (
      bytes: Uint8Array,
      cleaned: Set<MapoAiMediaCleaned> = new Set(),
    ): MediaCheckResult => ({
      status: "ok",
      kind,
      format,
      bytes,
      cleaned: MAPO_AI_MEDIA_CLEANED.filter((what) => cleaned.has(what)),
    });

    const clean = CLEANERS[format.id];
    if (clean) {
      const image = clean(input);
      if (image.width * image.height > limits.maxPixels)
        return refused("pixels");
      if (image.frames > limits.maxFrames) return refused("frames");
      return ok(image.bytes, image.cleaned);
    }
    if (format.id === "pdf") {
      const refusal = await pdfRefusal(input, limits);
      return refusal ? refused(refusal) : ok(input);
    }
    if (format.id === "rtf") {
      const refusal = rtfRefusal(input);
      return refusal ? refused(refusal) : ok(input);
    }
    if (ZIP_DOCUMENTS.has(format.id)) {
      const refusal = await documentRefusal(input);
      return refusal ? refused(refusal) : ok(input);
    }
    return ok(input);
  } catch {
    return refused("unreadable");
  }
}

/**
 * The refusal of a file that says it is one family and whose bytes make
 * another; `undefined` when it says none, or one its bytes make.
 */
function kindRefusal(
  said: MapoAiMediaKind | undefined,
  kinds: readonly MapoAiMediaKind[],
): MapoAiMediaRefusal | undefined {
  if (!said) return undefined;
  if (kinds.includes(said)) return undefined;
  return `not-${said}`;
}
