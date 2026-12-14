/**
 * The cleaning of a PNG, without decoding it: its chunks are read one by
 * one and those that do not show the image are left out. What stays: the
 * header, the palette, the image data, the transparency, the color chunks
 * (gamma, chromaticities, ICC profile, sRGB, CICP, HDR) and an APNG's
 * animation, byte for byte with their CRCs. What goes: the text chunks,
 * Exif (an Exif with the orientation alone takes its place when the image
 * is turned), the time, the other ancillary chunks, and whatever follows
 * the end. An unknown critical chunk is a PNG no decoder of the web shows
 * as it was meant. Pure.
 */

import type { MapoAiMediaCleaned } from "../../../shared/media";
import {
  ByteReader,
  MediaFormatError,
  concat,
  crc32,
  latin1,
  startsWith,
} from "./bytes";
import { exifFacts, orientationTiff, tiffOf } from "./exif";
import type { CleanedImage } from "./types";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
/** The chunks a decoder needs. */
const CRITICAL = new Set(["IHDR", "PLTE", "IDAT", "IEND"]);
/** The ancillary chunks that change how the image shows. */
const SHOWN = new Set([
  "tRNS",
  "cHRM",
  "gAMA",
  "iCCP",
  "sBIT",
  "sRGB",
  "cICP",
  "mDCV",
  "cLLI",
  "acTL",
  "fcTL",
  "fdAT",
]);
/** The keyword of an `iTXt` chunk that holds XMP. */
const XMP_KEYWORD = latin1("XML:com.adobe.xmp\0");
/** The largest length a chunk may say. */
const MAX_CHUNK = 0x7fffffff;

/**
 * A PNG without what does not show it.
 * @throws MediaFormatError for a file that is no PNG, that ends before its
 *   `IEND`, or that has an unknown critical chunk
 */
export function cleanPng(input: Uint8Array): CleanedImage {
  const reader = new ByteReader(input);
  if (!reader.has(0, SIGNATURE))
    throw new MediaFormatError("The file is no PNG");
  const kept: Uint8Array[] = [input.subarray(0, SIGNATURE.length)];
  const cleaned = new Set<MapoAiMediaCleaned>();
  let width = 0;
  let height = 0;
  let frames = 1;
  let isOrientationKept = false;
  let isFirst = true;
  let at: number = SIGNATURE.length;
  for (;;) {
    const length = reader.u32(at);
    if (length > MAX_CHUNK) throw new MediaFormatError("A chunk too long");
    const type = reader.text(at + 4, 4);
    if (!/^[A-Za-z]{4}$/.test(type)) {
      throw new MediaFormatError("A chunk with no name");
    }
    const end = at + 12 + length;
    reader.need(at, 12 + length);
    const chunk = input.subarray(at, end);
    const data = input.subarray(at + 8, at + 8 + length);
    if (isFirst) {
      if (type !== "IHDR" || length < 8) {
        throw new MediaFormatError("A PNG that does not start with IHDR");
      }
      width = reader.u32(at + 8);
      height = reader.u32(at + 12);
      isFirst = false;
    }
    if (type === "IEND") {
      kept.push(chunk);
      at = end;
      break;
    }
    if (type === "acTL") frames = reader.u32(at + 8);
    const isCritical = type.charCodeAt(0) < 0x61;
    if (CRITICAL.has(type) || SHOWN.has(type)) kept.push(chunk);
    else if (isCritical) {
      throw new MediaFormatError(`A critical chunk no decoder knows: ${type}`);
    } else if (type === "eXIf") {
      const facts = exifFacts(tiffOf(data));
      cleaned.add("exif");
      if (facts.hasGps) cleaned.add("gps");
      const orientation = facts.orientation;
      if (orientation && !isOrientationKept) {
        kept.push(pngChunk("eXIf", orientationTiff(orientation)));
        isOrientationKept = true;
      }
    } else if (type === "iTXt") {
      cleaned.add(startsWith(data, XMP_KEYWORD) ? "xmp" : "text");
    } else if (type === "tEXt" || type === "zTXt") cleaned.add("text");
    else cleaned.add("other");
    at = end;
  }
  if (at < input.byteLength) cleaned.add("trailing");
  return { bytes: concat(kept), width, height, frames, cleaned };
}

/** A chunk of `type` with `data`, its length and its CRC. */
function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.byteLength);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.byteLength);
  chunk.set(latin1(type), 4);
  chunk.set(data, 8);
  view.setUint32(
    8 + data.byteLength,
    crc32(chunk.subarray(4, 8 + data.byteLength)),
  );
  return chunk;
}
