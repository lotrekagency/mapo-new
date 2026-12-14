/**
 * The checks of a text the AI wrote (`write`, Write): what code can say of
 * a written text without proving it true. The numbers and links it states
 * that no source gives, the placeholders it should not hold, the passages
 * it copies from the material. They flag; they never change the text, and
 * the operator decides. Pure: the gateway checks, the browser shows.
 */

import { numbersIn, writesLink } from "./citations";
import { mapoAiPageKey } from "./pages";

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
  /** The pages the call's web search returned, by their key (`mapoAiPageKey()`): a link to one is given. */
  pages?: ReadonlySet<string>;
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

/**
 * Words as the copied check compares them: words of three letters or
 * more, lowercase. Digits, and the short words every sentence has ("di",
 * "la", "of"), would make one fact restated in a sentence a copy.
 */
function wordsOf(text: string): string[] {
  return (
    text
      .normalize("NFKC")
      .toLowerCase()
      .match(/\p{L}{3,}/gu) ?? []
  );
}

/** A dash between two digits: a range or a separator, never a minus. */
const DASH_BETWEEN_DIGITS = /(\d)\s*[-\u2010-\u2015\u2212]\s*(?=\d)/gu;
/** A time on the 24-hour clock, its seconds too: `21:00`, `9:30`, `21:00:00`. */
const TIME = /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/g;
/** An address or an email: their digits are no numbers the text states. */
const ADDRESS = /https?:\/\/\S+|\bwww\.\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/giu;
/** The number of a list's item at the start of a line: `1.`, `2)`. */
const ITEM_NUMBER = /^\s*\d{1,3}[.)]\s+/gmu;

/**
 * A text as the number check reads it. A dash between digits is a range or
 * a separator (1452-1519, 080 555-1234, the ISO date 2026-10-02 read as
 * 2026, 10 and 2), never a minus; a time is its hour and minutes, and
 * `:00` adds none (21:00 is the 21 of "at 21"); the digits of an address,
 * an email or a list's numbering are not numbers the text states.
 */
function forNumbers(text: string): string {
  return text
    .replace(ADDRESS, " ")
    .replace(ITEM_NUMBER, "")
    .replace(DASH_BETWEEN_DIGITS, "$1 ")
    .replace(TIME, (_time: string, hours: string, minutes: string) =>
      minutes === "00" ? hours : `${hours} ${minutes}`,
    );
}

/** The numbers a text states, as {@link forNumbers} reads it. */
function statedNumbers(text: string): number[] {
  return numbersIn(forNumbers(text));
}

/** A piece of a written text, as the banner shows it: flagged when a check names it. */
export interface MapoAiWrittenPiece {
  text: string;
  flagged: boolean;
}

/** Digits as a text writes a number, with its separators; the sign is read apart. */
const DIGITS = /\d(?:[\d.,'\u00A0\u202F]*\d)?/g;

/** A flag of `unsourced` that is a number, as the check writes one: `1200`, `-5`, `2.5`. */
const NUMBER_FLAG = /^-?\d+(?:\.\d+)?$/;

/**
 * A written text in pieces, each number, link and placeholder its checks
 * flag marked, as the checks read them: a number by its value, never inside
 * an address or as a list's numbering (the flag `1200` marks `1.200`, the
 * flag `25` never the 25 of 2025); a link and a placeholder as written.
 *
 * @param text The words a person reads: rich text without its tags.
 * @param unsourced The numbers and links of `checks.unsourced`.
 * @param placeholders The placeholders of `checks.placeholders`.
 */
export function mapoAiWrittenPieces(
  text: string,
  unsourced: readonly string[] = [],
  placeholders: readonly string[] = [],
): MapoAiWrittenPiece[] {
  const spans: (readonly [number, number])[] = [];
  const isNumberFlag = (flag: string): boolean => NUMBER_FLAG.test(flag);
  const words = [
    ...unsourced.filter((flag) => !isNumberFlag(flag)),
    ...placeholders,
  ].filter((word) => word !== "");
  for (const word of words) {
    let at = text.indexOf(word);
    while (at !== -1) {
      spans.push([at, at + word.length]);
      at = text.indexOf(word, at + word.length);
    }
  }
  const numbers = new Set(unsourced.filter(isNumberFlag));
  if (numbers.size) spans.push(...numberSpans(text, numbers));
  return piecesOf(text, spans);
}

/** Where the text writes one of `numbers`, by value, as the number check reads it. */
function numberSpans(
  text: string,
  numbers: ReadonlySet<string>,
): (readonly [number, number])[] {
  const addresses = Array.from(
    text.matchAll(ADDRESS),
    (match) => [match.index, match.index + match[0].length] as const,
  );
  const spans: (readonly [number, number])[] = [];
  for (const match of text.matchAll(DIGITS)) {
    const start = match.index;
    const end = start + match[0].length;
    const isInAddress = addresses.some(
      ([from, to]) => start >= from && end <= to,
    );
    const before = text.slice(0, start);
    const isItemNumber =
      /(?:^|\n)[ \t]*$/.test(before) && /^[.)]\s/.test(text.slice(end));
    const [value] = numbersIn(match[0]);
    if (isInAddress || isItemNumber || value === undefined) continue;
    // A minus, but not a dash between two digits (a range, a date).
    const isNegative =
      /[-\u2212]$/.test(before) && !/\d\s*[-\u2010-\u2015\u2212]$/.test(before);
    if (numbers.has(String(isNegative ? -value : value)))
      spans.push([isNegative ? start - 1 : start, end]);
  }
  return spans;
}

/** The text cut at the spans, each span flagged; a span over an earlier one is left out. */
function piecesOf(
  text: string,
  spans: readonly (readonly [number, number])[],
): MapoAiWrittenPiece[] {
  const pieces: MapoAiWrittenPiece[] = [];
  const ordered = [...spans].sort(
    (one, other) => one[0] - other[0] || other[1] - one[1],
  );
  let at = 0;
  for (const [from, to] of ordered) {
    if (from < at) continue;
    if (from > at) pieces.push({ text: text.slice(at, from), flagged: false });
    pieces.push({ text: text.slice(from, to), flagged: true });
    at = to;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), flagged: false });
  return pieces;
}

/** The addresses a plain text writes, `http` and `https`, without the punctuation after them. */
export function plainLinksIn(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s<>"'()[\]]+/gi) ?? [];
  return [...new Set(found.map((link) => link.replace(/[.,;:!?]+$/, "")))];
}

/**
 * The numbers and links the text states that neither the material nor a
 * fact with a source gives: what a reader of the record could find
 * invented. A number counts by its value (`1.200` and `1200` are one), on
 * both sides as {@link forNumbers} reads it, so a range, a time or a date
 * written another way is no news; a link by its address as `writesLink()`
 * reads it. `facts` are those of the whole answer: a fact a text states
 * is sourced for every text that repeats it.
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
    ...sourced.flatMap((fact) => statedNumbers(fact.fact)),
  ]);
  const found: string[] = [];
  for (const value of statedNumbers(text)) {
    if (!known.has(value)) found.push(String(value));
  }
  const written = [
    ...material.texts,
    ...sourced.flatMap((fact) => [fact.fact, fact.url ?? ""]),
  ];
  for (const link of links) {
    const isSearched = material.pages?.has(mapoAiPageKey(link)) === true;
    const isGiven =
      isSearched || written.some((one) => one && writesLink(one, link));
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
  // XXX is also thirty, as in "XXX secolo": four X or more are a gap.
  /\b(?:TBD|TBA|TODO|X{4,}|x{3,})\b/g,
];

/** Brackets an editor writes, never a gap: `[1]`, `[…]`, `[sic]`. */
const EDITORIAL = /^\[(?:\d{1,3}|\.{3}|…|sic)\]$/iu;

/** The placeholders a text writes, each once, as it writes them. */
export function placeholdersIn(text: string): string[] {
  const found = new Set<string>();
  for (const pattern of PLACEHOLDERS) {
    for (const match of text.match(pattern) ?? []) {
      const placeholder = match.trim();
      if (!EDITORIAL.test(placeholder)) found.add(placeholder);
    }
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
  const read = texts.flatMap((one) => statedNumbers(one));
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
