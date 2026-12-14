/**
 * Small PDFs written by the tests, with no dependency: pages of text in
 * Helvetica, a link on a page, an `/Info` dictionary, and the standard
 * security handler (RC4, 40 bits) for a PDF that asks a password and one
 * that opens without it and only guards its permissions.
 */
import { createHash } from "node:crypto";

/** A page: its lines, each at its own height; a row's cells side by side. */
export interface PdfPage {
  lines?: readonly (string | readonly string[])[];
  /** A link over the first line: its address. */
  link?: string;
}

export interface PdfOptions {
  /** The `/Info` dictionary's title, which the reader never reads. */
  title?: string;
  /** Encrypts the PDF: with a user password it asks one to open. */
  encrypt?: { user: string };
}

const PAD = Uint8Array.from([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41, 0x64, 0x00, 0x4e, 0x56, 0xff,
  0xfa, 0x01, 0x08, 0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80, 0x2f, 0x0c,
  0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);
const ID = "0123456789abcdef";
/** Neither print nor change: what a permissions password guards. */
const PERMISSIONS = -44;

/** A PDF of these pages, as bytes. */
export function pdfOf(
  pages: readonly PdfPage[],
  options: PdfOptions = {},
): Uint8Array {
  const objects: Uint8Array[] = [];
  const add = (body: Uint8Array | string): number => {
    objects.push(typeof body === "string" ? latin1(body) : body);
    return objects.length;
  };
  const security = options.encrypt
    ? securityOf(options.encrypt.user, "owner")
    : undefined;
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pagesId = add("PAGES");
  const pageIds = pages.map((page) => {
    const content = contentOf(page);
    const contentId = objects.length + 1;
    const stream = security
      ? rc4(objectKey(security.key, contentId), content)
      : content;
    add(
      concat(
        latin1(`<< /Length ${stream.length} >>\nstream\n`),
        stream,
        latin1("\nendstream"),
      ),
    );
    const annots = page.link
      ? ` /Annots [${add(
          `<< /Type /Annot /Subtype /Link /Rect [70 735 400 755] /Border [0 0 0] /A << /S /URI /URI (${page.link}) >> >>`,
        )} 0 R]`
      : "";
    return add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${font} 0 R >> >>${annots} >>`,
    );
  });
  objects[pagesId - 1] = latin1(
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
  );
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  const info =
    options.title && !security
      ? add(`<< /Title (${options.title}) >>`)
      : undefined;
  const encrypt = security
    ? add(
        `<< /Filter /Standard /V 1 /R 2 /O <${hex(security.owner)}> /U <${hex(security.user)}> /P ${PERMISSIONS} >>`,
      )
    : undefined;

  const parts: Uint8Array[] = [latin1("%PDF-1.4\n")];
  let length = parts[0]?.length ?? 0;
  const offsets: number[] = [];
  objects.forEach((body, at) => {
    offsets.push(length);
    const object = concat(
      latin1(`${at + 1} 0 obj\n`),
      body,
      latin1("\nendobj\n"),
    );
    parts.push(object);
    length += object.length;
  });
  const xref = [
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`,
    ...offsets.map(
      (offset) => `${String(offset).padStart(10, "0")} 00000 n \n`,
    ),
  ].join("");
  const trailer = [
    `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R`,
    info ? ` /Info ${info} 0 R` : "",
    encrypt
      ? ` /Encrypt ${encrypt} 0 R /ID [<${hex(latin1(ID))}><${hex(latin1(ID))}>]`
      : "",
    ` >>\nstartxref\n${length}\n%%EOF\n`,
  ].join("");
  parts.push(latin1(xref + trailer));
  return concat(...parts);
}

/** The text operators of a page: each line on its own height, a row's cells 150 points apart. */
function contentOf(page: PdfPage): Uint8Array {
  const lines = page.lines ?? [];
  const operators = lines.map((line, at) => {
    const y = 740 - at * 20;
    const cells = typeof line === "string" ? [line] : [...line];
    const shown = cells
      .map((cell, column) =>
        column === 0 ? `(${cell}) Tj` : `150 0 Td (${cell}) Tj`,
      )
      .join(" ");
    return `BT /F1 12 Tf 72 ${y} Td ${shown} ET`;
  });
  return latin1(operators.join(" "));
}

interface Security {
  key: Uint8Array;
  owner: Uint8Array;
  user: Uint8Array;
}

/** The standard security handler's values, revision 2, as a PDF writer computes them. */
function securityOf(userPassword: string, ownerPassword: string): Security {
  const owner = rc4(
    md5(padded(ownerPassword)).subarray(0, 5),
    padded(userPassword),
  );
  const permissions = new Uint8Array(4);
  new DataView(permissions.buffer).setInt32(0, PERMISSIONS, true);
  const key = md5(
    concat(padded(userPassword), owner, permissions, latin1(ID)),
  ).subarray(0, 5);
  return { key, owner, user: rc4(key, PAD) };
}

function objectKey(key: Uint8Array, number: number): Uint8Array {
  const suffix = Uint8Array.from([
    number & 0xff,
    (number >> 8) & 0xff,
    (number >> 16) & 0xff,
    0,
    0,
  ]);
  return md5(concat(key, suffix)).subarray(0, 10);
}

function padded(password: string): Uint8Array {
  return concat(latin1(password), PAD).subarray(0, 32);
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const state = Array.from({ length: 256 }, (_, at) => at);
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + (state[i] ?? 0) + (key[i % key.length] ?? 0)) % 256;
    [state[i], state[j]] = [state[j] ?? 0, state[i] ?? 0];
  }
  const out = new Uint8Array(data.length);
  let i = 0;
  j = 0;
  data.forEach((byte, at) => {
    i = (i + 1) % 256;
    j = (j + (state[i] ?? 0)) % 256;
    [state[i], state[j]] = [state[j] ?? 0, state[i] ?? 0];
    out[at] = byte ^ (state[((state[i] ?? 0) + (state[j] ?? 0)) % 256] ?? 0);
  });
  return out;
}

function md5(data: Uint8Array): Uint8Array {
  return new Uint8Array(createHash("md5").update(data).digest());
}

function latin1(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);
}

function hex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function concat(...chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(
    chunks.reduce((sum, chunk) => sum + chunk.length, 0),
  );
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
