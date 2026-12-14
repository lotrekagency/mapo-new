/**
 * The browser's half of `write` (Write): the request built from a form,
 * and the answer read as outside data. A text written becomes a value the
 * fill's session already knows how to keep, apply and undo: a value to
 * confirm, never verified, with its facts and the code's checks beside it
 * (`MapoAiFillEntry.written`). Pure: no Nuxt, no Vue.
 */

import type { AnyFieldDescriptor } from "@mapomodule/form/types";
import type { JSONSchema } from "@mapomodule/utils";
import { AI_FACT_SOURCES, isWritableField } from "./contract";
import type { AiFactSource } from "./contract";
import { buildAiEntity } from "./entity";
import type { AiField } from "./entity";
import {
  MapoAiFillAnswerError,
  isSafePath,
  mapoAiFieldsSchema,
  mapoAiFillRequest,
  planMapoAiFill,
  readMapoAiFieldOutcome,
  readMapoAiQuoteAt,
  readMapoAiRunBase,
  readMapoAiWarnings,
  readModelValue,
} from "./fill";
import type {
  MapoAiFillAnswer,
  MapoAiFillDependencies,
  MapoAiFillForm,
  MapoAiFillInput,
  MapoAiFillResponse,
  MapoAiWrittenMeta,
} from "./fill";
import { MAPO_AI_GATEWAY_PATH } from "./gateway";
import type {
  MapoAiRunPreviewResponse,
  MapoAiSearchPage,
  MapoAiWriteRequest,
} from "./gateway";
import { isRecord } from "./guards";
import { readMapoAiRunPreview } from "./magicFill";
import { mapoAiMediaKindsOf } from "./media";
import { mapoAiMediaFields } from "./mediaFill";
import type {
  AiFieldOutcome,
  AiFieldOutcomes,
  AiWriteChecks,
  AiWrittenFact,
} from "./sanitize";
import { readMapoAiSearchPage } from "./search";

/**
 * The reference a media field's value names when `write` gave words for
 * the app's library instead of a medium of the source: the medium the
 * operator picks in the library takes its place. No medium Magic Fill
 * sends has it, since it numbers the media of a call from `M1`, 100 at
 * most; and only a value with `written.library` is a pick, so a medium of
 * another client's source under this reference stays the source's.
 */
export const MAPO_AI_LIBRARY_REF = "M9999";

/** What a request of `write` asks besides a fill's. */
export interface MapoAiWriteCall {
  /** The fields to write, by key: texts, and media fields to find a medium for. */
  fields: readonly string[];
  /** Send the record's values as material ("Record"). */
  record?: boolean;
  /** Let the model search the web in the call, where the search is on. */
  search?: boolean;
}

/** What a request of `write` is built from: a fill's input, what to write, and the record. */
export interface MapoAiWriteInput<
  T = Record<string, unknown>,
> extends MapoAiFillInput<T> {
  write: MapoAiWriteCall;
  /** The form's values, sent when `write.record` asks for them. */
  record?: unknown;
}

/** Facts of a text a reader keeps, as the gateway does. */
const MAX_FACTS = 20;
/** Numbers, links and placeholders of a check a reader keeps. */
const MAX_FLAGS = 20;
/** Passages copied a reader keeps. */
const MAX_COPIED = 20;
/** Pages of a search a reader keeps. */
const MAX_SOURCES = 20;
/** Characters of one text of the record `write` sends: the gateway keeps fewer. */
const MAX_RECORD_TEXT = 20_000;
/** Values of a list the record keeps, such as a relation's ids. */
const MAX_RECORD_ITEMS = 100;
/** Levels of an object the record keeps, such as an `seo` object's parts. */
const MAX_RECORD_DEPTH = 4;
/** Keys of one object the record keeps. */
const MAX_RECORD_KEYS = 500;

/**
 * The body of `run` that writes the texts of the record the input
 * describes: as a fill's ({@link mapoAiFillRequest}), with `task: "write"`,
 * the fields to write, the record's plain values when asked, and whether
 * the model may search. The operator's request goes as `instructions`.
 */
export function mapoAiWriteRequest<T>(
  input: MapoAiWriteInput<T>,
): MapoAiWriteRequest {
  const fill = mapoAiFillRequest(input);
  // A text may be written from the request and the record alone.
  const parts = fill.parts.filter((part) => part.text.trim() !== "");
  const request: MapoAiWriteRequest = {
    task: "write",
    entity: fill.entity,
    existing: fill.existing === true,
    parts,
    write: {
      fields: [...new Set(input.write.fields)],
      ...(input.write.record
        ? {
            record: mapoAiWriteRecord(
              input.fields,
              input.record,
              input.language,
            ),
          }
        : {}),
      ...(input.write.search ? { search: true } : {}),
    },
  };
  if (fill.language) request.language = fill.language;
  if (fill.instructions) request.instructions = fill.instructions;
  if (fill.provider) request.provider = { ...fill.provider };
  if (fill.media?.length) request.media = fill.media.map((one) => ({ ...one }));
  return request;
}

/**
 * The record's values as `write` sends them, for the model to read whole:
 * every key of the form's model, and a translatable or `synci18n` field in
 * the language the form shows (`translations.<language>.<key>`, where the
 * form keeps it), in place of the others. Texts up to 20,000 characters,
 * numbers, booleans, objects of them and lists of single values (a
 * relation's ids); a list of objects stays out. The gateway keeps only the
 * fields the AI may see, and cuts what the model reads.
 *
 * @param fields The form's descriptors: which are translatable.
 * @param record The form's model, as outside data.
 * @param language The language the form shows; none for a form of one.
 */
export function mapoAiWriteRecord<T>(
  fields: readonly AnyFieldDescriptor<T>[],
  record: unknown,
  language: string | undefined,
): Record<string, unknown> {
  const model = isRecord(record) ? record : {};
  const values: Record<string, unknown> = {};
  for (const key of Object.keys(model).slice(0, MAX_RECORD_KEYS)) {
    // Every language of every field: the one the form shows comes below.
    const isTranslations = key === "translations";
    if (isTranslations || !isSafePath(key)) continue;
    const value = plainValue(model[key], 1);
    if (value !== undefined) values[key] = value;
  }
  if (!language) return values;
  for (const field of fields) {
    const isLocalized = Boolean(field.translatable) || Boolean(field.synci18n);
    const key = String(field.key ?? "");
    const isUsable = isLocalized && key !== "" && isSafePath(key);
    if (!isUsable) continue;
    const path = `translations.${language}.${key}`;
    const value = plainValue(readModelValue(model, path), 1);
    if (value !== undefined) writeOwn(values, key, value);
  }
  return values;
}

/** A value of the record as plain data, within the bounds; `undefined` for none. */
function plainValue(value: unknown, depth: number): unknown {
  if (typeof value === "string") return value.slice(0, MAX_RECORD_TEXT);
  if (typeof value === "number")
    return Number.isFinite(value) ? value : undefined;
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    const single = value.filter(
      (one) => typeof one === "string" || typeof one === "number",
    );
    return single.length ? single.slice(0, MAX_RECORD_ITEMS) : undefined;
  }
  if (!isRecord(value) || depth >= MAX_RECORD_DEPTH) return undefined;
  const plain: Record<string, unknown> = {};
  for (const key of Object.keys(value).slice(0, MAX_RECORD_KEYS)) {
    if (!isSafePath(key)) continue;
    const kept = plainValue(value[key], depth + 1);
    if (kept !== undefined) plain[key] = kept;
  }
  return Object.keys(plain).length ? plain : undefined;
}

/** Sets a value at a dotted key through own properties, making the objects on the way. */
function writeOwn(
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  const segments = key.split(".");
  const last = segments.pop() ?? key;
  let at = target;
  for (const segment of segments) {
    const next = Object.hasOwn(at, segment) ? at[segment] : undefined;
    const object: Record<string, unknown> = isRecord(next) ? next : {};
    at[segment] = object;
    at = object;
  }
  at[last] = value;
}

/**
 * The fields of a form that `write` may write, in the form's order, as the
 * gateway reads them: texts of one value (`string`, `text`, `html`) and
 * media fields, never one with `ai: { write: false }` on either side. A
 * media field is listed whatever the source gives: without a medium of
 * the source, the AI gives words to look for in the library.
 */
export function mapoAiWritableFields<T>(input: {
  fields: readonly AnyFieldDescriptor<T>[];
  schema?: JSONSchema;
  exclude?: readonly string[];
}): AiField[] {
  // Every kind, as the gateway asks: a field's own `mime` narrows it.
  const kinds = mapoAiMediaKindsOf(undefined);
  const entity = buildAiEntity(
    {
      fields: mapoAiFieldsSchema(input.fields),
      ...(input.schema ? { schema: input.schema } : {}),
    },
    {
      mediaKinds: kinds,
      ...(input.exclude ? { exclude: input.exclude } : {}),
    },
  );
  return entity.fields.filter(isWritableField);
}

/**
 * What a call of `write` would send, without calling a provider: `POST
 * /_mapo/ai/run/preview` with the body of {@link mapoAiWriteRequest}, the
 * answer read as outside data.
 *
 * @throws The rejection of `post`, or `MapoAiFillAnswerError` when the
 *   answer is no preview.
 */
export async function previewMapoAiWrite<T>(
  input: MapoAiWriteInput<T> & { signal?: AbortSignal },
  dependencies: Pick<MapoAiFillDependencies, "post">,
): Promise<MapoAiRunPreviewResponse> {
  const answer = await dependencies.post(
    `${MAPO_AI_GATEWAY_PATH}/run/preview`,
    mapoAiWriteRequest(input),
    { signal: input.signal },
  );
  const preview = readMapoAiRunPreview(answer);
  if (!preview) {
    throw new MapoAiFillAnswerError(
      "The server's answer is not a preview of a call",
    );
  }
  return preview;
}

/**
 * The answer of `run` to a request of `write`, read as outside data, as a
 * fill reads it: each text written is a value that waits (`filled`, never
 * verified, no quote), with its facts and checks in `written`; a media
 * field's words for the library in `library`. An outcome that cannot be
 * read is left out; `undefined` when the answer is no answer of `write`.
 */
export function readMapoAiWriteResponse(
  value: unknown,
): MapoAiFillResponse | undefined {
  if (!isRecord(value) || value.task !== "write") return undefined;
  const base = readMapoAiRunBase(value);
  if (!base) return undefined;
  if (value.status === "refused") {
    const refusal = value.refusal;
    if (typeof refusal !== "string") return undefined;
    return { task: "write", status: "refused", refusal, ...base };
  }
  if (value.status !== "answered" || !isRecord(value.result)) return undefined;
  const { readable, fields: raw, warnings } = value.result;
  if (typeof readable !== "boolean" || !isRecord(raw)) return undefined;
  const fields = new Map<string, AiFieldOutcome>();
  const written: Record<string, MapoAiWrittenMeta> = {};
  const library: Record<string, string> = {};
  for (const [key, outcome] of Object.entries(raw)) {
    if (!isRecord(outcome)) continue;
    if (outcome.status === "written") {
      const text = outcome.value;
      if (typeof text !== "string") continue;
      fields.set(key, {
        status: "filled",
        value: text,
        verified: false,
        quotes: [],
        ...(outcome.media === true ? { media: true as const } : {}),
      });
      defineOwn(written, key, {
        facts: factsOf(outcome.facts),
        checks: checksOf(outcome.checks),
      });
      continue;
    }
    if (outcome.status === "library") {
      const words = textOf(outcome.words, 100);
      if (words) defineOwn(library, key, words);
      continue;
    }
    const read = readMapoAiFieldOutcome(outcome);
    if (read) fields.set(key, read);
  }
  const sources = Array.isArray(value.sources)
    ? value.sources
        .map(readMapoAiSearchPage)
        .filter((page): page is MapoAiSearchPage => !!page)
        .slice(0, MAX_SOURCES)
    : [];
  return {
    task: "write",
    status: "answered",
    ...base,
    result: {
      readable,
      fields: Object.fromEntries(fields) as AiFieldOutcomes,
      warnings: readMapoAiWarnings(warnings),
    },
    written,
    library,
    ...(sources.length ? { sources } : {}),
  };
}

/** The server answered something that is no answer of `run` to a request of `write`. */
export class MapoAiWriteAnswerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MapoAiWriteAnswerError";
  }
}

/**
 * Asks the gateway to write the texts of a record, and decides what
 * becomes of each field of its answer, as {@link runMapoAiFill} does: every
 * text written waits for the operator, with its facts and checks in the
 * entry's `written`. A media field the AI gave words for the library waits
 * too, its value {@link MAPO_AI_LIBRARY_REF} and its words in
 * `written.library`, for the operator to pick a medium of the library.
 * Writes nothing. The form is read when the answer arrives.
 *
 * @throws The rejection of `post`, or {@link MapoAiWriteAnswerError} when
 *   the answer cannot be read.
 */
export async function runMapoAiWrite<T>(
  input: MapoAiWriteInput<T> & { form: MapoAiFillForm; signal?: AbortSignal },
  dependencies: Pick<MapoAiFillDependencies, "post">,
): Promise<MapoAiFillAnswer> {
  const body = mapoAiWriteRequest(input);
  const answer = await dependencies.post(`${MAPO_AI_GATEWAY_PATH}/run`, body, {
    signal: input.signal,
  });
  const response = readMapoAiWriteResponse(answer);
  if (!response) {
    throw new MapoAiWriteAnswerError(
      "The server's answer is not an answer of run to a request of write",
    );
  }
  const lists = { choices: {}, records: {} };
  if (response.status !== "answered") return { response, entries: [], lists };
  const isWrite = response.task === "write";
  const written: Record<string, MapoAiWrittenMeta> = isWrite
    ? { ...response.written }
    : {};
  const fields: Record<string, AiFieldOutcome> = { ...response.result.fields };
  const library = isWrite ? response.library : {};
  for (const place of mapoAiMediaFields(input.fields)) {
    const words = Object.hasOwn(library, place.path)
      ? library[place.path]
      : undefined;
    const isFree = !!words && !Object.hasOwn(fields, place.path);
    if (!isFree) continue;
    defineOwn(fields, place.path, {
      status: "filled",
      value:
        place.shape === "many" ? [MAPO_AI_LIBRARY_REF] : MAPO_AI_LIBRARY_REF,
      verified: false,
      quotes: [],
      media: true,
    });
    defineOwn(written, place.path, { facts: [], checks: {}, library: words });
  }
  const entries = planMapoAiFill(fields, input.form).map((entry) =>
    Object.hasOwn(written, entry.key)
      ? { ...entry, written: written[entry.key] as MapoAiWrittenMeta }
      : entry,
  );
  return { response, entries, lists };
}

/** The app's translation, as the helpers that write for the operator take it. */
type Translate = (key: string, params?: Record<string, unknown>) => string;

/** How many numbers, links or placeholders a line of a check names. */
const NAMED = 5;

/**
 * What the code's checks found in a text written, one line each, for the
 * operator: the numbers and links no source gives, a text longer than its
 * field takes, placeholders, passages copied from a part of the material.
 * Empty when they found nothing.
 *
 * @param t The app's translation (`mapo.ai.fill.written.*`).
 */
export function mapoAiWriteCheckLines(
  checks: AiWriteChecks,
  t: Translate,
): string[] {
  const named = (items: readonly string[]) => items.slice(0, NAMED).join(", ");
  return [
    ...(checks.unsourced?.length
      ? [
          t("mapo.ai.fill.written.unsourced", {
            items: named(checks.unsourced),
          }),
        ]
      : []),
    ...(checks.tooLong
      ? [t("mapo.ai.fill.written.tooLong", { ...checks.tooLong })]
      : []),
    ...(checks.tooShort
      ? [t("mapo.ai.fill.written.tooShort", { ...checks.tooShort })]
      : []),
    ...(checks.placeholders?.length
      ? [
          t("mapo.ai.fill.written.placeholders", {
            items: named(checks.placeholders),
          }),
        ]
      : []),
    // A passage of a part without a name, as a pasted text: the material.
    ...(checks.copied ?? []).map((one) =>
      one.part
        ? t("mapo.ai.fill.written.copied", { words: one.words, part: one.part })
        : t("mapo.ai.fill.written.copiedMaterial", { words: one.words }),
    ),
  ];
}

/**
 * What `write` says of a text, read as outside data, as an answer gives it
 * and as a draft keeps it; `undefined` when it is none. Not public: the
 * session's reader uses it.
 */
export function readMapoAiWrittenMeta(
  value: unknown,
): MapoAiWrittenMeta | undefined {
  if (!isRecord(value)) return undefined;
  const library = textOf(value.library, 100);
  return {
    facts: factsOf(value.facts),
    checks: checksOf(value.checks),
    ...(library ? { library } : {}),
  };
}

function isFactSource(value: unknown): value is AiFactSource {
  return AI_FACT_SOURCES.some((source) => source === value);
}

function factsOf(value: unknown): AiWrittenFact[] {
  if (!Array.isArray(value)) return [];
  const facts: AiWrittenFact[] = [];
  for (const item of value) {
    if (facts.length >= MAX_FACTS) break;
    if (!isRecord(item) || !isFactSource(item.source)) continue;
    const fact = textOf(item.fact, 300);
    if (!fact) continue;
    const quote = textOf(item.quote, 1000);
    const url = webAddressOf(item.url);
    const at = readMapoAiQuoteAt(item.at);
    facts.push({
      fact,
      source: item.source,
      ...(quote ? { quote } : {}),
      ...(url ? { url } : {}),
      verified: item.verified === true,
      ...(at ? { at } : {}),
    });
  }
  return facts;
}

function checksOf(value: unknown): AiWriteChecks {
  if (!isRecord(value)) return {};
  const unsourced = textsOf(value.unsourced, 500);
  const placeholders = textsOf(value.placeholders, 100);
  const tooLong = isRecord(value.tooLong) ? value.tooLong : undefined;
  const isTooLong = !!tooLong && isCount(tooLong.chars) && isCount(tooLong.max);
  const tooShort = isRecord(value.tooShort) ? value.tooShort : undefined;
  const isTooShort =
    !!tooShort && isCount(tooShort.chars) && isCount(tooShort.min);
  const copied = Array.isArray(value.copied)
    ? value.copied
        .filter(isRecord)
        .filter((one) => isCount(one.words))
        .slice(0, MAX_COPIED)
        .map((one) => {
          const part = textOf(one.part, 200);
          return { words: Number(one.words), ...(part ? { part } : {}) };
        })
    : [];
  return {
    ...(unsourced.length ? { unsourced } : {}),
    ...(isTooLong
      ? { tooLong: { chars: Number(tooLong.chars), max: Number(tooLong.max) } }
      : {}),
    ...(isTooShort
      ? {
          tooShort: {
            chars: Number(tooShort.chars),
            min: Number(tooShort.min),
          },
        }
      : {}),
    ...(placeholders.length ? { placeholders } : {}),
    ...(copied.length ? { copied } : {}),
  };
}

function textsOf(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((one) => textOf(one, max))
    .filter((one): one is string => !!one)
    .slice(0, MAX_FLAGS);
}

function textOf(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim().slice(0, max);
  return text || undefined;
}

function isCount(value: unknown): boolean {
  return Number.isInteger(value) && Number(value) >= 0;
}

/** A web address, `http` or `https`, without credentials; `undefined` otherwise. */
function webAddressOf(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2000) return undefined;
  try {
    const url = new URL(value.trim());
    const isWeb = url.protocol === "http:" || url.protocol === "https:";
    return isWeb && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** A property of a map of keys from outside, as data: never through `__proto__`. */
function defineOwn(target: object, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}
