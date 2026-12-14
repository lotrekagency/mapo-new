/**
 * The check of a PDF, without rendering it: its objects are read for the
 * names that make a PDF act on its own (JavaScript, launching a program,
 * embedded or attached files, rich media, XFA forms) and for `/Encrypt`.
 * Each object is read from its own header (`12 0 obj`), and the trailer
 * from its keyword, as a reader that goes to each object by its position
 * does: a string left open, the data of a stream or a false `endstream`
 * written before an object cannot hide it. Inside an object a light lexer
 * reads as a reader does: comments and strings are skipped, so a title
 * that mentions JavaScript is no JavaScript, and a name written with `#xx`
 * codes is read as the name it makes. An object stream, which holds
 * objects, is unzipped (Flate, within a bound) and each of its objects
 * read from the position its header gives. An encrypted PDF hides its
 * object streams, so it is refused before they are read. Readings that
 * overlap read bytes again, so all of them together have a bound. Pure:
 * web APIs.
 */

import type { MapoAiMediaRefusal } from "../../../shared/media";
import { MediaFormatError, indexOfBytes, inflate, latin1 } from "./bytes";

/** The names that make a PDF act on its own. */
const ACTIVE_NAMES = new Set([
  "JavaScript",
  "JS",
  "Launch",
  "EmbeddedFile",
  "EmbeddedFiles",
  "EF",
  "FileAttachment",
  "RichMedia",
  "XFA",
]);
/** The filters an object stream may be read through here. */
const FLATE = new Set(["FlateDecode", "Fl"]);
/** The names of filters and of their parameters. */
const FILTER_NAMES = new Set([
  "ASCIIHexDecode",
  "AHx",
  "ASCII85Decode",
  "A85",
  "LZWDecode",
  "LZW",
  "RunLengthDecode",
  "RL",
  "CCITTFaxDecode",
  "CCF",
  "DCTDecode",
  "DCT",
  "JBIG2Decode",
  "JPXDecode",
  "Crypt",
  "DecodeParms",
  "DP",
]);
/** The longest name a PDF may write. */
const MAX_NAME = 127;
/** The longest number or keyword read as text: 15 digits, `startxref`. */
const MAX_TOKEN = 15;
const ENDSTREAM = latin1("endstream");
/** The keywords a reading starts after: an object's header, the trailer. */
const STARTS = [latin1("obj"), latin1("trailer")];
/** The keywords no object holds: the reading of an object stops at them. */
const OBJECT_ENDS = new Set(["endobj", "obj", "trailer", "xref", "startxref"]);
/** Bytes any file may be read for, whatever its size. */
const MIN_WORK = 64 * 1024;

/** How far the check of a PDF goes. */
export interface PdfCheckLimits {
  /** Bytes all its object streams may unzip into together. */
  maxInflated: number;
  /** Object streams it may have. */
  maxObjectStreams: number;
  /**
   * Times its bytes may be read, all the readings together: one starts at
   * every object, and objects that overlap are read again.
   */
  maxReads: number;
}

export const PDF_CHECK_LIMITS: PdfCheckLimits = {
  maxInflated: 64 * 1024 * 1024,
  maxObjectStreams: 2_000,
  maxReads: 4,
};

/**
 * Why a PDF is refused: `pdf-encrypted`, `pdf-active`; `undefined` when it
 * passes.
 * @throws MediaFormatError for a stream without its end, an object stream
 *   read through a filter not read here or without the count and position
 *   of its objects, or past the limits
 */
export async function pdfRefusal(
  input: Uint8Array,
  limits: PdfCheckLimits = PDF_CHECK_LIMITS,
): Promise<MapoAiMediaRefusal | undefined> {
  const found = new Set<string>();
  const work = workFor(input, limits);
  const objectStreams: ObjectStream[] = [];
  for (const start of readingStarts(input)) {
    const object = readTokens(input, start, "object", found, work);
    if (!object.stream || !object.names.has("ObjStm")) continue;
    objectStreams.push(objectStreamOf(object, object.stream));
    if (objectStreams.length > limits.maxObjectStreams) {
      throw new MediaFormatError("Too many object streams");
    }
  }
  if (found.has("Encrypt")) return "pdf-encrypted";
  if (hasActive(found)) return "pdf-active";

  let budget = limits.maxInflated;
  for (const stream of objectStreams) {
    const objects = stream.isFlate
      ? await inflate(stream.data, budget)
      : stream.data;
    budget -= objects.byteLength;
    const objectsWork = workFor(objects, limits);
    for (const offset of objectOffsets(objects, stream.count, stream.first)) {
      readTokens(objects, offset, "value", found, objectsWork);
    }
    if (hasActive(found)) return "pdf-active";
  }
  return undefined;
}

function hasActive(found: Set<string>): boolean {
  return [...found].some((name) => ACTIVE_NAMES.has(name));
}

/** The bytes the readings of a file may still go over. */
interface Work {
  left: number;
}

function workFor(bytes: Uint8Array, limits: PdfCheckLimits): Work {
  return { left: bytes.byteLength * limits.maxReads + MIN_WORK };
}

/** Counts bytes read. @throws MediaFormatError past the work's bound */
function spend(work: Work, bytes: number): void {
  work.left -= bytes;
  if (work.left < 0) {
    throw new MediaFormatError("A PDF read over too many times");
  }
}

const WHITESPACE = new Set([0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]);
const DELIMITERS = new Set([
  0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25,
]);

/**
 * Where the readings start: after every `obj` keyword, which ends an
 * object's header, and every `trailer`, in the order of the file. `0obj`
 * counts too: a reader's lexer ends a number where a letter starts.
 */
function readingStarts(bytes: Uint8Array): number[] {
  const starts: number[] = [];
  for (const keyword of STARTS) {
    let at = indexOfBytes(bytes, keyword, 0);
    while (at >= 0) {
      const end = at + keyword.byteLength;
      const before = bytes[at - 1];
      const isAfterToken =
        before === undefined || isBoundary(before) || isDigit(before);
      const isWhole = end >= bytes.byteLength || isBoundary(bytes[end] ?? 0);
      if (isAfterToken && isWhole) starts.push(end);
      at = indexOfBytes(bytes, keyword, at + 1);
    }
  }
  return starts.sort((a, b) => a - b);
}

/** What a reading found. */
interface Reading {
  /** The names it read, decoded. */
  names: Set<string>;
  /** The integers written right after a name, not as a reference: `/First 20`. */
  integers: Map<string, number>;
  /** The data of the stream an object's reading stopped at. */
  stream?: Uint8Array;
}

/**
 * Reads tokens from `from`: an object, up to a keyword no object holds or
 * to its stream's data; or a value, until it is whole. Every name goes to
 * `found`, decoded.
 * @throws MediaFormatError for a stream without `endstream`, or past the
 *   work's bound
 */
function readTokens(
  bytes: Uint8Array,
  from: number,
  until: "object" | "value",
  found: Set<string>,
  work: Work,
): Reading {
  const reading: Reading = { names: new Set(), integers: new Map() };
  const integers = integerCollector(reading.integers);
  const length = bytes.byteLength;
  let at = from;
  let depth = 0;
  let isWhole = false;
  while (at < length && !isWhole) {
    const byte = bytes[at] ?? 0;
    if (WHITESPACE.has(byte)) {
      at += 1;
      continue;
    }
    if (byte === 0x25) {
      at = lineEnd(bytes, at);
      continue;
    }
    let kind: "open" | "close" | "token" = "token";
    if (byte === 0x28) {
      at = afterLiteral(bytes, at);
      integers.settle();
    } else if (byte === 0x3c && bytes[at + 1] === 0x3c) {
      at += 2;
      kind = "open";
      integers.settle();
    } else if (byte === 0x3e && bytes[at + 1] === 0x3e) {
      at += 2;
      kind = "close";
      integers.settle();
    } else if (byte === 0x3c) {
      at = afterHex(bytes, at);
      integers.settle();
    } else if (byte === 0x5b || byte === 0x5d) {
      at += 1;
      kind = byte === 0x5b ? "open" : "close";
      integers.settle();
    } else if (byte === 0x2f) {
      const name = readName(bytes, at);
      reading.names.add(name.text);
      found.add(name.text);
      integers.name(name.text);
      at = name.next;
    } else if (DELIMITERS.has(byte)) {
      // A `)`, `>`, `{` or `}` alone: no token.
      at += 1;
      continue;
    } else {
      const start = at;
      while (at < length && !isBoundary(bytes[at] ?? 0)) at += 1;
      const text = tokenText(bytes, start, at);
      if (until === "object" && OBJECT_ENDS.has(text)) break;
      if (until === "object" && text === "stream") {
        reading.stream = streamData(bytes, at, work);
        break;
      }
      integers.token(text);
    }
    if (until === "value") {
      if (kind === "open") depth += 1;
      else if (kind === "close") depth -= 1;
      isWhole = depth <= 0;
    }
  }
  integers.settle();
  spend(work, at - from);
  return reading;
}

/**
 * The integers written right after a name: `/First 20` gives `First`,
 * `/First 20 0 R`, a reference a reader would look up, gives nothing.
 */
function integerCollector(integers: Map<string, number>) {
  let name: string | undefined;
  let after: string[] = [];
  const settle = () => {
    const [value, generation, keyword] = after;
    const isInteger = value !== undefined && /^\d+$/.test(value);
    const isReference =
      generation !== undefined && /^\d+$/.test(generation) && keyword === "R";
    if (name !== undefined && isInteger && !isReference) {
      integers.set(name, Number(value));
    }
    name = undefined;
    after = [];
  };
  return {
    settle,
    name(text: string) {
      settle();
      name = text;
    },
    token(text: string) {
      if (name === undefined) return;
      after.push(text);
      if (after.length === 3) settle();
    },
  };
}

/** A number or a keyword as text; longer ones, none of either, as "". */
function tokenText(bytes: Uint8Array, start: number, end: number): string {
  return end - start <= MAX_TOKEN
    ? String.fromCharCode(...bytes.subarray(start, end))
    : "";
}

/**
 * The data of the stream whose keyword ends at `at`, up to the first
 * `endstream`: what a false one cuts short no longer unzips.
 * @throws MediaFormatError for a stream without its end
 */
function streamData(bytes: Uint8Array, at: number, work: Work): Uint8Array {
  const start = afterEndOfLine(bytes, at);
  const end = indexOfBytes(bytes, ENDSTREAM, start);
  if (end < 0) throw new MediaFormatError("A stream without its end");
  spend(work, end - start);
  return trimEndOfLine(bytes, start, end);
}

/** An object stream to read: its data, its filter, its objects' count and first position. */
interface ObjectStream {
  data: Uint8Array;
  isFlate: boolean;
  count: number;
  first: number;
}

/**
 * An object stream from its object's reading.
 * @throws MediaFormatError for a filter not read here, or a count or a
 *   first position that is not an integer written in its dictionary
 */
function objectStreamOf(object: Reading, data: Uint8Array): ObjectStream {
  const names = [...object.names];
  if (names.some((name) => FILTER_NAMES.has(name))) {
    throw new MediaFormatError(
      "An object stream read through a filter not read here",
    );
  }
  const count = object.integers.get("N");
  const first = object.integers.get("First");
  if (count === undefined || first === undefined) {
    throw new MediaFormatError(
      "An object stream without the count and the position of its objects",
    );
  }
  return {
    data,
    isFlate: names.some((name) => FLATE.has(name)),
    count,
    first,
  };
}

/**
 * Where each object of an object stream starts: its header, at its start,
 * is `count` pairs of numbers, an object's number and its position after
 * `first`, as a reader takes them.
 * @throws MediaFormatError for a header of anything but those numbers, or
 *   a position outside the stream
 */
function objectOffsets(
  objects: Uint8Array,
  count: number,
  first: number,
): number[] {
  if (count * 4 > objects.byteLength) {
    throw new MediaFormatError("An object stream shorter than its header");
  }
  const offsets: number[] = [];
  let at = 0;
  for (let index = 0; index < count * 2; index += 1) {
    while (WHITESPACE.has(objects[at] ?? 0) && at < objects.byteLength) {
      at += 1;
    }
    if (!isDigit(objects[at] ?? 0)) {
      throw new MediaFormatError("An object stream whose header is no numbers");
    }
    let value = 0;
    while (isDigit(objects[at] ?? 0)) {
      value = value * 10 + (objects[at] ?? 0) - 0x30;
      at += 1;
    }
    const isPosition = index % 2 === 1;
    if (!isPosition) continue;
    const offset = first + value;
    if (offset >= objects.byteLength) {
      throw new MediaFormatError("An object outside its object stream");
    }
    offsets.push(offset);
  }
  return offsets;
}

function isBoundary(byte: number): boolean {
  return WHITESPACE.has(byte) || DELIMITERS.has(byte);
}

function isDigit(byte: number): boolean {
  return byte >= 0x30 && byte <= 0x39;
}

/** Where a comment's line ends. */
function lineEnd(bytes: Uint8Array, from: number): number {
  let at = from;
  while (at < bytes.byteLength && bytes[at] !== 0x0a && bytes[at] !== 0x0d)
    at += 1;
  return at;
}

/** Where a literal string ends: its parentheses balanced, `\` escaping one byte. */
function afterLiteral(bytes: Uint8Array, from: number): number {
  let depth = 0;
  let at = from;
  while (at < bytes.byteLength) {
    const byte = bytes[at];
    if (byte === 0x5c) at += 2;
    else {
      if (byte === 0x28) depth += 1;
      else if (byte === 0x29) depth -= 1;
      at += 1;
      if (depth === 0) return at;
    }
  }
  return Math.min(at, bytes.byteLength);
}

/** Where a hexadecimal string ends. */
function afterHex(bytes: Uint8Array, from: number): number {
  const end = bytes.indexOf(0x3e, from + 1);
  return end < 0 ? bytes.byteLength : end + 1;
}

/** A name, its `#xx` codes decoded, cut to the longest a PDF may write. */
function readName(
  bytes: Uint8Array,
  from: number,
): { text: string; next: number } {
  let at = from + 1;
  let text = "";
  while (at < bytes.byteLength && !isBoundary(bytes[at] ?? 0)) {
    const byte = bytes[at] ?? 0;
    const code = byte === 0x23 ? hexByte(bytes, at + 1) : undefined;
    if (code !== undefined) {
      text += String.fromCharCode(code);
      at += 3;
    } else {
      text += String.fromCharCode(byte);
      at += 1;
    }
    if (text.length > MAX_NAME) text = text.slice(0, MAX_NAME);
  }
  return { text, next: at };
}

/** The byte two hexadecimal digits write at `at`; `undefined` when they do not. */
function hexByte(bytes: Uint8Array, at: number): number | undefined {
  const digits = String.fromCharCode(bytes[at] ?? 0, bytes[at + 1] ?? 0);
  return /^[0-9A-Fa-f]{2}$/.test(digits)
    ? Number.parseInt(digits, 16)
    : undefined;
}

/** Where a stream's data starts: after the end of line that follows `stream`. */
function afterEndOfLine(bytes: Uint8Array, at: number): number {
  if (bytes[at] === 0x0d && bytes[at + 1] === 0x0a) return at + 2;
  const isEndOfLine = bytes[at] === 0x0a || bytes[at] === 0x0d;
  return isEndOfLine ? at + 1 : at;
}

/** A stream's data without the end of line a writer puts before `endstream`. */
function trimEndOfLine(
  bytes: Uint8Array,
  start: number,
  end: number,
): Uint8Array {
  let last = end;
  if (last > start && bytes[last - 1] === 0x0a) last -= 1;
  if (last > start && bytes[last - 1] === 0x0d) last -= 1;
  return bytes.subarray(start, last);
}
