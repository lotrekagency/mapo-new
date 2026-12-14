/**
 * Reading the bytes of a media file, for its checks: numbers in either
 * byte order, a few bytes as text, signatures, a stream unzipped within a
 * bound, and the error a parser throws when a file ends, or points, where
 * its format says it cannot. Pure: web APIs only.
 */

/** A file that ends, or points, where its format says it cannot: damaged, or crafted. */
export class MediaFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaFormatError";
  }
}

/** A file's bytes, read with bounds: a read past the end throws a {@link MediaFormatError}. */
export class ByteReader {
  readonly bytes: Uint8Array;
  private readonly view: DataView;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  /** The bytes of the file. */
  get length(): number {
    return this.bytes.byteLength;
  }

  /** Throws unless the file has `length` bytes from `at`. */
  need(at: number, length: number): void {
    const isStart = Number.isSafeInteger(at) && at >= 0;
    const isLength = Number.isSafeInteger(length) && length >= 0;
    const isInside = isStart && isLength && at + length <= this.length;
    if (!isInside) {
      throw new MediaFormatError(
        `The file has no ${length} bytes at ${at}: it has ${this.length}`,
      );
    }
  }

  u8(at: number): number {
    this.need(at, 1);
    return this.view.getUint8(at);
  }

  u16(at: number, littleEndian = false): number {
    this.need(at, 2);
    return this.view.getUint16(at, littleEndian);
  }

  /** Three bytes, little-endian, as WebP writes its sizes. */
  u24le(at: number): number {
    this.need(at, 3);
    return (
      this.view.getUint8(at) |
      (this.view.getUint8(at + 1) << 8) |
      (this.view.getUint8(at + 2) << 16)
    );
  }

  u32(at: number, littleEndian = false): number {
    this.need(at, 4);
    return this.view.getUint32(at, littleEndian);
  }

  /**
   * An unsigned big-endian number of 0, 1, 2, 4 or 8 bytes, as ISO media
   * files size their fields; 0 bytes is 0.
   * @throws MediaFormatError for another size, or a number past 2^53
   */
  uint(at: number, size: number): number {
    if (size === 0) return 0;
    if (size === 1) return this.u8(at);
    if (size === 2) return this.u16(at);
    if (size === 4) return this.u32(at);
    if (size !== 8) throw new MediaFormatError(`No field has ${size} bytes`);
    this.need(at, 8);
    const value = this.view.getBigUint64(at);
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new MediaFormatError("A size past what a file can have");
    }
    return Number(value);
  }

  /** `length` bytes as Latin-1 text: a signature, a four-character code. */
  text(at: number, length: number): string {
    this.need(at, length);
    let text = "";
    for (let index = 0; index < length; index += 1) {
      text += String.fromCharCode(this.view.getUint8(at + index));
    }
    return text;
  }

  /** Whether the bytes at `at` are `signature`, without throwing past the end. */
  has(at: number, signature: string | readonly number[]): boolean {
    const length = signature.length;
    const isInside = at >= 0 && at + length <= this.length;
    if (!isInside) return false;
    for (let index = 0; index < length; index += 1) {
      const expected =
        typeof signature === "string"
          ? signature.charCodeAt(index)
          : signature[index];
      if (this.view.getUint8(at + index) !== expected) return false;
    }
    return true;
  }
}

/** The bytes of `parts`, one after the other. */
export function concat(parts: readonly Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.byteLength;
  }
  return bytes;
}

/** Whether `bytes` start with `prefix`. */
export function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.byteLength < prefix.byteLength) return false;
  return prefix.every((byte, index) => bytes[index] === byte);
}

/** The bytes of a Latin-1 text: a signature, a four-character code. */
export function latin1(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);
}

/** Where `needle` starts in `bytes` from `from`; -1 when it does not. */
export function indexOfBytes(
  bytes: Uint8Array,
  needle: Uint8Array,
  from = 0,
): number {
  const first = needle[0];
  if (first === undefined) return from;
  let at = bytes.indexOf(first, from);
  while (at >= 0 && at + needle.byteLength <= bytes.byteLength) {
    let index = 1;
    while (index < needle.byteLength && bytes[at + index] === needle[index]) {
      index += 1;
    }
    if (index === needle.byteLength) return at;
    at = bytes.indexOf(first, at + 1);
  }
  return -1;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

/** The CRC-32 of PNG chunks and ZIP entries. */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Bytes unzipped as they stream out, within a bound: a stream that would
 * give more than `maxBytes`, or that is damaged, throws.
 * @param format `deflate` (zlib, as PDF writes it) or `deflate-raw` (as ZIP does)
 * @throws MediaFormatError past `maxBytes`, or for damaged data
 */
export async function inflate(
  data: Uint8Array,
  maxBytes: number,
  format: "deflate" | "deflate-raw" = "deflate",
): Promise<Uint8Array> {
  const reader = new Blob([data.slice()])
    .stream()
    .pipeThrough(new DecompressionStream(format))
    .getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        throw new MediaFormatError(
          `The data unzips into more than ${maxBytes} bytes`,
        );
      }
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error instanceof MediaFormatError
      ? error
      : new MediaFormatError("The data does not unzip");
  }
  return concat(chunks);
}
