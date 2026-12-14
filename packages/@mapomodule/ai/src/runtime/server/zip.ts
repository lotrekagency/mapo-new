/**
 * Reading a ZIP, for the formats built on one: the parts its central
 * directory lists, and one part unzipped within the size the directory
 * declares. The XLSX reader checks a workbook with it before its library
 * unzips it; the checks of media tell an Office document from an archive
 * with it. The errors name the file as the caller does (`label`), for the
 * server's log.
 */

/** The most entries a ZIP may list, unless the caller says otherwise. */
export const MAX_ZIP_ENTRIES = 10_000;

/** A part of a ZIP, as its central directory describes it. */
export interface ZipEntry {
  name: string;
  /** How it is packed: 0 stored, 8 deflated. */
  method: number;
  /** Its bytes in the file. */
  packed: number;
  /** Its bytes once unzipped, as the directory declares them. */
  size: number;
  /** Where its local header starts. */
  offset: number;
}

/**
 * The parts of a ZIP, from its central directory: the last end record,
 * as an unzipper finds it. None when the bytes are no ZIP.
 * @param label what the file is, in the errors: `workbook`
 * @throws Error past `maxEntries`, or for a directory that cannot be read
 */
export function zipEntries(
  bytes: Uint8Array,
  label: string,
  maxEntries = MAX_ZIP_ENTRIES,
): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = endOfCentralDirectory(view);
  if (end < 0) return [];
  const count = view.getUint16(end + 10, true);
  if (count > maxEntries) {
    throw new Error(`The ${label} has more than ${maxEntries} parts`);
  }
  const entries: ZipEntry[] = [];
  let at = view.getUint32(end + 16, true);
  for (let index = 0; index < count; index += 1) {
    const isEntry =
      at + 46 <= view.byteLength && view.getUint32(at, true) === 0x02014b50;
    if (!isEntry) throw new Error(`The ${label}'s ZIP directory is damaged`);
    const nameLength = view.getUint16(at + 28, true);
    entries.push({
      name: new TextDecoder().decode(
        bytes.subarray(at + 46, at + 46 + nameLength),
      ),
      method: view.getUint16(at + 10, true),
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      offset: view.getUint32(at + 42, true),
    });
    at +=
      46 +
      nameLength +
      view.getUint16(at + 30, true) +
      view.getUint16(at + 32, true);
  }
  return entries;
}

/**
 * The bytes of a part, unzipped, as they stream out: past the size the
 * directory declares it stops, and the part is damaged.
 * @param label what the file is, in the errors: `workbook`
 * @throws Error for a part that is damaged, or packed in a way not read here
 */
export async function unzippedEntry(
  bytes: Uint8Array,
  entry: ZipEntry,
  label: string,
): Promise<Uint8Array> {
  const damaged = () =>
    new Error(`The ${label}'s part ${entry.name} is damaged`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const header = entry.offset;
  const hasHeader =
    header + 30 <= view.byteLength &&
    view.getUint32(header, true) === 0x04034b50;
  if (!hasHeader) throw damaged();
  const start =
    header +
    30 +
    view.getUint16(header + 26, true) +
    view.getUint16(header + 28, true);
  if (start + entry.packed > bytes.byteLength) throw damaged();
  const packed = bytes.slice(start, start + entry.packed);
  if (entry.method === 0) {
    if (packed.byteLength !== entry.size) throw damaged();
    return packed;
  }
  if (entry.method !== 8) {
    throw new Error(
      `The ${label}'s part ${entry.name} is packed in a way not read here`,
    );
  }
  const reader = new Blob([packed])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > entry.size) throw damaged();
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    throw damaged();
  }
  if (size !== entry.size) throw damaged();
  const unzipped = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    unzipped.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return unzipped;
}

/**
 * Where a ZIP's end of central directory record starts, from the end of
 * the file back over the longest comment; -1 when there is none.
 */
function endOfCentralDirectory(view: DataView): number {
  const last = view.byteLength - 22;
  const first = Math.max(0, last - 0xffff);
  for (let at = last; at >= first; at -= 1) {
    if (view.getUint32(at, true) === 0x06054b50) return at;
  }
  return -1;
}
