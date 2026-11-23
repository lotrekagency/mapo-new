/**
 * The Exif block of an image, as the cleaning needs it: the orientation it
 * keeps, whether the block held a position (so the cleaning can say it took
 * one away), and the smallest block that holds the orientation alone. An
 * Exif block is a TIFF structure: a byte order, the number 42, and
 * directories of tagged values. Pure.
 */

import { ByteReader, latin1, startsWith } from "./bytes";

/** The tag of the orientation, in the first directory. */
const ORIENTATION = 0x0112;
/** The tag that points to the GPS directory. */
const GPS_POINTER = 0x8825;
/** What some writers put before the TIFF structure of an Exif block. */
const EXIF_HEADER = latin1("Exif\0\0");
/** The type of a 16-bit value. */
const SHORT = 3;
/** The most entries a directory is read for. */
const MAX_ENTRIES = 1000;

/** What the cleaning reads in an Exif block. */
export interface ExifFacts {
  /** How the image is turned, 2 to 8; absent for the normal 1, or none. */
  orientation?: number;
  /** Whether it points to a GPS directory. */
  hasGps: boolean;
}

/**
 * The orientation and the GPS pointer of the first directory of a TIFF
 * structure: an Exif block after its `Exif\0\0`. A structure that cannot
 * be read has neither; a directory cut short gives what its whole entries
 * say.
 */
export function exifFacts(tiff: Uint8Array): ExifFacts {
  try {
    return readFacts(new ByteReader(tiff));
  } catch {
    return { hasGps: false };
  }
}

function readFacts(reader: ByteReader): ExifFacts {
  const order = reader.text(0, 2);
  const isLittle = order === "II";
  const isBig = order === "MM";
  if (!isLittle && !isBig) return { hasGps: false };
  if (reader.u16(2, isLittle) !== 42) return { hasGps: false };
  const directory = reader.u32(4, isLittle);
  const count = Math.min(reader.u16(directory, isLittle), MAX_ENTRIES);
  let orientation: number | undefined;
  let hasGps = false;
  for (let index = 0; index < count; index += 1) {
    const entry = directory + 2 + index * 12;
    const isWhole = entry + 12 <= reader.bytes.byteLength;
    if (!isWhole) break;
    const tag = reader.u16(entry, isLittle);
    if (tag === GPS_POINTER) hasGps = reader.u32(entry + 8, isLittle) !== 0;
    const isOrientation =
      tag === ORIENTATION && reader.u16(entry + 2, isLittle) === SHORT;
    if (!isOrientation) continue;
    const value = reader.u16(entry + 8, isLittle);
    const isTurned = value >= 2 && value <= 8;
    if (isTurned) orientation = value;
  }
  return { ...(orientation ? { orientation } : {}), hasGps };
}

/** An Exif block's TIFF structure, without the `Exif\0\0` some writers put first. */
export function tiffOf(block: Uint8Array): Uint8Array {
  const hasHeader = startsWith(block, EXIF_HEADER);
  return hasHeader ? block.subarray(EXIF_HEADER.byteLength) : block;
}

/**
 * The smallest TIFF structure that says how an image is turned: one
 * directory with the orientation alone, big-endian. The cleaning writes it
 * where the Exif block was, so the image shows as it did.
 */
export function orientationTiff(orientation: number): Uint8Array {
  const tiff = new Uint8Array(26);
  const view = new DataView(tiff.buffer);
  tiff.set([0x4d, 0x4d], 0);
  view.setUint16(2, 42);
  view.setUint32(4, 8);
  view.setUint16(8, 1);
  view.setUint16(10, ORIENTATION);
  view.setUint16(12, SHORT);
  view.setUint32(14, 1);
  view.setUint16(18, orientation);
  view.setUint32(22, 0);
  return tiff;
}
