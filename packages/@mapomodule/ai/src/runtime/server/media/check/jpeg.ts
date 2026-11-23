/**
 * The cleaning of a JPEG, without decoding it: its segments are read one
 * by one and those that do not show the image are left out. What stays:
 * the JFIF header, the color profile, Adobe's color transform, the tables,
 * the frame and the scans, with their data byte for byte, so the pixels
 * are the same. What goes: Exif (an Exif with the orientation alone takes
 * its place when the image is turned), XMP, IPTC and Photoshop's blocks,
 * comments, the other applications' blocks, and whatever follows the end
 * of the image, such as the second image of an MPO. Pure.
 */

import type { MapoAiMediaCleaned } from "../../../shared/media";
import {
  ByteReader,
  MediaFormatError,
  concat,
  latin1,
  startsWith,
} from "./bytes";
import { exifFacts, orientationTiff } from "./exif";
import type { CleanedImage } from "./types";

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const COM = 0xfe;
const APP0 = 0xe0;
const APP1 = 0xe1;
const APP2 = 0xe2;
const APP13 = 0xed;
const APP14 = 0xee;
const APP15 = 0xef;
/** The tables and the markers a decoder reads besides the frame and the scans. */
const TABLES = new Set([
  0xc4, // DHT, Huffman tables
  0xcc, // DAC, arithmetic coding
  0xdb, // DQT, quantization tables
  0xdc, // DNL, number of lines
  0xdd, // DRI, restart interval
  0xde, // DHP, hierarchical progression
  0xdf, // EXP, expansion
]);

const JFIF = latin1("JFIF\0");
const EXIF = latin1("Exif\0\0");
const XMP = latin1("http://ns.adobe.com/xap/1.0/\0");
const XMP_EXTENSION = latin1("http://ns.adobe.com/xmp/extension/\0");
const ICC = latin1("ICC_PROFILE\0");
const ADOBE = latin1("Adobe");

/**
 * A JPEG without what does not show it.
 * @throws MediaFormatError for a file that is no JPEG, that ends before
 *   its end marker, or whose segments cannot be read
 */
export function cleanJpeg(input: Uint8Array): CleanedImage {
  const reader = new ByteReader(input);
  const isJpeg = reader.has(0, [0xff, SOI]);
  if (!isJpeg) throw new MediaFormatError("The file is no JPEG");
  const kept: Uint8Array[] = [input.subarray(0, 2)];
  const cleaned = new Set<MapoAiMediaCleaned>();
  let width = 0;
  let height = 0;
  let isOrientationKept = false;
  let at = 2;
  for (;;) {
    if (reader.u8(at) !== 0xff) {
      throw new MediaFormatError("Bytes between the segments of a JPEG");
    }
    // Fill bytes: any number of 0xFF before a marker.
    while (reader.u8(at + 1) === 0xff) at += 1;
    const marker = reader.u8(at + 1);
    if (marker === EOI) {
      kept.push(input.subarray(at, at + 2));
      at += 2;
      break;
    }
    const isStandalone = marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
    if (isStandalone) {
      kept.push(input.subarray(at, at + 2));
      at += 2;
      continue;
    }
    if (marker === SOI) throw new MediaFormatError("A second start of image");
    const length = reader.u16(at + 2);
    if (length < 2)
      throw new MediaFormatError("A segment shorter than its size");
    const end = at + 2 + length;
    reader.need(at, 2 + length);
    const segment = input.subarray(at, end);
    const payload = input.subarray(at + 4, end);

    if (marker === SOS) {
      kept.push(segment);
      const dataEnd = scanDataEnd(input, end);
      kept.push(input.subarray(end, dataEnd));
      at = dataEnd;
      continue;
    }
    if (isFrame(marker)) {
      const isFirstFrame = width === 0 && height === 0;
      if (isFirstFrame) {
        height = reader.u16(at + 5);
        width = reader.u16(at + 7);
      }
      kept.push(segment);
      at = end;
      continue;
    }
    if (TABLES.has(marker)) {
      kept.push(segment);
      at = end;
      continue;
    }
    if (marker === COM) {
      cleaned.add("comment");
      at = end;
      continue;
    }
    const isApplication = marker >= APP0 && marker <= APP15;
    if (!isApplication) {
      throw new MediaFormatError(
        `A segment no decoder of the web reads: ${marker}`,
      );
    }
    const fate = applicationFate(marker, payload);
    if (fate === "keep") kept.push(segment);
    else if (fate === "exif") {
      const facts = exifFacts(payload.subarray(EXIF.byteLength));
      cleaned.add("exif");
      if (facts.hasGps) cleaned.add("gps");
      const orientation = facts.orientation;
      if (orientation && !isOrientationKept) {
        kept.push(exifSegment(orientation));
        isOrientationKept = true;
      }
    } else cleaned.add(fate);
    at = end;
  }
  if (at < input.byteLength) cleaned.add("trailing");
  const hasSize = width > 0 && height > 0;
  if (!hasSize) throw new MediaFormatError("A JPEG without its size");
  return { bytes: concat(kept), width, height, frames: 1, cleaned };
}

/** Whether a marker starts a frame (SOF0–SOF15, but DHT, JPG and DAC). */
function isFrame(marker: number): boolean {
  const isInRange = marker >= 0xc0 && marker <= 0xcf;
  const isOther = marker === 0xc4 || marker === 0xc8 || marker === 0xcc;
  return isInRange && !isOther;
}

/** What happens to an application's segment: kept, or what its leaving takes away. */
function applicationFate(
  marker: number,
  payload: Uint8Array,
): "keep" | "exif" | MapoAiMediaCleaned {
  if (marker === APP0) return startsWith(payload, JFIF) ? "keep" : "other";
  if (marker === APP1) {
    if (startsWith(payload, EXIF)) return "exif";
    const isXmp =
      startsWith(payload, XMP) || startsWith(payload, XMP_EXTENSION);
    return isXmp ? "xmp" : "other";
  }
  if (marker === APP2) return startsWith(payload, ICC) ? "keep" : "other";
  if (marker === APP13) return "iptc";
  if (marker === APP14) return startsWith(payload, ADOBE) ? "keep" : "other";
  return "other";
}

/**
 * Where the data of a scan ends: at the first marker that is not a byte
 * stuffed in the data (0xFF 0x00) or a restart (0xFF 0xD0–0xD7).
 * @throws MediaFormatError when the file ends first
 */
function scanDataEnd(input: Uint8Array, from: number): number {
  let at = from;
  for (;;) {
    const mark = input.indexOf(0xff, at);
    const hasNext = mark >= 0 && mark + 1 < input.byteLength;
    if (!hasNext) throw new MediaFormatError("A JPEG that ends in its data");
    const next = input[mark + 1] ?? 0;
    const isStuffed = next === 0x00;
    const isRestart = next >= 0xd0 && next <= 0xd7;
    const isFill = next === 0xff;
    if (isStuffed || isRestart) at = mark + 2;
    else if (isFill) at = mark + 1;
    else return mark;
  }
}

/** An APP1 segment with an Exif block that holds the orientation alone. */
function exifSegment(orientation: number): Uint8Array {
  const tiff = orientationTiff(orientation);
  const length = 2 + EXIF.byteLength + tiff.byteLength;
  const segment = new Uint8Array(2 + length);
  segment.set([0xff, APP1, length >> 8, length & 0xff], 0);
  segment.set(EXIF, 4);
  segment.set(tiff, 4 + EXIF.byteLength);
  return segment;
}
