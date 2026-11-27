/**
 * The reader of PDFs: their text, page by page, with pdf.js through
 * `unpdf`, imported only when a PDF arrives. pdf.js runs closed: no `eval`,
 * no fonts loaded, no network, no worker, so its work runs on the server's
 * event loop and is bounded here, by the pages, the time and the text.
 *
 * Each page starts with a line `[Page N]`, so the AI knows where a
 * paragraph is and Mapo can say where a quote was found. A line a header
 * or a footer repeats on most pages stays once; a page's number does not
 * tell such lines apart, any other number does. A page's links follow its
 * text as Markdown links, so the addresses of media among them become
 * candidates as a text's do. Mapo reads no metadata and never the images a
 * PDF holds: a page with no text, as a scan, is not read, and a PDF whose
 * every page has none is `scanned`. A PDF with a password, even one that
 * opens without it and only guards its permissions, is `protected`.
 */

import { pageMarkOf } from "../../shared/citations";
import type { MapoAiSourcePart } from "../../shared/gateway";
import { isRecord } from "../../shared/guards";
import { DEFAULT_LIMITS } from "../run/options";
import { MapoAiReadRefused } from "./refused";
import type { MapoAiReader, MapoAiReaderLimits, MapoAiReadFile } from "./types";

/** The characters a PDF's bytes start with. */
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
/** A page with fewer characters than this, not counting spaces, has no text. */
const MIN_PAGE_CHARS = 3;
/** The pixels of an image pdf.js may decode; text is read without decoding any. */
const MAX_IMAGE_PIXELS = 16_777_216;
/** A repeated line counts on at least this many pages… */
const MIN_REPEATS = 3;
/** …and on at least this share of the pages with text. */
const REPEAT_SHARE = 0.5;
/** The lines at each end of a page where a header or a footer stands. */
const EDGE_LINES = 2;
/** Characters of a link's label, taken from the text under it. */
const MAX_LABEL = 200;
/** Characters of a link's address. */
const MAX_ADDRESS = 2048;

/** The limits a call without them reads within: Mapo's defaults. */
const DEFAULT_READER_LIMITS: MapoAiReaderLimits = {
  maxChars: DEFAULT_LIMITS.maxSourceChars,
  maxPdfPages: DEFAULT_LIMITS.maxPdfPages,
  pdfSeconds: DEFAULT_LIMITS.pdfSeconds,
};

/** How pdf.js opens a PDF: closed, quiet. */
const OPENING = {
  isEvalSupported: false,
  disableFontFace: true,
  useSystemFonts: false,
  maxImageSize: MAX_IMAGE_PIXELS,
  // Errors only: a missing font of the standard fourteen is no news.
  verbosity: 0,
} as const;

/** A page as the reader keeps it: its number, its lines, its links. */
interface PageText {
  number: number;
  lines: string[];
  links: string[];
}

export const pdfReader: MapoAiReader = {
  id: "pdf",
  label: "PDF",
  extensions: ["pdf"],
  types: ["application/pdf"],
  async read(file: MapoAiReadFile, given?: MapoAiReaderLimits) {
    const limits = given ?? DEFAULT_READER_LIMITS;
    const isPdf = PDF_MAGIC.every((byte, at) => file.bytes[at] === byte);
    if (!isPdf) throw new Error("The file does not start as a PDF");
    const { getDocumentProxy } = await import("unpdf");
    // pdf.js takes the bytes it is given: a copy keeps the file's own.
    const pdf = await getDocumentProxy(
      new Uint8Array(file.bytes),
      OPENING,
    ).catch((error: unknown) => {
      if (isPasswordError(error)) throw protectedRefusal();
      throw error;
    });
    try {
      await refuseEncrypted(pdf);
      if (pdf.numPages > limits.maxPdfPages) {
        throw new MapoAiReadRefused({
          status: "too-long",
          reason: "pages",
          chars: 0,
        });
      }
      const pages = await pagesOf(pdf, limits);
      const read = pages.filter(hasText);
      if (!read.length) {
        throw new MapoAiReadRefused({ status: "empty", reason: "scanned" });
      }
      const text = withoutRepeats(read).map(pageText).join("\n\n");
      const part: MapoAiSourcePart = { kind: "text", text, name: file.name };
      const pagesUnread = pages.length - read.length;
      return { parts: [part], ...(pagesUnread ? { pagesUnread } : {}) };
    } finally {
      await pdf.loadingTask.destroy();
    }
  },
};

type PdfDocument = Awaited<
  ReturnType<(typeof import("unpdf"))["getDocumentProxy"]>
>;

/**
 * Every page's text and links, one page after the other, within the
 * limits: the time is looked at before each page and after its text, so
 * one slow step can still overrun it; the text is measured as it grows.
 */
async function pagesOf(
  pdf: PdfDocument,
  limits: MapoAiReaderLimits,
): Promise<PageText[]> {
  const started = Date.now();
  const pages: PageText[] = [];
  let chars = 0;
  const refuseIfLate = () => {
    const isLate = Date.now() - started > limits.pdfSeconds * 1000;
    if (isLate) {
      throw new MapoAiReadRefused({
        status: "too-long",
        reason: "time",
        chars,
      });
    }
  };
  for (let number = 1; number <= pdf.numPages; number++) {
    refuseIfLate();
    const page = await pdf.getPage(number);
    let content: Awaited<ReturnType<typeof page.getTextContent>>;
    let annotations: unknown;
    try {
      content = await page.getTextContent();
      refuseIfLate();
      annotations = await page.getAnnotations();
    } finally {
      page.cleanup();
    }
    const items = textItemsOf(content.items);
    const lines = linesOf(items);
    const links = linksOf(annotations, items);
    chars += [...lines, ...links].reduce((sum, line) => sum + line.length, 0);
    if (chars > limits.maxChars) {
      throw new MapoAiReadRefused({ status: "too-long", chars });
    }
    pages.push({ number, lines, links });
  }
  return pages;
}

/** A text item of pdf.js: its string, the end of a line, where it stands. */
interface TextItem {
  str: string;
  hasEOL: boolean;
  x: number;
  y: number;
}

/** The text items of a page's content, as outside data. */
function textItemsOf(items: readonly unknown[]): TextItem[] {
  return items.flatMap((item): TextItem[] => {
    const isText = isRecord(item) && typeof item.str === "string";
    if (!isText) return [];
    const transform = Array.isArray(item.transform) ? item.transform : [];
    const x = Number(transform[4]);
    const y = Number(transform[5]);
    return [
      {
        str: String(item.str),
        hasEOL: item.hasEOL === true,
        x: Number.isFinite(x) ? x : 0,
        y: Number.isFinite(y) ? y : 0,
      },
    ];
  });
}

/**
 * A page's lines, as pdf.js writes them: its items one after the other,
 * a new line where one ends a line. pdf.js puts a space between the cells
 * of a table's row, so a row stays one line.
 */
function linesOf(items: readonly TextItem[]): string[] {
  const text = items
    .map((item) => item.str + (item.hasEOL ? "\n" : ""))
    .join("");
  return text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/**
 * A page's links to the web, as Markdown links: the text under the link
 * as its label when there is some, else its address. Each address once.
 */
function linksOf(annotations: unknown, items: readonly TextItem[]): string[] {
  if (!Array.isArray(annotations)) return [];
  const seen = new Set<string>();
  return annotations.flatMap((annotation: unknown): string[] => {
    if (!isRecord(annotation) || annotation.subtype !== "Link") return [];
    const address = webAddressOf(annotation.url);
    if (!address || seen.has(address)) return [];
    seen.add(address);
    const label = labelOf(annotation.rect, items) || address;
    return [`[${label}](${address})`];
  });
}

/** An address of the web a link may carry, written so Markdown keeps it whole. */
function webAddressOf(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > MAX_ADDRESS) return undefined;
  try {
    const url = new URL(value);
    const isWeb = url.protocol === "http:" || url.protocol === "https:";
    if (!isWeb) return undefined;
    // `(`, `)` and spaces would end the Markdown link: written encoded.
    return url.href.replace(
      /[()\s]/g,
      (char) =>
        `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`,
    );
  } catch {
    return undefined;
  }
}

/** The words that stand inside a link's rectangle, joined, without brackets. */
function labelOf(rect: unknown, items: readonly TextItem[]): string {
  const isRect =
    Array.isArray(rect) &&
    rect.length === 4 &&
    rect.every((one) => typeof one === "number");
  if (!isRect) return "";
  const [x1, y1, x2, y2] = rect as number[];
  const left = Math.min(x1 ?? 0, x2 ?? 0) - 1;
  const right = Math.max(x1 ?? 0, x2 ?? 0) + 1;
  const bottom = Math.min(y1 ?? 0, y2 ?? 0) - 2;
  const top = Math.max(y1 ?? 0, y2 ?? 0) + 2;
  const inside = items.filter((item) => {
    const isAcross = item.x >= left && item.x <= right;
    const isAlong = item.y >= bottom && item.y <= top;
    return isAcross && isAlong;
  });
  return inside
    .map((item) => item.str)
    .join("")
    .replace(/[[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_LABEL);
}

function hasText(page: PageText): boolean {
  const chars = page.lines.join("").replace(/\s/g, "").length;
  return chars >= MIN_PAGE_CHARS;
}

/**
 * The pages without the lines a header or a footer repeats: a line among
 * the first or the last lines of at least three pages, and of half the
 * pages, stays only on the first page it is on. A page's number does not
 * tell two lines apart, so "Page 2 of 9" and "Page 3 of 9" are one line;
 * any other number does, so "Day 2" and "Total: 340" stay on their pages.
 */
function withoutRepeats(pages: readonly PageText[]): PageText[] {
  const edgesOf = (page: PageText) =>
    new Set(
      [
        ...page.lines.slice(0, EDGE_LINES),
        ...page.lines.slice(-EDGE_LINES),
      ].map(repeatKey),
    );
  const counts = new Map<string, number>();
  for (const page of pages) {
    for (const key of edgesOf(page))
      counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const least = Math.max(MIN_REPEATS, Math.ceil(pages.length * REPEAT_SHARE));
  const repeated = new Set(
    [...counts].filter(([, count]) => count >= least).map(([key]) => key),
  );
  if (!repeated.size) return [...pages];
  const kept = new Set<string>();
  return pages.map((page) => {
    const last = page.lines.length - EDGE_LINES;
    const lines = page.lines.filter((line, at) => {
      const isEdge = at < EDGE_LINES || at >= last;
      const key = repeatKey(line);
      if (!isEdge || !repeated.has(key)) return true;
      if (kept.has(key)) return false;
      kept.add(key);
      return true;
    });
    return { ...page, lines };
  });
}

/** A page's number at the end of a line: "Page 2 of 9", "Pagina 3", "p. 4". */
const PAGE_LABEL =
  /\b(?:page|pagina|pag\.?|p\.)\s*\d+(?:\s*(?:of|di|su|\/)\s*\d+)?$/;
/** A page's number alone on its line: "3", "2/9", "2 of 9", "- 5 -". */
const PAGE_ALONE = /^[-–—(]?\s*\d+(?:\s*(?:of|di|su|\/)\s*\d+)?\s*[-–—)]?$/;

/** A line as repeats are counted: its words, with a page's number as `#`. */
function repeatKey(line: string): string {
  const key = line.toLowerCase().replace(/\s+/g, " ").trim();
  if (PAGE_ALONE.test(key)) return "#";
  return key.replace(PAGE_LABEL, "#");
}

/** A page as the source writes it: its mark, its lines, its links. */
function pageText(page: PageText): string {
  return [pageMarkOf(page.number), ...page.lines, ...page.links].join("\n");
}

/**
 * Refuses a PDF that holds an encryption dictionary: one that opens
 * without a password still hides its objects behind it, so it is read as
 * the media checks read it, as one Mapo cannot check.
 */
async function refuseEncrypted(pdf: PdfDocument): Promise<void> {
  const metadata: unknown = await pdf.getMetadata().catch(() => undefined);
  const info = isRecord(metadata) ? metadata.info : undefined;
  const isEncrypted =
    isRecord(info) &&
    typeof info.EncryptFilterName === "string" &&
    info.EncryptFilterName !== "";
  if (isEncrypted) throw protectedRefusal();
}

function isPasswordError(error: unknown): boolean {
  return isRecord(error) && error.name === "PasswordException";
}

function protectedRefusal(): MapoAiReadRefused {
  return new MapoAiReadRefused({ status: "failed", reason: "protected" });
}
