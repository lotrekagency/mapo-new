/**
 * The check of an RTF document: it is refused when it embeds or links an
 * object (`\object`, `\objdata` and the other `\obj…` words), the way RTF
 * carries OLE objects and the code that comes with them (`macros`), and
 * when it names a template (`\template`), which Word loads as it opens the
 * document, macros and all, from wherever the path leads (`external`): RTF
 * can write a path in so many ways that only its absence is safe. A
 * control word counts only where a backslash starts it, not where `\\`
 * writes a backslash in the text. Not read: its fields (`DDEAUTO`,
 * `INCLUDEPICTURE`). Pure.
 */

import type { MapoAiMediaRefusal } from "../../../shared/media";

/** The control words of an object. */
const OBJECT_WORDS = new Set([
  "object",
  "objdata",
  "objemb",
  "objlink",
  "objautlink",
  "objsub",
  "objpub",
  "objicemb",
  "objhtml",
  "objocx",
]);
const BACKSLASH = 0x5c;

/**
 * Why an RTF document is refused: `macros` for an object, `external` for a
 * template; `undefined` when it passes.
 */
export function rtfRefusal(
  input: Uint8Array,
): Extract<MapoAiMediaRefusal, "macros" | "external"> | undefined {
  let refusal: Extract<MapoAiMediaRefusal, "macros" | "external"> | undefined;
  let at = input.indexOf(BACKSLASH);
  while (at >= 0) {
    let backslashes = 1;
    while (input[at + backslashes] === BACKSLASH) backslashes += 1;
    // `\\` writes a backslash: only an odd run starts a control word.
    const start = at + backslashes;
    const isControlWord = backslashes % 2 === 1;
    const word = isControlWord ? wordAt(input, start) : "";
    if (OBJECT_WORDS.has(word)) return "macros";
    if (word === "template") refusal = "external";
    at = input.indexOf(BACKSLASH, start);
  }
  return refusal;
}

/** The lowercase letters of a control word at `at`, up to 16. */
function wordAt(input: Uint8Array, at: number): string {
  let word = "";
  let index = at;
  while (word.length < 16) {
    const byte = input[index] ?? 0;
    const isLetter = byte >= 0x61 && byte <= 0x7a;
    if (!isLetter) break;
    word += String.fromCharCode(byte);
    index += 1;
  }
  return word;
}
