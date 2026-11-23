/**
 * The cleaning of a GIF, without decoding it: its blocks are read one by
 * one and those that do not show the image are left out. What stays: the
 * header, the color tables, the frames with their data and their timing
 * (graphic control), and the loop of an animation. What goes: comments,
 * plain text, the other applications' blocks (XMP among them) and
 * whatever follows the end. Pure.
 */

import type { MapoAiMediaCleaned } from "../../../shared/media";
import { ByteReader, MediaFormatError, concat } from "./bytes";
import type { CleanedImage } from "./types";

const IMAGE = 0x2c;
const EXTENSION = 0x21;
const TRAILER = 0x3b;
const GRAPHIC_CONTROL = 0xf9;
const COMMENT = 0xfe;
const PLAIN_TEXT = 0x01;
const APPLICATION = 0xff;
/** The applications whose block says how an animation loops. */
const LOOPS = new Set(["NETSCAPE2.0", "ANIMEXTS1.0"]);
const XMP_APPLICATION = "XMP DataXMP";

/**
 * A GIF without what does not show it. A GIF that ends after its frames
 * without its trailer, as some writers leave it, gets one.
 * @throws MediaFormatError for a file that is no GIF, or whose blocks
 *   cannot be read
 */
export function cleanGif(input: Uint8Array): CleanedImage {
  const reader = new ByteReader(input);
  const isGif = reader.has(0, "GIF87a") || reader.has(0, "GIF89a");
  if (!isGif) throw new MediaFormatError("The file is no GIF");
  const width = reader.u16(6, true);
  const height = reader.u16(8, true);
  const screen = reader.u8(10);
  const header = 13 + colorTableBytes(screen);
  reader.need(0, header);
  const kept: Uint8Array[] = [input.subarray(0, header)];
  const cleaned = new Set<MapoAiMediaCleaned>();
  let frames = 0;
  let at = header;
  for (;;) {
    const isEnded = at >= input.byteLength;
    if (isEnded) {
      if (frames === 0) throw new MediaFormatError("A GIF without frames");
      kept.push(Uint8Array.of(TRAILER));
      break;
    }
    const block = reader.u8(at);
    if (block === TRAILER) {
      kept.push(input.subarray(at, at + 1));
      at += 1;
      break;
    }
    if (block === IMAGE) {
      const packed = reader.u8(at + 9);
      const data = at + 10 + colorTableBytes(packed) + 1;
      const end = afterSubBlocks(reader, data);
      kept.push(input.subarray(at, end));
      frames += 1;
      at = end;
      continue;
    }
    if (block !== EXTENSION) {
      throw new MediaFormatError(`A block no decoder knows: ${block}`);
    }
    const label = reader.u8(at + 1);
    const end = afterSubBlocks(reader, at + 2);
    const fate = extensionFate(reader, at, label);
    if (fate === "keep") kept.push(input.subarray(at, end));
    else cleaned.add(fate);
    at = end;
  }
  if (at < input.byteLength) cleaned.add("trailing");
  return { bytes: concat(kept), width, height, frames, cleaned };
}

/** The bytes of the color table a packed field announces, if any. */
function colorTableBytes(packed: number): number {
  const hasTable = (packed & 0x80) !== 0;
  return hasTable ? 3 * 2 ** ((packed & 0x07) + 1) : 0;
}

/** Where a run of data sub-blocks ends: after the empty one that closes it. */
function afterSubBlocks(reader: ByteReader, from: number): number {
  let at = from;
  for (;;) {
    const size = reader.u8(at);
    at += 1;
    if (size === 0) return at;
    reader.need(at, size);
    at += size;
  }
}

/** What happens to an extension: kept, or what its leaving takes away. */
function extensionFate(
  reader: ByteReader,
  at: number,
  label: number,
): "keep" | MapoAiMediaCleaned {
  if (label === GRAPHIC_CONTROL) return "keep";
  if (label === COMMENT) return "comment";
  if (label === PLAIN_TEXT) return "text";
  if (label !== APPLICATION) return "other";
  const hasIdentifier = reader.u8(at + 2) === 11;
  const identifier = hasIdentifier ? reader.text(at + 3, 11) : "";
  if (LOOPS.has(identifier)) return "keep";
  return identifier === XMP_APPLICATION ? "xmp" : "other";
}
