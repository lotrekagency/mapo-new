/**
 * The checks of a text the AI wrote (`write`, Write): what code can say of
 * a written text without proving it true. The numbers and links it states
 * that no source gives, the placeholders it should not hold, the passages
 * it copies from the material. They flag; they never change the text, and
 * the operator decides. Pure: the gateway checks, the browser shows.
 */

import { numbersIn, writesLink } from "./citations";

/** Words in a row the same as the material that make a passage copied. */
export const MAPO_AI_COPIED_WORDS = 25;
/** Numbers and links without a source a check names at most. */
const MAX_UNSOURCED = 20;
/** Placeholders a check names at most. */
const MAX_PLACEHOLDERS = 10;

/** What the checks compare a text with. */
export interface MapoAiWriteMaterial {
  /** Every text of the material: the request, the record, the source's parts. */
  texts: readonly string[];
  /** The parts a passage may be copied from, by name: the record's and the source's. */
  parts: readonly { name?: string; text: string }[];
}

/** A fact of the text, as the checks count it: what it states, and whether a source backs it. */
export interface MapoAiCheckedFact {
  fact: string;
  url?: string;
  /** A source backs it: a quote found, a page of the search, an address the model names. */
  sourced: boolean;
}

/** A passage of the text the same as the material. */
export interface MapoAiCopiedPassage {
  /** Its words in a row. */
  words: number;
  /** The part of the material it comes from, when the part has a name. */
  part?: string;
}

/** Words as the copied check compares them: letters and digits, lowercase. */
function wordsOf(text: string): string[] {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

/** The addresses a plain text writes, `http` and `https`, without the punctuation after them. */
export function plainLinksIn(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s<>"'()[\]]+/gi) ?? [];
  return [...new Set(found.map((link) => link.replace(/[.,;:!?]+$/, "")))];
}

/**
 * The numbers and links the text states that neither the material nor a
 * fact with a source gives: what a reader of the record could find
 * invented. A number counts by its value (`1.200` and `1200` are one), a
 * link by its address as `writesLink()` reads it.
 *
 * @param text The words a person reads: rich text without its tags.
 * @param links The addresses the text links to.
 */
export function unsourcedIn(
  text: string,
  links: readonly string[],
  facts: readonly MapoAiCheckedFact[],
  material: MapoAiWriteMaterial,
): string[] {
  const sourced = facts.filter((fact) => fact.sourced);
  const known = new Set([
    ...materialNumbers(material.texts),
    ...sourced.flatMap((fact) => numbersIn(fact.fact)),
  ]);
  const found: string[] = [];
  for (const value of numbersIn(text)) {
    if (!known.has(value)) found.push(String(value));
  }
  const written = [
    ...material.texts,
    ...sourced.flatMap((fact) => [fact.fact, fact.url ?? ""]),
  ];
  for (const link of links) {
    const isGiven = written.some((one) => one && writesLink(one, link));
    if (!isGiven) found.push(link);
  }
  return [...new Set(found)].slice(0, MAX_UNSOURCED);
}

/** What a written text should never hold: a gap left for a person to fill. */
const PLACEHOLDERS = [
  // `[name]`, but not a link's text (`[the programme](…)`).
  /\[[^\]\n]{1,40}\](?!\()/g,
  /\{\{[^}\n]{1,40}\}\}/g,
  /lorem ipsum/gi,
  /\b(?:TBD|TBA|TODO|XXX+)\b/g,
];

/** The placeholders a text writes, each once, as it writes them. */
export function placeholdersIn(text: string): string[] {
  const found = new Set<string>();
  for (const pattern of PLACEHOLDERS) {
    for (const match of text.match(pattern) ?? []) found.add(match.trim());
  }
  return [...found].slice(0, MAX_PLACEHOLDERS);
}

/**
 * What the checks read of the material, once per list: an answer checks
 * every text it writes against the same material, and the parts can be
 * long. Keyed by the list itself, which the checks never change.
 */
const materialNumbersOf = new WeakMap<object, readonly number[]>();
const partShinglesOf = new WeakMap<object, (Set<string> | undefined)[]>();

/** The numbers the material's texts write, read once per list of texts. */
function materialNumbers(texts: readonly string[]): readonly number[] {
  const known = materialNumbersOf.get(texts);
  if (known) return known;
  const read = texts.flatMap((one) => numbersIn(one));
  materialNumbersOf.set(texts, read);
  return read;
}

/**
 * The runs of {@link MAPO_AI_COPIED_WORDS} words of each part, read once
 * per list of parts; `undefined` for a part shorter than that.
 */
function partShingles(
  parts: MapoAiWriteMaterial["parts"],
): (Set<string> | undefined)[] {
  const known = partShinglesOf.get(parts);
  if (known) return known;
  const size = MAPO_AI_COPIED_WORDS;
  const read = parts.map((part) => {
    const source = wordsOf(part.text);
    if (source.length < size) return undefined;
    const shingles = new Set<string>();
    for (let at = 0; at + size <= source.length; at++) {
      shingles.add(source.slice(at, at + size).join(" "));
    }
    return shingles;
  });
  partShinglesOf.set(parts, read);
  return read;
}

/**
 * The passages of the text the same as a part of the material, at least
 * {@link MAPO_AI_COPIED_WORDS} words in a row: the longest for each part.
 * The parts are read once per list, however many texts are checked.
 */
export function copiedIn(
  text: string,
  parts: MapoAiWriteMaterial["parts"],
): MapoAiCopiedPassage[] {
  const words = wordsOf(text);
  const size = MAPO_AI_COPIED_WORDS;
  if (words.length < size) return [];
  const found: MapoAiCopiedPassage[] = [];
  const shinglesOfParts = partShingles(parts);
  for (const [index, part] of parts.entries()) {
    const shingles = shinglesOfParts[index];
    if (!shingles) continue;
    let longest = 0;
    let run = 0;
    for (let at = 0; at + size <= words.length; at++) {
      const isCopied = shingles.has(words.slice(at, at + size).join(" "));
      run = isCopied ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    if (longest) {
      found.push({
        words: longest + size - 1,
        ...(part.name ? { part: part.name } : {}),
      });
    }
  }
  return found;
}
