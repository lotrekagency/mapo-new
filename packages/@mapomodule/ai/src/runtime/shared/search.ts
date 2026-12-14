/**
 * The web search in the browser: the call of `search`, and its answer read
 * as outside data, the gateway's or anything that stands in its place. A
 * page is kept only with an address of the web; its title, date and reason
 * are texts, cut, which a page shows as text, never as HTML. Pure.
 */

import type { AnyFieldDescriptor } from "@mapomodule/form/types";
import type { JSONSchema } from "@mapomodule/utils";
import { mapoAiFieldsSchema } from "./fill";
import type { MapoAiFillEntity } from "./fill";
import {
  MAPO_AI_GATEWAY_PATH,
  MAPO_AI_MAX_SEARCH_PAGES,
  MAPO_AI_MAX_SEARCH_QUERY,
} from "./gateway";
import type {
  MapoAiRunEntity,
  MapoAiSearchPage,
  MapoAiSearchRequest,
  MapoAiSearchResponse,
  MapoAiUsage,
} from "./gateway";
import { isRecord } from "./guards";

/** The answer of `search` could not be read: the server answered something else. */
export class MapoAiSearchAnswerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MapoAiSearchAnswerError";
  }
}

/** How {@link searchMapoAi} posts to the gateway. */
export interface MapoAiSearchDependencies {
  post(
    path: string,
    body: unknown,
    options: { signal?: AbortSignal },
  ): Promise<unknown>;
}

/** Queries of an answer kept at most. */
const MAX_QUERIES = 20;
/** The longest query, title, date and reason kept, in characters. */
const MAX_QUERY = 400;
const MAX_TITLE = 300;
const MAX_DATE = 40;
const MAX_WHY = 300;
/** The longest address of a page kept. */
const MAX_URL = 2048;

/** Characters of a text of the record sent: the gateway tells the AI 300 at most. */
const MAX_RECORD_TEXT = 2000;
/** Levels of nested values of the record sent: `seo.title` is two. */
const MAX_RECORD_DEPTH = 6;
/** Keys of one object of the record sent. */
const MAX_RECORD_KEYS = 500;

/** What a search of a form's record is built from. */
export interface MapoAiSearchInput<T = Record<string, unknown>> {
  /** The form's fields, the sidebar's included. */
  fields: readonly AnyFieldDescriptor<T>[];
  /** The backend's schema of the record, in Mapo's dialect; none when left out. */
  schema?: JSONSchema;
  /** The form's values, as it holds them now. */
  record: unknown;
  /** What the AI should know about the record: its name, model, exclusions. */
  entity?: MapoAiFillEntity;
  /** The record exists: the gateway asks `change_` on its model, not `add_`. */
  existing?: boolean;
  /** The language the record is written in, such as `it`. */
  language?: string;
  /**
   * The words the operator searches for, such as "Piano City Milano": on
   * one line, cut to {@link MAPO_AI_MAX_SEARCH_QUERY} characters.
   */
  query?: string;
  /** The operator's hint. */
  instructions?: string;
  /** Only this site, by its host. */
  site?: string;
  /** The provider and the model, among those `status` lists that search. */
  provider?: { id?: string; model?: string };
}

/**
 * The body of `search` for a form, as `run`'s is built: the entity with
 * the form's fields and the backend's schema, and the form's values, only
 * the plain ones (texts cut to 2000 characters, numbers, booleans, objects
 * of them), since the gateway tells the AI only simple values; a list
 * stays out. The gateway keeps, of these, the fields the AI may see.
 */
export function mapoAiSearchRequest<T>(
  input: MapoAiSearchInput<T>,
): MapoAiSearchRequest {
  const facts = input.entity ?? {};
  const entity: MapoAiRunEntity = {
    ...(facts.label !== undefined ? { label: facts.label } : {}),
    ...(facts.description !== undefined
      ? { description: facts.description }
      : {}),
    ...(facts.model !== undefined ? { model: facts.model } : {}),
    ...(facts.exclude !== undefined ? { exclude: [...facts.exclude] } : {}),
    fields: mapoAiFieldsSchema(input.fields),
  };
  if (input.schema) entity.schema = input.schema;
  const record = plainRecord(input.record, 0);
  const request: MapoAiSearchRequest = {
    entity,
    record: isRecord(record) ? record : {},
    existing: input.existing === true,
  };
  const query = input.query
    ?.replace(/\s+/g, " ")
    .trim()
    .slice(0, MAPO_AI_MAX_SEARCH_QUERY)
    .trim();
  const instructions = input.instructions?.trim();
  const site = input.site?.trim();
  if (query) request.query = query;
  if (instructions) request.instructions = instructions;
  if (site) request.site = site;
  if (input.language) request.language = input.language;
  if (input.provider) request.provider = { ...input.provider };
  return request;
}

/**
 * The plain values of a form's record, as `search` and `write` send them:
 * texts cut, numbers, booleans, objects of them; a list stays out. Not
 * public: `write.ts` sends the record this way too.
 */
export function mapoAiPlainRecord(value: unknown): Record<string, unknown> {
  const plain = plainRecord(value, 0);
  return isRecord(plain) ? plain : {};
}

/** The plain values of a form's record, as {@link mapoAiSearchRequest} sends them. */
function plainRecord(value: unknown, depth: number): unknown {
  if (typeof value === "string") return value.slice(0, MAX_RECORD_TEXT);
  if (typeof value === "number")
    return Number.isFinite(value) ? value : undefined;
  if (typeof value === "boolean" || value === null) return value;
  if (!isRecord(value) || depth >= MAX_RECORD_DEPTH) return undefined;
  const plain: Record<string, unknown> = {};
  for (const key of Object.keys(value).slice(0, MAX_RECORD_KEYS)) {
    const isSafe = key !== "__proto__" && key !== "constructor";
    if (!isSafe) continue;
    const kept = plainRecord(value[key], depth + 1);
    if (kept !== undefined) plain[key] = kept;
  }
  return plain;
}

/**
 * Asks the gateway's `search` for the pages of a record on the web.
 * @throws The error of the call (403 when the search is off or the
 *   provider does not search, 429 past the limit, 422 with nothing to
 *   search for), or {@link MapoAiSearchAnswerError} for an answer that
 *   cannot be read.
 */
export async function searchMapoAi(
  request: MapoAiSearchRequest,
  dependencies: MapoAiSearchDependencies,
  options: { signal?: AbortSignal } = {},
): Promise<MapoAiSearchResponse> {
  const answer = await dependencies.post(
    `${MAPO_AI_GATEWAY_PATH}/search`,
    request,
    { signal: options.signal },
  );
  const response = readMapoAiSearchResponse(answer);
  if (!response) {
    throw new MapoAiSearchAnswerError(
      "The server's answer is not an answer of search",
    );
  }
  return response;
}

/** The answer of `search`, read as outside data; `undefined` when it is none. */
export function readMapoAiSearchResponse(
  value: unknown,
): MapoAiSearchResponse | undefined {
  if (!isRecord(value)) return undefined;
  const provider = providerOf(value.provider);
  const usage = usageOf(value.usage);
  const prompt = value.prompt;
  const isPrompt = Number.isInteger(prompt) && Number(prompt) >= 0;
  if (!provider || !usage || !isPrompt) return undefined;
  const base = {
    provider,
    prompt: Number(prompt),
    usage,
    queries: queriesOf(value.queries),
  };
  if (value.status === "refused" && typeof value.refusal === "string") {
    return {
      status: "refused",
      refusal: value.refusal.slice(0, 1000),
      ...base,
    };
  }
  if (value.status !== "found" || !Array.isArray(value.pages)) return undefined;
  const pages: MapoAiSearchPage[] = [];
  const seen = new Set<string>();
  for (const item of value.pages) {
    if (pages.length >= MAPO_AI_MAX_SEARCH_PAGES) break;
    const page = pageOf(item);
    if (!page || seen.has(page.url)) continue;
    seen.add(page.url);
    pages.push(page);
  }
  return { status: "found", pages, ...base };
}

/**
 * The host and the path of a page's address, without its query, for a
 * list that shows it when the search gave no title: `museo.example/eventi`.
 */
export function mapoAiPageName(url: string): string {
  try {
    const address = new URL(url);
    const path = address.pathname === "/" ? "" : address.pathname;
    return `${address.hostname}${path}`.slice(0, 200);
  } catch {
    return url.slice(0, 200);
  }
}

/**
 * A page a search returned, read as outside data: a web address, its
 * texts cut; `undefined` when it is none. Not public: the answer of
 * `write` lists its pages this way too.
 */
export function readMapoAiSearchPage(
  value: unknown,
): MapoAiSearchPage | undefined {
  return pageOf(value);
}

function pageOf(value: unknown): MapoAiSearchPage | undefined {
  if (!isRecord(value)) return undefined;
  const url = webAddress(value.url);
  if (!url) return undefined;
  const title = textOf(value.title, MAX_TITLE);
  const date = textOf(value.date, MAX_DATE);
  const why = textOf(value.why, MAX_WHY);
  return {
    url,
    ...(title ? { title } : {}),
    ...(date ? { date } : {}),
    ...(why ? { why } : {}),
  };
}

function queriesOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const queries: string[] = [];
  for (const item of value) {
    const query = textOf(item, MAX_QUERY);
    if (query && !queries.includes(query)) queries.push(query);
    if (queries.length >= MAX_QUERIES) break;
  }
  return queries;
}

function providerOf(value: unknown): { id: string; model: string } | undefined {
  if (!isRecord(value)) return undefined;
  const { id, model } = value;
  return typeof id === "string" && typeof model === "string"
    ? { id, model }
    : undefined;
}

function usageOf(value: unknown): MapoAiUsage | undefined {
  if (!isRecord(value)) return undefined;
  const count = (given: unknown): number | undefined =>
    Number.isInteger(given) && Number(given) >= 0 ? Number(given) : undefined;
  const inputTokens = count(value.inputTokens);
  const outputTokens = count(value.outputTokens);
  if (inputTokens === undefined || outputTokens === undefined) return undefined;
  const read = count(value.cacheReadTokens);
  const written = count(value.cacheWriteTokens);
  const searches = count(value.searches);
  return {
    inputTokens,
    outputTokens,
    ...(read !== undefined ? { cacheReadTokens: read } : {}),
    ...(written !== undefined ? { cacheWriteTokens: written } : {}),
    ...(searches !== undefined ? { searches } : {}),
  };
}

/** An `http:` or `https:` address without credentials, as the URL parser writes it. */
function webAddress(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > MAX_URL) return undefined;
  try {
    const url = new URL(value);
    const isWeb = url.protocol === "http:" || url.protocol === "https:";
    const hasCredentials = url.username !== "" || url.password !== "";
    return isWeb && !hasCredentials ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/** A text on one line, cut; `undefined` for none. */
function textOf(value: unknown, most: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim().slice(0, most);
  return text || undefined;
}
