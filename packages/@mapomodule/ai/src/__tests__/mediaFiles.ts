/**
 * Media files for the tests, built byte by byte, so a test shows what a
 * file holds (its metadata, its frames, what follows its end) instead of
 * carrying a binary file. The image data is a stand-in: the checks never
 * decode it, and the tests check that it passes byte for byte. A file
 * built without its metadata is what the cleaning of the same file with
 * its metadata must give.
 */

import { crc32 } from "node:zlib";

/** Bytes from numbers, Latin-1 text and other bytes, one after the other. */
export function bytesOf(
  ...parts: readonly (Uint8Array | readonly number[] | string)[]
): Uint8Array {
  const arrays = parts.map((part) =>
    typeof part === "string"
      ? Uint8Array.from(part, (char) => char.charCodeAt(0) & 0xff)
      : Uint8Array.from(part),
  );
  const out = new Uint8Array(arrays.reduce((sum, a) => sum + a.length, 0));
  let at = 0;
  for (const array of arrays) {
    out.set(array, at);
    at += array.length;
  }
  return out;
}

export const u16be = (n: number) => [(n >> 8) & 0xff, n & 0xff];
export const u32be = (n: number) => [
  (n >>> 24) & 0xff,
  (n >> 16) & 0xff,
  (n >> 8) & 0xff,
  n & 0xff,
];
export const u16le = (n: number) => [n & 0xff, (n >> 8) & 0xff];
export const u32le = (n: number) => [
  n & 0xff,
  (n >> 8) & 0xff,
  (n >> 16) & 0xff,
  (n >>> 24) & 0xff,
];
export const u24le = (n: number) => [
  n & 0xff,
  (n >> 8) & 0xff,
  (n >> 16) & 0xff,
];

// ─── Exif ────────────────────────────────────────────────────────────────────

/** An Exif block's TIFF structure: a camera's make, an orientation, a position. */
export function exifTiff(options: {
  orientation?: number;
  gps?: boolean;
  littleEndian?: boolean;
}): Uint8Array {
  const little = options.littleEndian ?? false;
  const u16 = little ? u16le : u16be;
  const u32 = little ? u32le : u32be;
  const hasOrientation = options.orientation !== undefined;
  const count = 1 + (hasOrientation ? 1 : 0) + (options.gps ? 1 : 0);
  const gpsAt = 8 + 2 + count * 12 + 4;
  // The entries in the order of their tags: Make, Orientation, the GPS pointer.
  const entries: number[][] = [
    [...u16(0x010f), ...u16(2), ...u32(4), 0x43, 0x61, 0x6d, 0],
  ];
  if (hasOrientation) {
    entries.push([
      ...u16(0x0112),
      ...u16(3),
      ...u32(1),
      ...u16(options.orientation ?? 1),
      0,
      0,
    ]);
  }
  if (options.gps)
    entries.push([...u16(0x8825), ...u16(4), ...u32(1), ...u32(gpsAt)]);
  const header = little
    ? [0x49, 0x49, 42, 0, ...u32(8)]
    : [0x4d, 0x4d, 0, 42, ...u32(8)];
  // The GPS directory: GPSLatitudeRef "N".
  const gps = options.gps
    ? [
        ...u16(1),
        ...u16(0x0001),
        ...u16(2),
        ...u32(2),
        0x4e,
        0,
        0,
        0,
        ...u32(0),
      ]
    : [];
  return bytesOf(header, u16(count), entries.flat(), u32(0), gps);
}

/** The TIFF structure the cleaning writes for an orientation alone, written here by hand. */
export function orientationOnlyTiff(orientation: number): Uint8Array {
  return bytesOf(
    [0x4d, 0x4d, 0, 42],
    u32be(8),
    u16be(1),
    u16be(0x0112),
    u16be(3),
    u32be(1),
    u16be(orientation),
    [0, 0],
    u32be(0),
  );
}

// ─── JPEG ────────────────────────────────────────────────────────────────────

export interface JpegOptions {
  width?: number;
  height?: number;
  exif?: { orientation?: number; gps?: boolean; littleEndian?: boolean };
  /** The Exif the cleaning leaves: the orientation alone, where Exif was. */
  orientationOnly?: number;
  xmp?: boolean;
  icc?: boolean;
  adobe?: boolean;
  iptc?: boolean;
  comment?: string;
  /** An APP1 block of another program. */
  otherApp1?: boolean;
  /** Two scans, with a comment between them. */
  progressive?: boolean;
  /** Fill bytes (0xFF) before the frame's marker. */
  fill?: boolean;
  /** Bytes after the end: a second image, as an MPO has. */
  trailing?: Uint8Array;
  /** Leave out the end marker. */
  noEnd?: boolean;
}

function segment(
  marker: number,
  payload: Uint8Array | readonly number[] | string,
): Uint8Array {
  const data = bytesOf(payload);
  return bytesOf([0xff, marker], u16be(data.length + 2), data);
}

/** A JPEG: its segments in a fixed order, so a cleaned file can be compared with one built clean. */
export function jpegFile(options: JpegOptions = {}): Uint8Array {
  const width = options.width ?? 4;
  const height = options.height ?? 3;
  const parts: Uint8Array[] = [bytesOf([0xff, 0xd8])];
  parts.push(segment(0xe0, bytesOf("JFIF\0", [1, 1, 0, 0, 1, 0, 1, 0, 0])));
  if (options.exif)
    parts.push(segment(0xe1, bytesOf("Exif\0\0", exifTiff(options.exif))));
  if (options.orientationOnly) {
    parts.push(
      segment(
        0xe1,
        bytesOf("Exif\0\0", orientationOnlyTiff(options.orientationOnly)),
      ),
    );
  }
  if (options.xmp) {
    parts.push(
      segment(
        0xe1,
        bytesOf(
          "http://ns.adobe.com/xap/1.0/\0",
          '<x:xmpmeta><rdf:Description exif:GPSLatitude="45,28N"/></x:xmpmeta>',
        ),
      ),
    );
  }
  if (options.otherApp1) parts.push(segment(0xe1, "FLIR\0thermal data"));
  if (options.icc)
    parts.push(segment(0xe2, bytesOf("ICC_PROFILE\0", [1, 1], "profile")));
  if (options.iptc)
    parts.push(segment(0xed, "Photoshop 3.0\x008BIM\x04\x04 by: someone"));
  if (options.adobe)
    parts.push(segment(0xee, bytesOf("Adobe", [0, 100, 0, 0, 0, 0, 1])));
  if (options.comment !== undefined) parts.push(segment(0xfe, options.comment));
  parts.push(segment(0xdb, bytesOf([0], new Array(64).fill(1))));
  if (options.fill) parts.push(bytesOf([0xff, 0xff]));
  const frame = options.progressive ? 0xc2 : 0xc0;
  parts.push(
    segment(frame, [8, ...u16be(height), ...u16be(width), 1, 1, 0x11, 0]),
  );
  parts.push(segment(0xc4, bytesOf([0], new Array(16).fill(0))));
  parts.push(segment(0xda, [1, 1, 0, 0, 63, 0]));
  // Data with a stuffed 0xFF and a restart marker inside.
  parts.push(bytesOf([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78]));
  if (options.progressive) {
    if (options.comment !== undefined)
      parts.push(segment(0xfe, "between scans"));
    parts.push(segment(0xc4, bytesOf([0x10], new Array(16).fill(0))));
    parts.push(segment(0xda, [1, 1, 0, 1, 63, 0]));
    parts.push(bytesOf([0x9a, 0xbc]));
  }
  if (!options.noEnd) parts.push(bytesOf([0xff, 0xd9]));
  if (options.trailing) parts.push(options.trailing);
  return bytesOf(...parts);
}

// ─── PNG ─────────────────────────────────────────────────────────────────────

export function pngChunk(
  type: string,
  data: Uint8Array | readonly number[] | string,
): Uint8Array {
  const body = bytesOf(type, bytesOf(data));
  return bytesOf(u32be(body.length - 4), body, u32be(crc32(body)));
}

export interface PngOptions {
  width?: number;
  height?: number;
  text?: boolean;
  xmp?: boolean;
  exif?: { orientation?: number; gps?: boolean };
  orientationOnly?: number;
  time?: boolean;
  physical?: boolean;
  /** An ancillary chunk no decoder knows. */
  unknownAncillary?: boolean;
  /** A critical chunk no decoder knows. */
  unknownCritical?: boolean;
  /** An APNG of so many frames. */
  frames?: number;
  trailing?: Uint8Array;
  noEnd?: boolean;
}

/** A PNG: its chunks in a fixed order, with their CRCs. */
export function pngFile(options: PngOptions = {}): Uint8Array {
  const width = options.width ?? 4;
  const height = options.height ?? 3;
  const parts: Uint8Array[] = [
    bytesOf([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  ];
  parts.push(
    pngChunk("IHDR", [...u32be(width), ...u32be(height), 8, 6, 0, 0, 0]),
  );
  if (options.frames)
    parts.push(pngChunk("acTL", [...u32be(options.frames), ...u32be(0)]));
  parts.push(pngChunk("gAMA", u32be(45455)));
  parts.push(pngChunk("iCCP", bytesOf("icc\0", [0], "profile")));
  if (options.text) parts.push(pngChunk("tEXt", "Author\0Someone"));
  if (options.xmp)
    parts.push(pngChunk("iTXt", "XML:com.adobe.xmp\0\0\0\0\0<x:xmpmeta/>"));
  if (options.exif) parts.push(pngChunk("eXIf", exifTiff(options.exif)));
  if (options.orientationOnly)
    parts.push(pngChunk("eXIf", orientationOnlyTiff(options.orientationOnly)));
  if (options.time) parts.push(pngChunk("tIME", [7, 234, 11, 18, 10, 0, 0]));
  if (options.physical)
    parts.push(pngChunk("pHYs", [...u32be(2835), ...u32be(2835), 1]));
  if (options.unknownAncillary) parts.push(pngChunk("prVt", "private"));
  if (options.unknownCritical) parts.push(pngChunk("ABCD", "critical"));
  parts.push(pngChunk("tRNS", [0, 0]));
  parts.push(pngChunk("IDAT", [0x78, 0x9c, 0x63, 0x60, 0x00, 0x00]));
  if (options.frames) {
    parts.push(pngChunk("fcTL", new Array(26).fill(0)));
    parts.push(pngChunk("fdAT", [0, 0, 0, 1, 0x78, 0x9c]));
  }
  if (!options.noEnd) parts.push(pngChunk("IEND", []));
  if (options.trailing) parts.push(options.trailing);
  return bytesOf(...parts);
}

// ─── GIF ─────────────────────────────────────────────────────────────────────

export interface GifOptions {
  width?: number;
  height?: number;
  frames?: number;
  loop?: boolean;
  comment?: boolean;
  xmp?: boolean;
  plainText?: boolean;
  /** An application block of another program. */
  otherApplication?: boolean;
  trailing?: Uint8Array;
  noTrailer?: boolean;
}

/** A GIF89a: a two-color table, frames with their timing. */
export function gifFile(options: GifOptions = {}): Uint8Array {
  const width = options.width ?? 4;
  const height = options.height ?? 3;
  const parts: Uint8Array[] = [
    bytesOf(
      "GIF89a",
      u16le(width),
      u16le(height),
      [0x80, 0, 0],
      [0, 0, 0, 255, 255, 255],
    ),
  ];
  if (options.loop)
    parts.push(bytesOf([0x21, 0xff, 11], "NETSCAPE2.0", [3, 1, 0, 0, 0]));
  if (options.comment) parts.push(bytesOf([0x21, 0xfe, 5], "hello", [0]));
  if (options.xmp)
    parts.push(bytesOf([0x21, 0xff, 11], "XMP DataXMP", [4], "<x/>", [0]));
  if (options.otherApplication)
    parts.push(bytesOf([0x21, 0xff, 11], "OTHERAPP1.0", [1, 9, 0]));
  if (options.plainText)
    parts.push(
      bytesOf([0x21, 0x01, 12], new Array(12).fill(0), [2], "hi", [0]),
    );
  for (let frame = 0; frame < (options.frames ?? 1); frame += 1) {
    parts.push(bytesOf([0x21, 0xf9, 4, 0, 10, 0, 0, 0]));
    parts.push(
      bytesOf(
        [0x2c],
        u16le(0),
        u16le(0),
        u16le(width),
        u16le(height),
        [0],
        [2],
        [2, 0x4c, 0x01],
        [0],
      ),
    );
  }
  if (!options.noTrailer) parts.push(bytesOf([0x3b]));
  if (options.trailing) parts.push(options.trailing);
  return bytesOf(...parts);
}

// ─── WebP ────────────────────────────────────────────────────────────────────

function riffChunk(
  type: string,
  data: Uint8Array | readonly number[] | string,
): Uint8Array {
  const body = bytesOf(data);
  const pad = body.length % 2 ? [0] : [];
  return bytesOf(type, u32le(body.length), body, pad);
}

export interface WebpOptions {
  width?: number;
  height?: number;
  /** An extended file (VP8X), as one with metadata or an animation is. */
  extended?: boolean;
  exif?: { orientation?: number; gps?: boolean };
  /** The EXIF the cleaning leaves: the orientation alone, where EXIF was. */
  orientationOnly?: number;
  xmp?: boolean;
  /** An animation of so many frames. */
  frames?: number;
  /** A chunk no decoder knows. */
  unknown?: boolean;
  trailing?: Uint8Array;
}

/** A WebP: lossy, extended when it has metadata or frames. */
export function webpFile(options: WebpOptions = {}): Uint8Array {
  const width = options.width ?? 4;
  const height = options.height ?? 3;
  const isExtended =
    options.extended ||
    options.exif ||
    options.orientationOnly ||
    options.xmp ||
    options.frames;
  const chunks: Uint8Array[] = [];
  const frame = riffChunk(
    "VP8 ",
    bytesOf(
      [0x10, 0x02, 0x00],
      [0x9d, 0x01, 0x2a],
      u16le(width),
      u16le(height),
      [1, 2, 3],
    ),
  );
  if (isExtended) {
    const flags =
      (options.exif || options.orientationOnly ? 0x08 : 0) |
      (options.xmp ? 0x04 : 0) |
      (options.frames ? 0x02 : 0);
    chunks.push(
      riffChunk(
        "VP8X",
        bytesOf([flags, 0, 0, 0], u24le(width - 1), u24le(height - 1)),
      ),
    );
  }
  if (options.frames) {
    chunks.push(riffChunk("ANIM", [0, 0, 0, 0, 0, 0]));
    for (let index = 0; index < options.frames; index += 1) {
      chunks.push(riffChunk("ANMF", bytesOf(new Array(16).fill(0), frame)));
    }
  } else chunks.push(frame);
  if (options.unknown) chunks.push(riffChunk("PRIV", "private"));
  if (options.exif) chunks.push(riffChunk("EXIF", exifTiff(options.exif)));
  if (options.orientationOnly) {
    chunks.push(
      riffChunk("EXIF", orientationOnlyTiff(options.orientationOnly)),
    );
  }
  if (options.xmp) chunks.push(riffChunk("XMP ", "<x:xmpmeta/>"));
  const body = bytesOf(...chunks);
  return bytesOf(
    "RIFF",
    u32le(4 + body.length),
    "WEBP",
    body,
    options.trailing ?? [],
  );
}

// ─── HEIF (HEIC, AVIF) ───────────────────────────────────────────────────────

export function box(
  type: string,
  ...content: (Uint8Array | readonly number[] | string)[]
): Uint8Array {
  const body = bytesOf(...content);
  return bytesOf(u32be(8 + body.length), type, body);
}

export function fullBox(
  type: string,
  version: number,
  ...content: (Uint8Array | readonly number[] | string)[]
): Uint8Array {
  return box(type, [version, 0, 0, 0], ...content);
}

export interface HeifOptions {
  brand?: "heic" | "avif";
  width?: number;
  height?: number;
  exif?: { gps?: boolean };
  xmp?: boolean;
  /** Where the metadata items are: in `mdat` (method 0) or in `idat` (method 1). */
  inIdat?: boolean;
  /** Point the Exif item to other items (method 2). */
  madeOfItems?: boolean;
  /** Leave out the `ispe` property. */
  noSize?: boolean;
  /** Give the XMP item so many extents, each over all its bytes. */
  xmpExtents?: number;
  /** Describe the XMP item twice in `iinf`, with the same id. */
  xmpTwice?: boolean;
  /** Point the Exif item to the image's data. */
  exifOverImage?: boolean;
}

/**
 * A HEIC or AVIF still image: `ftyp`, `meta` (handler, primary item, item
 * infos, locations, properties, and `idat` when asked) and `mdat`, with
 * the positions in `iloc` pointing where the items really are.
 */
export function heifFile(options: HeifOptions = {}): {
  bytes: Uint8Array;
  image: { start: number; length: number };
  exif?: { start: number; length: number };
  xmp?: { start: number; length: number };
} {
  const brand = options.brand ?? "heic";
  const width = options.width ?? 4;
  const height = options.height ?? 3;
  const image = bytesOf("image data stand-in");
  const exif = options.exif
    ? bytesOf(u32be(6), "Exif\0\0", exifTiff(options.exif))
    : undefined;
  const xmp = options.xmp
    ? bytesOf(
        `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description exif:GPSLatitude="45,28.1N" exif:GPSLongitude="9,11.2E" dc:creator="Someone" xmp:CreatorTool="A camera"/></rdf:RDF></x:xmpmeta>`,
      )
    : undefined;
  const ftyp = box("ftyp", brand, u32be(0), "mif1", brand);

  const build = (offsets: {
    image: number;
    exif: number;
    xmp: number;
    idatData: number;
  }) => {
    const infes = [
      fullBox(
        "infe",
        2,
        u16be(1),
        u16be(0),
        brand === "avif" ? "av01" : "hvc1",
        "image\0",
      ),
    ];
    if (exif)
      infes.push(fullBox("infe", 2, u16be(2), u16be(0), "Exif", "Exif\0"));
    const xmpInfe = fullBox(
      "infe",
      2,
      u16be(3),
      u16be(0),
      "mime",
      "XMP\0",
      "application/rdf+xml\0",
    );
    if (xmp) infes.push(xmpInfe);
    if (xmp && options.xmpTwice) infes.push(xmpInfe);
    const method = options.inIdat ? 1 : 0;
    const items: number[][] = [
      [
        ...u16be(1),
        ...u16be(0),
        ...u16be(0),
        ...u16be(1),
        ...u32be(offsets.image),
        ...u32be(image.length),
      ],
    ];
    if (exif) {
      const exifMethod = options.madeOfItems ? 2 : method;
      const exifExtent = options.exifOverImage
        ? [...u32be(offsets.image), ...u32be(image.length)]
        : [...u32be(offsets.exif), ...u32be(exif.length)];
      items.push([
        ...u16be(2),
        ...u16be(exifMethod),
        ...u16be(0),
        ...u16be(1),
        ...exifExtent,
      ]);
    }
    if (xmp) {
      const extents = options.xmpExtents ?? 1;
      items.push([
        ...u16be(3),
        ...u16be(method),
        ...u16be(0),
        ...u16be(extents),
        ...Array.from({ length: extents }, () => [
          ...u32be(offsets.xmp),
          ...u32be(xmp.length),
        ]).flat(),
      ]);
    }
    const iloc = fullBox(
      "iloc",
      1,
      [0x44, 0x00],
      u16be(items.length),
      items.flat(),
    );
    const properties = options.noSize
      ? []
      : [fullBox("ispe", 0, u32be(width), u32be(height))];
    const metaChildren = [
      fullBox("hdlr", 0, u32be(0), "pict", new Array(12).fill(0), "\0"),
      fullBox("pitm", 0, u16be(1)),
      fullBox("iinf", 0, u16be(infes.length), ...infes),
      iloc,
      box("iprp", box("ipco", ...properties), fullBox("ipma", 0, u32be(0))),
    ];
    if (options.inIdat) metaChildren.push(box("idat", exif ?? [], xmp ?? []));
    const meta = fullBox("meta", 0, ...metaChildren);
    const mdat = box(
      "mdat",
      image,
      options.inIdat ? [] : (exif ?? []),
      options.inIdat ? [] : (xmp ?? []),
    );
    return { meta, mdat };
  };

  // A first pass measures the boxes; the second writes the real positions.
  const zero = { image: 0, exif: 0, xmp: 0, idatData: 0 };
  const measured = build(zero);
  const mdatData = ftyp.length + measured.meta.length + 8;
  const idatData =
    ftyp.length +
    measured.meta.length -
    (exif?.length ?? 0) -
    (xmp?.length ?? 0);
  const imageAt = mdatData;
  const exifAt = options.inIdat ? 0 : mdatData + image.length;
  const xmpAt = options.inIdat
    ? (exif?.length ?? 0)
    : exifAt + (exif?.length ?? 0);
  const { meta, mdat } = build({
    image: imageAt,
    exif: exifAt,
    xmp: xmpAt,
    idatData,
  });
  const bytes = bytesOf(ftyp, meta, mdat);
  const exifStart = options.inIdat ? idatData : exifAt;
  const xmpStart = options.inIdat ? idatData + (exif?.length ?? 0) : xmpAt;
  return {
    bytes,
    image: { start: imageAt, length: image.length },
    ...(exif ? { exif: { start: exifStart, length: exif.length } } : {}),
    ...(xmp ? { xmp: { start: xmpStart, length: xmp.length } } : {}),
  };
}

// ─── PDF ─────────────────────────────────────────────────────────────────────

/** A PDF of these objects, numbered from 1, with a trailer. */
export function pdfFile(
  objects: readonly (string | Uint8Array)[],
  trailer = "<< /Root 1 0 R >>",
): Uint8Array {
  const parts: (string | Uint8Array)[] = ["%PDF-1.7\n%\xe2\xe3\xcf\xd3\n"];
  objects.forEach((object, index) => {
    parts.push(`${index + 1} 0 obj\n`, object, "\nendobj\n");
  });
  parts.push(`trailer\n${trailer}\n%%EOF\n`);
  return bytesOf(...parts);
}

/**
 * An object stream holding `objects`, its data as given (deflated or not):
 * one object, its header `4` bytes long, unless `count` and `first` say
 * otherwise (`"5 0 R"` for a reference).
 */
export function objectStream(
  data: Uint8Array,
  filter?: string,
  header: { count?: number | string; first?: number | string } = {},
): Uint8Array {
  const filterEntry = filter ? ` /Filter /${filter}` : "";
  const count = header.count ?? 1;
  const first = header.first ?? 4;
  return bytesOf(
    `<< /Type /ObjStm /N ${count} /First ${first} /Length ${data.length}${filterEntry} >>\nstream\n`,
    data,
    "\nendstream",
  );
}
