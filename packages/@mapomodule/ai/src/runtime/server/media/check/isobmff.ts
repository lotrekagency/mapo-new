/**
 * The cleaning of an AVIF or HEIC image in place: files built of ISO
 * boxes (ISOBMFF). Its Exif and XMP are items whose bytes the `iloc` box
 * points to, inside `mdat` or `idat`: the cleaning writes neutral bytes of
 * the same length over them, range by range, so no box moves and no
 * position changes, and the image, its rotation (`irot`, `imir`) included,
 * shows as it did. Metadata that overlaps itself or the image's data is
 * refused: written over, it would cost more than the file, or change the
 * image. The boxes other programs keep their data in (`uuid`, and `udta`
 * and `meta` in an image sequence's `moov` and tracks) become `free` boxes
 * of the same length, filled with zeros. Its size comes from the `ispe`
 * properties, an image sequence's frames from its tracks' sample tables.
 * Pure.
 */

import type { MapoAiMediaCleaned } from "../../../shared/media";
import { ByteReader, MediaFormatError, concat, latin1 } from "./bytes";
import { exifFacts } from "./exif";
import type { CleanedImage } from "./types";

/** The most boxes read in one box, or at the top of the file. */
const MAX_BOXES = 10_000;
/** The most items and extents read in `iinf` and `iloc`. */
const MAX_ITEMS = 10_000;
const MAX_EXTENTS = 1_000;
/** The most extents read in `iloc`, all its items together. */
const MAX_ALL_EXTENTS = 100_000;
/** The most bytes of an Exif item read for its facts. */
const MAX_EXIF_BYTES = 16 * 1024 * 1024;
/** The media type of an XMP item. */
const XMP_TYPE = "application/rdf+xml";
/** An empty Exif item: the offset of its TIFF header (0), then a TIFF header with an empty directory. */
const EMPTY_EXIF = new Uint8Array([
  0, 0, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0,
]);
/** An empty XMP packet's start and end, the spaces XMP allows between. */
const XMP_HEAD = new TextEncoder().encode(
  '<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"></x:xmpmeta>',
);
const XMP_TAIL = latin1('<?xpacket end="w"?>');
/** The type a box of another program becomes. */
const FREE = latin1("free");
/** The user type of a `uuid` box that holds XMP. */
const XMP_UUID = "be7acfcb97a942e89c71999491e3afac";

/** A box: its type, where it starts, where its content starts, where it ends. */
interface Box {
  type: string;
  start: number;
  body: number;
  end: number;
}

/** The boxes inside `from`–`to`, one after the other. */
function* boxesIn(
  reader: ByteReader,
  from: number,
  to: number,
): Generator<Box> {
  let at = from;
  let count = 0;
  while (at < to) {
    count += 1;
    if (count > MAX_BOXES) throw new MediaFormatError("Too many boxes");
    let size = reader.u32(at);
    const type = reader.text(at + 4, 4);
    let body = at + 8;
    if (size === 1) {
      size = reader.uint(at + 8, 8);
      body = at + 16;
    } else if (size === 0) size = to - at;
    if (type === "uuid") body += 16;
    const end = at + size;
    const isInside = size >= body - at && end <= to;
    if (!isInside) throw new MediaFormatError(`The box ${type} does not fit`);
    yield { type, start: at, body, end };
    at = end;
  }
}

/** The first box of `type` inside `parent`; `undefined` when there is none. */
function childOf(
  reader: ByteReader,
  parent: Box,
  type: string,
  skip = 0,
): Box | undefined {
  for (const box of boxesIn(reader, parent.body + skip, parent.end)) {
    if (box.type === type) return box;
  }
  return undefined;
}

/** An item of `iinf`, and what it holds when it is Exif or XMP. */
interface ItemInfo {
  id: number;
  what?: "exif" | "xmp";
}

/** An item that holds Exif or XMP. */
type MetadataItem = Required<ItemInfo>;

/** Where some bytes are in the file. */
interface Range {
  start: number;
  length: number;
}

/** Where an item's bytes are, as `iloc` says. */
interface ItemLocation {
  method: number;
  dataReference: number;
  baseOffset: number;
  extents: { offset: number; length: number }[];
}

/**
 * An AVIF or HEIC image whose Exif and XMP are written over with neutral
 * bytes of the same length: a copy, the file it was read from untouched.
 * @throws MediaFormatError for a file whose boxes, items or locations
 *   cannot be read, an id given to two items, a metadata item made of
 *   other items or that overlaps another item, or an image without its size
 */
export function cleanHeif(input: Uint8Array): CleanedImage {
  const reader = new ByteReader(input);
  const top: Box[] = [];
  for (const box of boxesIn(reader, 0, input.byteLength)) top.push(box);
  const meta = top.find((box) => box.type === "meta");
  if (!meta) throw new MediaFormatError("An image without its meta box");
  const output = input.slice();
  const cleaned = new Set<MapoAiMediaCleaned>();

  const infos = itemInfos(reader, meta);
  const locations = itemLocations(reader, meta);
  const idat = childOf(reader, meta, "idat", 4);
  const metadata: { item: MetadataItem; ranges: Range[] }[] = [];
  for (const info of infos) {
    const location = locations.get(info.id);
    if (!info.what || !location) continue;
    const item = { id: info.id, what: info.what };
    metadata.push({ item, ranges: rangesOf(location, idat, input.byteLength) });
  }
  refuseOverlaps(
    metadata.flatMap(({ ranges }) => ranges),
    otherRanges(locations, metadata, idat, input.byteLength),
  );
  for (const { item, ranges } of metadata) {
    if (item.what === "exif") {
      const facts = exifItemFacts(input, ranges);
      cleaned.add("exif");
      if (facts.hasGps) cleaned.add("gps");
      writeNeutral(output, ranges, EMPTY_EXIF, 0, new Uint8Array(0));
    } else {
      cleaned.add("xmp");
      writeNeutral(output, ranges, XMP_HEAD, 0x20, XMP_TAIL);
    }
  }
  for (const box of otherPrograms(reader, top)) {
    output.set(FREE, box.start + 4);
    output.fill(0, headerEnd(box), box.end);
    const isXmp = box.type === "uuid" && uuidOf(reader, box) === XMP_UUID;
    cleaned.add(isXmp ? "xmp" : "other");
  }

  const size = largestImage(reader, meta);
  const moov = top.find((box) => box.type === "moov");
  const frames = moov ? sequenceFrames(reader, moov) : 1;
  return {
    bytes: output,
    width: size.width,
    height: size.height,
    frames,
    cleaned,
  };
}

/**
 * The items of `iinf`, with those that hold Exif (`Exif`) or XMP (`mime`,
 * `application/rdf+xml`) told apart.
 * @throws MediaFormatError for an id given to two items
 */
function itemInfos(reader: ByteReader, meta: Box): ItemInfo[] {
  const iinf = childOf(reader, meta, "iinf", 4);
  if (!iinf) return [];
  const version = reader.u8(iinf.body);
  const count =
    version === 0 ? reader.u16(iinf.body + 4) : reader.u32(iinf.body + 4);
  if (count > MAX_ITEMS) throw new MediaFormatError("Too many items");
  const first = iinf.body + 4 + (version === 0 ? 2 : 4);
  const items: ItemInfo[] = [];
  const ids = new Set<number>();
  for (const infe of boxesIn(reader, first, iinf.end)) {
    if (infe.type !== "infe") continue;
    const item = itemInfo(reader, infe);
    if (ids.has(item.id)) {
      throw new MediaFormatError("An id given to two items");
    }
    ids.add(item.id);
    items.push(item);
  }
  return items;
}

/** An `infe` box: the item's id, and whether it holds Exif or XMP. */
function itemInfo(reader: ByteReader, infe: Box): ItemInfo {
  const version = reader.u8(infe.body);
  const at = infe.body + 4;
  if (version < 2) {
    // Versions 0 and 1 describe an item by its media type alone.
    const id = reader.u16(at);
    const name = cString(reader, at + 4, infe.end);
    const type = cString(reader, name.next, infe.end);
    return type.text === XMP_TYPE ? { id, what: "xmp" } : { id };
  }
  const isWide = version >= 3;
  const id = isWide ? reader.u32(at) : reader.u16(at);
  const typeAt = at + (isWide ? 4 : 2) + 2;
  const itemType = reader.text(typeAt, 4);
  if (itemType === "Exif") return { id, what: "exif" };
  if (itemType !== "mime") return { id };
  const name = cString(reader, typeAt + 4, infe.end);
  const contentType = cString(reader, name.next, infe.end);
  return contentType.text === XMP_TYPE ? { id, what: "xmp" } : { id };
}

/** A text ended by a zero byte, before `end`; where the next field starts. */
function cString(
  reader: ByteReader,
  from: number,
  end: number,
): { text: string; next: number } {
  const zero = reader.bytes.indexOf(0, from);
  const isInside = zero >= from && zero < end;
  if (!isInside) throw new MediaFormatError("A text without its end");
  return { text: reader.text(from, zero - from), next: zero + 1 };
}

/** Where each item's bytes are, as `iloc` says, by the item's id. */
function itemLocations(
  reader: ByteReader,
  meta: Box,
): Map<number, ItemLocation> {
  const iloc = childOf(reader, meta, "iloc", 4);
  const locations = new Map<number, ItemLocation>();
  if (!iloc) return locations;
  const version = reader.u8(iloc.body);
  if (version > 2)
    throw new MediaFormatError("An iloc box of a version not read here");
  let at = iloc.body + 4;
  const sizes = reader.u8(at);
  const more = reader.u8(at + 1);
  const offsetSize = sizes >> 4;
  const lengthSize = sizes & 0x0f;
  const baseOffsetSize = more >> 4;
  const indexSize = version === 0 ? 0 : more & 0x0f;
  at += 2;
  const count = version < 2 ? reader.u16(at) : reader.u32(at);
  at += version < 2 ? 2 : 4;
  if (count > MAX_ITEMS) throw new MediaFormatError("Too many items");
  // Extents of no bytes in `iloc` (sizes of 0) cost nothing to write and
  // a list each to read: their count has a bound of its own.
  let allExtents = 0;
  for (let index = 0; index < count; index += 1) {
    const id = version < 2 ? reader.u16(at) : reader.u32(at);
    at += version < 2 ? 2 : 4;
    let method = 0;
    if (version > 0) {
      method = reader.u16(at) & 0x0f;
      at += 2;
    }
    const dataReference = reader.u16(at);
    at += 2;
    const baseOffset = reader.uint(at, baseOffsetSize);
    at += baseOffsetSize;
    const extentCount = reader.u16(at);
    at += 2;
    allExtents += extentCount;
    const isOver = extentCount > MAX_EXTENTS || allExtents > MAX_ALL_EXTENTS;
    if (isOver) throw new MediaFormatError("Too many extents");
    const extents: { offset: number; length: number }[] = [];
    for (let extent = 0; extent < extentCount; extent += 1) {
      at += indexSize;
      const offset = reader.uint(at, offsetSize);
      at += offsetSize;
      const length = reader.uint(at, lengthSize);
      at += lengthSize;
      extents.push({ offset, length });
    }
    if (at > iloc.end)
      throw new MediaFormatError("The iloc box ends before its items");
    locations.set(id, { method, dataReference, baseOffset, extents });
  }
  return locations;
}

/**
 * Where an item's bytes are in the file: in the file itself (method 0) or
 * inside `idat` (method 1).
 * @throws MediaFormatError for an item made of other items (method 2), in
 *   another file, without a length, or outside the file
 */
function rangesOf(
  location: ItemLocation,
  idat: Box | undefined,
  fileLength: number,
): Range[] {
  if (location.dataReference !== 0) {
    throw new MediaFormatError("An item kept in another file");
  }
  const isInFile = location.method === 0;
  const isInIdat = location.method === 1 && idat !== undefined;
  if (!isInFile && !isInIdat) {
    throw new MediaFormatError("A metadata item not found by its position");
  }
  const origin = isInFile ? 0 : (idat?.body ?? 0);
  const limit = isInFile ? fileLength : (idat?.end ?? 0);
  return location.extents.map((extent) => {
    const start = origin + location.baseOffset + extent.offset;
    const isWithin =
      extent.length > 0 && start >= origin && start + extent.length <= limit;
    if (!isWithin)
      throw new MediaFormatError("A metadata item outside the file");
    return { start, length: extent.length };
  });
}

/**
 * Where the bytes of the items that hold no metadata are, as far as the
 * file and `idat` hold them: an extent of no length goes to their end.
 */
function otherRanges(
  locations: Map<number, ItemLocation>,
  metadata: { item: MetadataItem }[],
  idat: Box | undefined,
  fileLength: number,
): Range[] {
  const metadataIds = new Set(metadata.map(({ item }) => item.id));
  const ranges: Range[] = [];
  for (const [id, location] of locations) {
    const isInFile = location.method === 0;
    const isInIdat = location.method === 1 && idat !== undefined;
    const isHere = location.dataReference === 0 && (isInFile || isInIdat);
    if (metadataIds.has(id) || !isHere) continue;
    const origin = isInFile ? 0 : (idat?.body ?? 0);
    const limit = isInFile ? fileLength : (idat?.end ?? 0);
    for (const extent of location.extents) {
      const start = origin + location.baseOffset + extent.offset;
      const end = extent.length > 0 ? start + extent.length : limit;
      const length = Math.min(end, limit) - start;
      if (start < limit && length > 0) ranges.push({ start, length });
    }
  }
  return ranges;
}

/**
 * Refuses metadata whose ranges overlap one another or another item's:
 * written over, it would cost more than the file, or change the image.
 * @throws MediaFormatError for an overlap
 */
function refuseOverlaps(metadata: Range[], others: Range[]): void {
  const all = [
    ...metadata.map((range) => ({ ...range, isMetadata: true })),
    ...others.map((range) => ({ ...range, isMetadata: false })),
  ].sort((a, b) => a.start - b.start);
  let end = 0;
  let metadataEnd = 0;
  for (const range of all) {
    const overlaps = range.isMetadata
      ? range.start < end
      : range.start < metadataEnd;
    if (overlaps) {
      throw new MediaFormatError("Metadata that overlaps another item");
    }
    end = Math.max(end, range.start + range.length);
    if (range.isMetadata) {
      metadataEnd = Math.max(metadataEnd, range.start + range.length);
    }
  }
}

/** What an Exif item says: its bytes start with the offset of its TIFF header. */
function exifItemFacts(
  input: Uint8Array,
  ranges: Range[],
): { hasGps: boolean } {
  const total = ranges.reduce((sum, range) => sum + range.length, 0);
  if (total > MAX_EXIF_BYTES) return { hasGps: false };
  const payload = concat(
    ranges.map((range) =>
      input.subarray(range.start, range.start + range.length),
    ),
  );
  if (payload.byteLength < 4) return { hasGps: false };
  const offset = new DataView(payload.buffer).getUint32(0);
  const tiffStart = 4 + offset;
  if (tiffStart >= payload.byteLength) return { hasGps: false };
  return exifFacts(payload.subarray(tiffStart));
}

/**
 * Writes over the ranges, in order, a neutral item of their total length:
 * `head` first and `tail` last, `filler` between; `filler` alone where
 * they do not both fit. An empty Exif item is its TIFF header's offset (0)
 * and an empty directory, then zeros; an empty XMP packet is padded with
 * the spaces XMP allows. It is written range by range: nothing is built
 * at the item's length.
 */
function writeNeutral(
  output: Uint8Array,
  ranges: Range[],
  head: Uint8Array,
  filler: number,
  tail: Uint8Array,
): void {
  const total = ranges.reduce((sum, range) => sum + range.length, 0);
  const fits = head.byteLength + tail.byteLength <= total;
  const parts = fits
    ? [
        { bytes: head, at: 0 },
        { bytes: tail, at: total - tail.byteLength },
      ]
    : [];
  let position = 0;
  for (const range of ranges) {
    output.fill(filler, range.start, range.start + range.length);
    for (const part of parts) {
      const from = Math.max(position, part.at);
      const to = Math.min(
        position + range.length,
        part.at + part.bytes.byteLength,
      );
      if (from >= to) continue;
      output.set(
        part.bytes.subarray(from - part.at, to - part.at),
        range.start + from - position,
      );
    }
    position += range.length;
  }
}

/**
 * The boxes other programs keep their data in: `uuid` at the top of the
 * file, and `uuid`, `udta` and `meta` in an image sequence's `moov` and in
 * its tracks. The top `meta` is the image's own, and stays.
 */
function otherPrograms(reader: ByteReader, top: Box[]): Box[] {
  const found = top.filter((box) => box.type === "uuid" || box.type === "udta");
  const ofSequence = new Set(["uuid", "udta", "meta"]);
  for (const moov of top.filter((box) => box.type === "moov")) {
    for (const box of boxesIn(reader, moov.body, moov.end)) {
      if (ofSequence.has(box.type)) found.push(box);
      if (box.type !== "trak") continue;
      for (const inTrack of boxesIn(reader, box.body, box.end)) {
        if (ofSequence.has(inTrack.type)) found.push(inTrack);
      }
    }
  }
  return found;
}

/** Where a box's header ends: after its size and type, and its large size. */
function headerEnd(box: Box): number {
  return box.type === "uuid" ? box.body - 16 : box.body;
}

/** The user type of a `uuid` box, in hexadecimal. */
function uuidOf(reader: ByteReader, box: Box): string {
  return Array.from(reader.bytes.subarray(box.body - 16, box.body), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * The largest image the `ispe` properties declare: a grid's canvas, or
 * the primary image.
 * @throws MediaFormatError when none declares a size
 */
function largestImage(
  reader: ByteReader,
  meta: Box,
): { width: number; height: number } {
  const iprp = childOf(reader, meta, "iprp", 4);
  const ipco = iprp ? childOf(reader, iprp, "ipco") : undefined;
  let largest = { width: 0, height: 0 };
  if (ipco) {
    for (const box of boxesIn(reader, ipco.body, ipco.end)) {
      if (box.type !== "ispe") continue;
      const width = reader.u32(box.body + 4);
      const height = reader.u32(box.body + 8);
      if (width * height > largest.width * largest.height)
        largest = { width, height };
    }
  }
  const hasSize = largest.width > 0 && largest.height > 0;
  if (!hasSize) throw new MediaFormatError("An image without its size");
  return largest;
}

/** The frames of an image sequence: the most samples a track of `moov` has. */
function sequenceFrames(reader: ByteReader, moov: Box): number {
  let frames = 0;
  for (const trak of boxesIn(reader, moov.body, moov.end)) {
    if (trak.type !== "trak") continue;
    const stbl = descend(reader, trak, ["mdia", "minf", "stbl"]);
    if (!stbl) continue;
    for (const box of boxesIn(reader, stbl.body, stbl.end)) {
      const isSizes = box.type === "stsz" || box.type === "stz2";
      if (isSizes) frames = Math.max(frames, reader.u32(box.body + 8));
    }
  }
  if (frames === 0) throw new MediaFormatError("A sequence without its frames");
  return frames;
}

/** The box at the end of a path of containers. */
function descend(
  reader: ByteReader,
  from: Box,
  path: readonly string[],
): Box | undefined {
  let box: Box | undefined = from;
  for (const type of path) {
    box = box ? childOf(reader, box, type) : undefined;
  }
  return box;
}
