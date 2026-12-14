/**
 * What an Office document or an OpenDocument carries that runs code, or
 * that reaches outside it as it opens, which `file-type` does not look
 * for. It tells a DOCX from a DOCM by the type its `[Content_Types].xml`
 * declares, but a document can still hold macros under another type,
 * ActiveX controls, embedded OLE objects (`embeddings/*.bin`) or embedded
 * documents with macros, and an OpenDocument its Basic or its scripts
 * (`macros`). An Office document also reaches outside when one of its
 * relationships points out of it to what it loads as it opens (a
 * template, an object, a frame, a subdocument, a picture, another
 * workbook) on anything but a local path, or when a workbook keeps a DDE
 * or OLE link (`external`); links the operator follows (`hyperlink`) and
 * media played on demand pass. The names in the ZIP's directory are read,
 * and only the relationships and the external links are unzipped, within
 * a bound. Not read: a document's fields (`DDEAUTO`, `INCLUDEPICTURE`)
 * and an OpenDocument's events. Pure: web APIs.
 */

import type { MapoAiMediaRefusal } from "../../../shared/media";
import { unzippedEntry, zipEntries } from "../../zip";

/** The parts that run code in an Office document. */
const OFFICE_CODE = [
  /(^|\/)vbaproject\.bin$/,
  /(^|\/)vbadata\.xml$/,
  /(^|\/)activex\//,
  /(^|\/)embeddings\/[^/]*\.bin$/,
  /(^|\/)embeddings\/[^/]*\.(docm|dotm|xlsm|xltm|xlam|xlsb|pptm|potm|ppsm|ppam|sldm)$/,
  /^xl\/macrosheets\//,
];
/** The parts that run code in an OpenDocument. */
const OPEN_DOCUMENT_CODE = [/^basic\//, /^scripts\//];
/** The parts that say where an Office document's parts point. */
const RELATIONSHIPS = /(^|\/)_rels\/[^/]*\.rels$/;
/** A workbook's links to other workbooks and programs. */
const EXTERNAL_LINKS = /^xl\/externallinks\/[^/]*\.xml$/;
/** The relationships whose target a document loads as it opens. */
const LOADED =
  /\/(attachedtemplate|oleobject|frame|subdocument|externallinkpath|image)$/;
/** A relationship, its attributes quoted, so a `>` in a value does not end it. */
const RELATIONSHIP =
  /<(?:[\w.-]+:)?Relationship\b((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*\/?>/g;
/** A workbook's DDE and OLE links. */
const PROGRAM_LINK = /<(?:[\w.-]+:)?(?:ddeLink|oleLink)\b/i;
/** A path on the operator's own disk: `C:\…`, `file:///C:/…`. */
const LOCAL_PATH = /^(?:file:\/\/\/)?[a-z]:[\\/]/i;
/** Bytes the relationships and the external links may unzip into together. */
const MAX_READ_BYTES = 16 * 1024 * 1024;

/**
 * Why an Office document or an OpenDocument is refused: `macros` for the
 * code it holds, `external` for what it loads from outside as it opens;
 * `undefined` when it passes.
 * @throws Error for a ZIP whose directory cannot be read, or parts that
 *   cannot be unzipped within the bound
 */
export async function documentRefusal(
  input: Uint8Array,
): Promise<Extract<MapoAiMediaRefusal, "macros" | "external"> | undefined> {
  const entries = zipEntries(input, "document");
  if (!entries.length) throw new Error("A document without its ZIP directory");
  const code = [...OFFICE_CODE, ...OPEN_DOCUMENT_CODE];
  const runsCode = entries.some((entry) => {
    const name = entry.name.toLowerCase();
    return code.some((pattern) => pattern.test(name));
  });
  if (runsCode) return "macros";

  const parts = entries.filter((entry) => {
    const name = entry.name.toLowerCase();
    return RELATIONSHIPS.test(name) || EXTERNAL_LINKS.test(name);
  });
  const declared = parts.reduce((sum, entry) => sum + entry.size, 0);
  if (declared > MAX_READ_BYTES) {
    throw new Error("A document whose relationships are too large to read");
  }
  for (const entry of parts) {
    const bytes = await unzippedEntry(input, entry, "document");
    const xml = new TextDecoder().decode(bytes);
    const isLink = EXTERNAL_LINKS.test(entry.name.toLowerCase());
    if (isLink ? PROGRAM_LINK.test(xml) : loadsFromOutside(xml)) {
      return "external";
    }
  }
  return undefined;
}

/**
 * Whether a part's relationships point out of the document, to what it
 * loads as it opens, on anything but a local path: a server's address, a
 * share (`\\host\…`), a relative path.
 */
function loadsFromOutside(xml: string): boolean {
  for (const match of xml.matchAll(RELATIONSHIP)) {
    const attributes = match[1] ?? "";
    const mode = attributeOf(attributes, "TargetMode")?.trim().toLowerCase();
    if (mode !== "external") continue;
    const type = attributeOf(attributes, "Type")?.trim().toLowerCase() ?? "";
    const target = attributeOf(attributes, "Target")?.trim() ?? "";
    if (LOADED.test(type) && !LOCAL_PATH.test(target)) return true;
  }
  return false;
}

/** An attribute's value, its characters' references decoded; `undefined` when it is not there. */
function attributeOf(attributes: string, name: string): string | undefined {
  const pattern = new RegExp(
    `(?:^|\\s)(?:[\\w.-]+:)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,
    "i",
  );
  const match = pattern.exec(attributes);
  if (!match) return undefined;
  return decodeReferences(match[1] ?? match[2] ?? "");
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

/** XML's references: `&#69;`, `&#x45;` and the five named ones. */
function decodeReferences(value: string): string {
  return value.replace(
    /&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi,
    (whole, hex?: string, decimal?: string, named?: string) => {
      if (named) return ENTITIES[named.toLowerCase()] ?? whole;
      const code = hex ? Number.parseInt(hex, 16) : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    },
  );
}
