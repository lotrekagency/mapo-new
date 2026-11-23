/**
 * The cleaning of a WebP, without decoding it: its RIFF chunks are read
 * one by one and those that do not show the image are left out. What
 * stays: the image data (lossy or lossless), the alpha, the extended
 * header, the ICC profile and an animation's frames. What goes: EXIF, XMP,
 * unknown chunks and whatever follows the RIFF; the extended header stops
 * announcing what went, and the RIFF its old size. A turned image keeps
 * its orientation in an EXIF chunk of its own, where EXIF was, as JPEG and
 * PNG do. A WebP without image data is refused. Pure.
 */

import type { MapoAiMediaCleaned } from "../../../shared/media";
import { ByteReader, MediaFormatError, concat, latin1 } from "./bytes";
import { exifFacts, orientationTiff, tiffOf } from "./exif";
import type { CleanedImage } from "./types";

/** The chunks that show the image. */
const SHOWN = new Set(["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF", "ICCP"]);
/** The chunks that hold image data: a frame, lossy or lossless, or an animation's. */
const IMAGE_DATA = new Set(["VP8 ", "VP8L", "ANMF"]);
/** The flags of the extended header that announce Exif and XMP. */
const EXIF_FLAG = 0x08;
const XMP_FLAG = 0x04;

/**
 * A WebP without what does not show it.
 * @throws MediaFormatError for a file that is no WebP, whose chunks cannot
 *   be read, or without image data
 */
export function cleanWebp(input: Uint8Array): CleanedImage {
  const reader = new ByteReader(input);
  const isWebp = reader.has(0, "RIFF") && reader.has(8, "WEBP");
  if (!isWebp) throw new MediaFormatError("The file is no WebP");
  const riffEnd = 8 + reader.u32(4, true);
  reader.need(0, riffEnd);
  const kept: Uint8Array[] = [];
  const cleaned = new Set<MapoAiMediaCleaned>();
  let width = 0;
  let height = 0;
  let frames = 0;
  let hasImage = false;
  let extended: Uint8Array | undefined;
  let isTurned = false;
  let at = 12;
  while (at < riffEnd) {
    const type = reader.text(at, 4);
    const size = reader.u32(at + 4, true);
    const padded = size + (size % 2);
    const end = at + 8 + padded;
    if (end > riffEnd) throw new MediaFormatError("A chunk past the RIFF");
    const isFirst = at === 12;
    if (isFirst) {
      const dimensions = imageSize(reader, type, at + 8);
      width = dimensions.width;
      height = dimensions.height;
    }
    if (type === "ANMF") frames += 1;
    if (IMAGE_DATA.has(type)) hasImage = true;
    if (SHOWN.has(type)) {
      const chunk = input.slice(at, end);
      if (type === "VP8X") {
        chunk[8] = (chunk[8] ?? 0) & ~(EXIF_FLAG | XMP_FLAG);
        extended = chunk;
      }
      kept.push(chunk);
    } else if (type === "EXIF") {
      const facts = exifFacts(tiffOf(input.subarray(at + 8, at + 8 + size)));
      cleaned.add("exif");
      if (facts.hasGps) cleaned.add("gps");
      // Only an extended WebP may carry EXIF: its header announces it.
      if (facts.orientation && extended && !isTurned) {
        kept.push(orientationChunk(facts.orientation));
        isTurned = true;
      }
    } else if (type === "XMP ") cleaned.add("xmp");
    else cleaned.add("other");
    at = end;
  }
  if (!hasImage) throw new MediaFormatError("A WebP without its image");
  if (extended && isTurned) extended[8] = (extended[8] ?? 0) | EXIF_FLAG;
  if (riffEnd < input.byteLength) cleaned.add("trailing");
  const body = concat(kept);
  const header = new Uint8Array(12);
  header.set(latin1("RIFF"), 0);
  new DataView(header.buffer).setUint32(4, 4 + body.byteLength, true);
  header.set(latin1("WEBP"), 8);
  return {
    bytes: concat([header, body]),
    width,
    height,
    frames: Math.max(frames, 1),
    cleaned,
  };
}

/** An EXIF chunk that holds the orientation alone. */
function orientationChunk(orientation: number): Uint8Array {
  const tiff = orientationTiff(orientation);
  const chunk = new Uint8Array(8 + tiff.byteLength);
  chunk.set(latin1("EXIF"), 0);
  new DataView(chunk.buffer).setUint32(4, tiff.byteLength, true);
  chunk.set(tiff, 8);
  return chunk;
}

/**
 * The size the first chunk gives: the canvas of the extended header, or
 * the frame of a lossy or lossless image.
 * @throws MediaFormatError for any other first chunk
 */
function imageSize(
  reader: ByteReader,
  type: string,
  data: number,
): { width: number; height: number } {
  if (type === "VP8X") {
    return {
      width: 1 + reader.u24le(data + 4),
      height: 1 + reader.u24le(data + 7),
    };
  }
  if (type === "VP8 ") {
    const hasStartCode = reader.has(data + 3, [0x9d, 0x01, 0x2a]);
    if (!hasStartCode)
      throw new MediaFormatError("A lossy frame without its start");
    return {
      width: reader.u16(data + 6, true) & 0x3fff,
      height: reader.u16(data + 8, true) & 0x3fff,
    };
  }
  if (type === "VP8L") {
    if (reader.u8(data) !== 0x2f)
      throw new MediaFormatError("A lossless frame without its signature");
    const bits = reader.u32(data + 1, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  throw new MediaFormatError(`A WebP that starts with ${type}`);
}
