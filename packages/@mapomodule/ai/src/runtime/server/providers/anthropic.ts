/**
 * The `anthropic` provider: Claude through Anthropic's Messages API, at
 * Anthropic's address or another the app sets (`baseURL`), such as a
 * proxy. It speaks the API's version 2026-10-21, which takes no sampling
 * parameter. Each call:
 * - holds the answer to its schema (`output_config.format`). Claude reads
 *   the schema, so the prompt does not repeat it. A schema Anthropic cannot
 *   compile, as a large form's ("Schema is too complex for compilation"),
 *   is asked again without it: the schema goes in the prompt, as for a
 *   local model, the model writes the JSON, and the gateway's sanitizer
 *   checks it as it checks every answer. The refusal costs no tokens, and
 *   the calls with that schema skip it for a day;
 * - asks the reasoning of the provider's `effort`, `low` unless set: the
 *   current models think before they answer, and Opus 5.5 always does. The
 *   answer's cap counts the thinking too, and grows with the schema and
 *   the effort;
 * - marks the stable part of the prompt (Mapo's rules, the app's, the
 *   entity's) for Anthropic's prompt cache only with `promptCache`, for
 *   five minutes; never the source;
 * - asks Anthropic to retry a request its safety filters decline on the
 *   model it picks for that kind of request (`fallbacks: "default"`, a
 *   beta): a model the app does not list, at that model's prices. The
 *   answer names it, and the gateway's answer, its audit and the log say
 *   it;
 * - streams the answer, and reads why it stopped: an answer cut at its cap
 *   is `truncated`, a refusal of the model or of its filters a refusal;
 * - writes each listed value of the answer as its schema does, since
 *   Anthropic does not guarantee the case of an `enum`'s values;
 * - with `search`, gives the model Anthropic's web search
 *   (`web_search_20250305`, which every model and platform has), capped
 *   and limited to the sites the gateway says, and asks the answer in the
 *   prompt rather than with `output_config.format`. It reads the queries
 *   and the pages from the search's own blocks, and the searches from the
 *   usage. A turn Anthropic pauses (`pause_turn`) ends there: the pages
 *   found so far stay.
 * A model that does not take an optional parameter, as an older one and an
 * effort, is asked again without it once the server says so, and its calls
 * leave it out for ten minutes.
 */

import { isRecord } from "../../shared/guards";
import {
  DEFAULT_EFFORT,
  DEFAULT_WRITE_EFFORT,
  callCloud,
  callEffort,
  cloudAnswerTokens,
  cloudUsage,
  createDroppedParameters,
  missingKey,
  needsKey,
  serverName,
  streamFailure,
  withEnumCase,
  withUsage,
} from "./cloud";
import type { MapoAiEffort, OptionalParameter } from "./cloud";
import { providerServer, readEvents, serverJson } from "./http";
import type { ProviderServer, ServerFetch } from "./http";
import {
  answerOutput,
  instructionsWithSchema,
  jsonInText,
  tokenCount,
} from "./local";
import { searchDomainsOf, searchFoundOf, searchResultOf } from "./search";
import { MapoAiProviderError } from "./types";
import type {
  MapoAiModelInfo,
  MapoAiProvider,
  MapoAiProviderAnswer,
  MapoAiProviderRequest,
  MapoAiProviderSearch,
  MapoAiProviderSearchFound,
  MapoAiSearchResult,
} from "./types";

/** What the `anthropic` provider is built from. */
export interface AnthropicSettings {
  /** The API's address, up to `/v1`, without the final `/`. */
  baseURL: string;
  /** The project's key, from the environment: sent as `x-api-key`. */
  apiKey?: string;
  /** How much the model reasons: `low` unless set. */
  effort?: MapoAiEffort;
  /** How much the model reasons when it writes a record's texts: `medium` unless set. */
  writeEffort?: MapoAiEffort;
  /** Marks the stable part of the prompt for Anthropic's cache. */
  promptCache?: boolean;
  /**
   * Asks for Anthropic's fallbacks: a request the model declines for its
   * safety filters goes to the model Anthropic picks. On unless `false`.
   */
  fallbacks?: boolean;
  /** How it calls the API: the global `fetch`, or a test's. */
  fetch?: ServerFetch;
}

/**
 * The models `anthropic` offers when `mapo.ai.providers.anthropic.models`
 * lists none, its default first: Claude Opus 5.5, Sonnet 5.5 and Haiku 5.5.
 */
export const ANTHROPIC_MODELS: readonly string[] = [
  "claude-opus-5-5",
  "claude-sonnet-5-5",
  "claude-haiku-5-5",
];

/** The version of the API the provider speaks. */
const API_VERSION = "2026-10-21";
/** Anthropic's web search without its dynamic filtering, which every model and platform has. */
const WEB_SEARCH_TOOL = "web_search_20250305";
/** The beta of the fallbacks Anthropic picks by the kind of request declined. */
const FALLBACK_BETA = "server-side-fallback-2026-07-01";
/** The environment's variable that holds the key. */
const KEY_VARIABLE = "NUXT_MAPO_AI_PROVIDERS_ANTHROPIC_API_KEY";
/**
 * The parameters a model may not take, and how Anthropic says a model does
 * not take one: "output_config.effort: Extra inputs are not permitted",
 * "This model does not support the effort parameter", or a beta it does
 * not know.
 */
const OPTIONAL: readonly OptionalParameter[] = [
  {
    name: "effort",
    refused:
      /output_config\.effort: Extra inputs are not permitted|does not support (?:the )?effort|\beffort\b[^.]* not supported/i,
    without: "the model reasons as much as it does by default",
  },
  {
    name: "fallbacks",
    refused:
      /(?:^|[\s,;])fallbacks: Extra inputs are not permitted|does not support (?:server-side )?fallbacks|\bfallbacks?\b[^.]* not supported|server-side-fallback-[\d-]+[^.]*anthropic-beta|anthropic-beta[^.]*server-side-fallback/i,
    without:
      "a request Anthropic's safety filters decline comes back as a refusal",
  },
];
/**
 * Anthropic's refusal of a schema its structured outputs cannot compile:
 * "Schema is too complex for compilation" today, and any wording that
 * names the schema or its grammar with its size or its compilation.
 */
const TOO_COMPLEX =
  /\b(?:schema|grammar)\b[^.]*\b(?:too (?:complex|large|big)|too many|compil)|\b(?:too (?:complex|large|big)|compil\w*)\b[^.]*\b(?:schema|grammar)\b/i;
/**
 * How long a schema Anthropic could not compile is asked without its
 * grammar: a day, as Anthropic keeps a grammar it compiled.
 */
const UNCOMPILED_MS = 24 * 60 * 60 * 1000;
/** The schemas remembered as not compiling, at most. */
const MAX_UNCOMPILED = 500;

/** The counts of a message's usage, each read on its own. */
const COUNTS = [
  "input_tokens",
  "cache_read_input_tokens",
  "cache_creation_input_tokens",
  "output_tokens",
] as const;

/** The parameters Anthropic's models refused, in this process. */
const dropped = createDroppedParameters();

/**
 * The schemas Anthropic could not compile, in this process, by server,
 * model and schema, with when to try their grammar again.
 */
const uncompiled = new Map<string, number>();

/** Anthropic's refusal of the answer's schema, which a call without it can avoid. */
class SchemaTooComplex extends MapoAiProviderError {
  constructor(message: string) {
    super("refused-request", message);
  }
}

/** How a call holds the answer to its schema: the grammar, or the prompt alone. */
type AnswerMode = "grammar" | "prompt";

/** What a call needs besides the request. */
interface CallSettings {
  effort: MapoAiEffort;
  /** The effort of a call of `write`. */
  writeEffort: MapoAiEffort;
  promptCache: boolean;
  hasKey: boolean;
  /** Whether the call asks for Anthropic's fallbacks. */
  fallbacks: boolean;
}

/** What the stream of an answer brought. */
interface Streamed {
  text: string;
  /** Why the model stopped: `end_turn`, `max_tokens`, `refusal`… */
  stop: string;
  /** The kind of request the safety filters declined, when they did. */
  category?: string;
  /** The model that answered, when the request fell back on another. */
  fellBackOn?: string;
  usage: ReturnType<typeof cloudUsage>;
  /** What the web search did, for a call that had one. */
  search?: MapoAiProviderSearchFound;
}

/** The `anthropic` provider, calling the API of `settings`. */
export function createAnthropicProvider(
  settings: AnthropicSettings,
): MapoAiProvider {
  const server = providerServer("Anthropic", settings, {
    ...(settings.apiKey ? { "x-api-key": settings.apiKey } : {}),
    "anthropic-version": API_VERSION,
  });
  const call: CallSettings = {
    effort: settings.effort ?? DEFAULT_EFFORT,
    writeEffort: settings.writeEffort ?? DEFAULT_WRITE_EFFORT,
    promptCache: settings.promptCache === true,
    hasKey: Boolean(settings.apiKey),
    fallbacks: settings.fallbacks !== false,
  };
  return {
    id: "anthropic",
    label: "Anthropic",
    // Anthropic's own API needs one; a proxy at another address may not.
    key: needsKey(server.url, "anthropic.com") ? "required" : "optional",
    capabilities: {
      structuredOutput: "strict",
      pdf: false,
      images: false,
      streaming: true,
      tools: false,
      search: true,
    },
    models: ANTHROPIC_MODELS,
    listModels: (signal) => listModels(server, call, signal),
    run: (request) => runAnthropic(server, request, call),
  };
}

/** The models the key may use (`/models`), with the context each reads. */
async function listModels(
  server: ProviderServer,
  call: CallSettings,
  signal: AbortSignal,
): Promise<MapoAiModelInfo[]> {
  requireKey(server, call);
  const answer = await serverJson(server, "/models?limit=1000", { signal });
  const list =
    isRecord(answer) && Array.isArray(answer.data) ? answer.data : [];
  const infos: MapoAiModelInfo[] = [];
  for (const entry of list) {
    const model = isRecord(entry) ? entry : {};
    if (typeof model.id !== "string" || model.id === "") continue;
    const contextTokens = tokenCount(model.max_input_tokens);
    const capabilities = isRecord(model.capabilities) ? model.capabilities : {};
    const images = isRecord(capabilities.image_input)
      ? capabilities.image_input.supported
      : undefined;
    infos.push({
      id: model.id,
      ...(contextTokens !== undefined ? { contextTokens } : {}),
      ...(typeof images === "boolean" ? { images } : {}),
    });
  }
  return infos;
}

async function runAnthropic(
  server: ProviderServer,
  request: MapoAiProviderRequest,
  call: CallSettings,
): Promise<MapoAiProviderAnswer> {
  requireKey(server, call);
  const schema = JSON.stringify(request.schema);
  const cap = cloudAnswerTokens(
    request.task,
    schema.length,
    callEffort(call, request.task),
  );
  // With the web search, the answer is asked in the prompt: Anthropic does
  // not say its structured outputs and its server tools go together.
  if (request.search) {
    return callAnthropic(server, request, call, cap, "prompt");
  }
  const known = await uncompiledKey(server, request.model, schema);
  if (!isUncompiled(known)) {
    try {
      return await callAnthropic(server, request, call, cap, "grammar");
    } catch (error) {
      if (!(error instanceof SchemaTooComplex)) throw error;
      // Two calls with a new schema at once both meet the refusal: the
      // log says it once.
      const isNew = !isUncompiled(known);
      rememberUncompiled(known);
      if (isNew)
        console.warn(
          `[mapo-ai] ${error.message.replace(/\.+$/, "")}. The call is made again without structured outputs, with the schema in the prompt, and so are the calls with this schema for a day; the gateway's sanitizer checks the answer.`,
        );
    }
  }
  return callAnthropic(server, request, call, cap, "prompt");
}

/**
 * Whether a call asks for Anthropic's fallbacks: when the app and the
 * admins leave them on, and the model has not refused the parameter.
 */
function asksFallbacks(call: CallSettings, left: ReadonlySet<string>): boolean {
  return call.fallbacks && !left.has("fallbacks");
}

/** One call to `/messages`, holding the answer to its schema as `mode` says. */
async function callAnthropic(
  server: ProviderServer,
  request: MapoAiProviderRequest,
  call: CallSettings,
  cap: number,
  mode: AnswerMode,
): Promise<MapoAiProviderAnswer> {
  const response = await callCloud({
    server,
    request,
    path: "/messages",
    optional: OPTIONAL,
    dropped,
    build: (left) => ({
      body: requestBody(request, call, cap, left, mode),
      // The beta goes with the parameter: a server that refuses one may
      // not know the other.
      ...(asksFallbacks(call, left)
        ? { headers: { "anthropic-beta": FALLBACK_BETA } }
        : {}),
    }),
    ownRefusal: ({ message }) =>
      mode === "grammar" && TOO_COMPLEX.test(message)
        ? new SchemaTooComplex(
            `${server.name} could not compile the answer's schema for ${request.model}, too large or too nested for its structured outputs: ${message}`,
          )
        : undefined,
  });
  const streamed = await readAnswer(server, response, request);
  return answerOf(server, request, streamed, mode);
}

/**
 * The name a schema Anthropic could not compile is remembered by: the
 * server, the model and a hash of the schema, which a request may make
 * as large as its limits allow.
 */
async function uncompiledKey(
  server: ProviderServer,
  model: string,
  schema: string,
): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(schema),
  );
  const hash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${server.url} ${model} ${hash}`;
}

/** Whether a schema could not be compiled within the last day. */
function isUncompiled(key: string): boolean {
  const until = uncompiled.get(key);
  if (until === undefined) return false;
  if (until > Date.now()) return true;
  uncompiled.delete(key);
  return false;
}

/** Remembers a schema that could not be compiled, the oldest going first past the bound. */
function rememberUncompiled(key: string): void {
  uncompiled.delete(key);
  if (uncompiled.size >= MAX_UNCOMPILED) {
    const [oldest] = uncompiled.keys();
    if (oldest !== undefined) uncompiled.delete(oldest);
  }
  uncompiled.set(key, Date.now() + UNCOMPILED_MS);
}

/** A call without the key its server needs fails before it is made. */
function requireKey(server: ProviderServer, call: CallSettings): void {
  if (!call.hasKey && needsKey(server.url, "anthropic.com")) {
    throw missingKey("anthropic", KEY_VARIABLE);
  }
}

/**
 * The body of a call to `/messages`, without the parameters the model
 * refused. With `mode` `prompt`, the schema goes at the end of the stable
 * part of the prompt instead of in `output_config`.
 */
function requestBody(
  request: MapoAiProviderRequest,
  call: CallSettings,
  cap: number,
  left: ReadonlySet<string>,
  mode: AnswerMode,
): Record<string, unknown> {
  // The mark ends the stable part: Anthropic caches what comes before it.
  const mark = call.promptCache ? { cache_control: { type: "ephemeral" } } : {};
  const isGrammar = mode === "grammar";
  const instructions = isGrammar
    ? request.prompt.instructions
    : instructionsWithSchema(request.prompt, request.schema);
  const outputConfig = {
    ...(isGrammar
      ? { format: { type: "json_schema", schema: request.schema } }
      : {}),
    ...(left.has("effort") ? {} : { effort: callEffort(call, request.task) }),
  };
  return {
    model: request.model,
    max_tokens: cap,
    stream: true,
    system: [{ type: "text", text: instructions, ...mark }],
    messages: [{ role: "user", content: request.prompt.input }],
    ...(Object.keys(outputConfig).length
      ? { output_config: outputConfig }
      : {}),
    ...(asksFallbacks(call, left) ? { fallbacks: "default" } : {}),
    ...(request.search ? { tools: [webSearchTool(request.search)] } : {}),
  };
}

/** Anthropic's web search, as a call's `search` asks it. */
function webSearchTool(search: MapoAiProviderSearch): Record<string, unknown> {
  const { allowed, blocked } = searchDomainsOf(search);
  return {
    type: WEB_SEARCH_TOOL,
    name: "web_search",
    max_uses: search.maxSearches,
    ...(allowed ? { allowed_domains: allowed } : {}),
    ...(blocked ? { blocked_domains: blocked } : {}),
  };
}

/**
 * The streamed answer: server-sent events, the message's start with the
 * model and the counts of the prompt, the text in pieces of its text
 * blocks (the thinking is not the answer), and the message's end with why
 * the model stopped and the counts of the answer. A request that fell back
 * on another model has a `fallback` block, or, served by that model again,
 * an attempt of type `fallback_message` among its counts.
 * @throws MapoAiProviderError `invalid-response` for no event;
 *   `unavailable` or `rate-limit` for an error in the stream; `unavailable`
 *   for a stream that ends before the model said why it stopped
 */
async function readAnswer(
  server: ProviderServer,
  response: Response,
  request: MapoAiProviderRequest,
): Promise<Streamed> {
  let text = "";
  let stop: unknown;
  let category: unknown;
  let started: unknown;
  let blockModel: unknown;
  let attemptModel: unknown;
  let fellBack = false;
  let events = 0;
  // The web search: each query as its block streams it, by the block's
  // index; the pages of each result block; the searches the usage counts.
  const queryBlocks = new Map<number, string>();
  const queries: unknown[] = [];
  const results: (MapoAiSearchResult | undefined)[] = [];
  let searches: number | undefined;
  // Each count as the stream last said it: the counts grow along the
  // stream, and an event may say some of them only.
  const latest: Partial<Record<(typeof COUNTS)[number], number>> = {};
  const readCounts = (value: unknown) => {
    const usage = isRecord(value) ? value : {};
    const attempts = Array.isArray(usage.iterations)
      ? usage.iterations.filter(isRecord)
      : [];
    const served = attempts.filter((one) => one.type === "fallback_message");
    if (served.length) {
      fellBack = true;
      attemptModel = served[served.length - 1]?.model ?? attemptModel;
    }
    // Every attempt counts: the declined one too, at its model's prices.
    const parts = attempts.length ? attempts : [usage];
    for (const name of COUNTS) {
      const given = parts
        .map((one) => countOf(one[name]))
        .filter((count): count is number => count !== undefined);
      if (given.length) latest[name] = given.reduce((all, one) => all + one);
    }
    const made = parts
      .map((one) =>
        isRecord(one.server_tool_use)
          ? countOf(one.server_tool_use.web_search_requests)
          : undefined,
      )
      .filter((count): count is number => count !== undefined);
    if (made.length) searches = made.reduce((all, one) => all + one);
  };
  const usage = () => {
    const read = latest.cache_read_input_tokens ?? 0;
    const written = latest.cache_creation_input_tokens ?? 0;
    return cloudUsage({
      input: (latest.input_tokens ?? 0) + read + written,
      output: latest.output_tokens ?? 0,
      cacheRead: read,
      cacheWrite: written,
      ...(searches !== undefined ? { searches } : {}),
    });
  };
  // The attempt that was billed names the model best; then the fallback
  // block; then the message, which may carry the asked model's full name.
  const servedBy = (): string | undefined => {
    const model = [attemptModel, blockModel, started].find(
      (one) => typeof one === "string" && one !== "",
    );
    const name = serverName(server, model);
    const isOther = fellBack && name !== undefined && name !== request.model;
    return isOther ? name : undefined;
  };
  // A block of the web search: the query of a `server_tool_use`, whole or
  // to come in pieces; the pages of a `web_search_tool_result`, whose
  // `content` is a list, or an object when the search failed.
  const readSearchBlock = (index: unknown, block: Record<string, unknown>) => {
    const isQuery =
      block.type === "server_tool_use" && block.name === "web_search";
    if (isQuery) {
      const input = isRecord(block.input) ? block.input : {};
      if (typeof input.query === "string") queries.push(input.query);
      else if (typeof index === "number") queryBlocks.set(index, "");
      return;
    }
    const isResult =
      block.type === "web_search_tool_result" && Array.isArray(block.content);
    if (!isResult) return;
    for (const item of block.content as unknown[]) {
      if (!isRecord(item) || item.type !== "web_search_result") continue;
      results.push(searchResultOf(item.url, item.title, item.page_age));
    }
  };
  try {
    await readEvents(
      response,
      (value) => {
        events += 1;
        const event = isRecord(value) ? value : {};
        if (event.type === "message_start") {
          const message = isRecord(event.message) ? event.message : {};
          started = message.model;
          readCounts(message.usage);
        } else if (event.type === "content_block_start") {
          const block = isRecord(event.content_block)
            ? event.content_block
            : {};
          if (block.type === "fallback") {
            fellBack = true;
            blockModel = isRecord(block.to) ? block.to.model : blockModel;
          }
          if (request.search) readSearchBlock(event.index, block);
        } else if (event.type === "content_block_delta") {
          const delta = isRecord(event.delta) ? event.delta : {};
          const isText = delta.type === "text_delta";
          if (isText && typeof delta.text === "string") text += delta.text;
          const isQuery =
            delta.type === "input_json_delta" &&
            typeof delta.partial_json === "string";
          const index = event.index;
          if (isQuery && typeof index === "number" && queryBlocks.has(index)) {
            queryBlocks.set(
              index,
              (queryBlocks.get(index) ?? "") + String(delta.partial_json),
            );
          }
        } else if (event.type === "content_block_stop") {
          const index = event.index;
          if (typeof index === "number" && queryBlocks.has(index)) {
            queries.push(queryOf(queryBlocks.get(index) ?? ""));
            queryBlocks.delete(index);
          }
        } else if (event.type === "message_delta") {
          const delta = isRecord(event.delta) ? event.delta : {};
          if (typeof delta.stop_reason === "string") stop = delta.stop_reason;
          if (isRecord(delta.stop_details)) {
            category = delta.stop_details.category;
          }
          readCounts(event.usage);
        } else if (event.type === "message_stop") {
          return true;
        } else if (event.type === "error") {
          throw streamFailure(server, event);
        }
      },
      { signal: request.signal, name: server.name, mask: server.mask },
    );
  } catch (error) {
    // What the call used before it failed is paid: the audit keeps it.
    const isUncounted =
      error instanceof MapoAiProviderError &&
      error.usage === undefined &&
      events > 0;
    throw isUncounted ? withUsage(error, usage(), servedBy()) : error;
  }
  if (!events) {
    throw new MapoAiProviderError(
      "invalid-response",
      `${server.name} sent no event of an answer`,
    );
  }
  const fellBackOn = servedBy();
  if (typeof stop !== "string") {
    throw new MapoAiProviderError(
      "unavailable",
      `${server.name} stopped before the end of its answer`,
      { usage: usage(), ...(fellBackOn ? { model: fellBackOn } : {}) },
    );
  }
  const kind = serverName(server, category);
  return {
    text,
    stop,
    ...(kind ? { category: kind } : {}),
    ...(fellBackOn ? { fellBackOn } : {}),
    usage: usage(),
    ...(request.search
      ? {
          search: searchFoundOf({
            queries,
            results,
            searches: searches ?? queries.length,
          }),
        }
      : {}),
  };
}

/** The query of a search's block, from the JSON of its input; `undefined` when it has none. */
function queryOf(json: string): unknown {
  try {
    const input: unknown = JSON.parse(json);
    return isRecord(input) ? input.query : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The answer the model stopped with: a cut one fails the call, a refusal
 * is the model's words when it wrote some, or what its filters declined.
 */
function answerOf(
  server: ProviderServer,
  request: MapoAiProviderRequest,
  streamed: Streamed,
  mode: AnswerMode,
): MapoAiProviderAnswer {
  const { usage, fellBackOn } = streamed;
  const served = fellBackOn ? { model: fellBackOn } : {};
  // What the web search found goes with an answer or a refusal: a failure
  // keeps only the tokens and the searches it used.
  const found = streamed.search ? { search: streamed.search } : {};
  if (fellBackOn) {
    console.warn(
      `[mapo-ai] ${server.name}: ${request.model} declined the request, so ${fellBackOn} answered it, at its own prices (fallbacks)`,
    );
  }
  if (streamed.stop === "max_tokens") {
    throw new MapoAiProviderError(
      "truncated",
      `${request.model} on ${server.name} reached the most the answer may write, its thinking included: the answer is cut`,
      { usage, ...served },
    );
  }
  if (streamed.stop === "model_context_window_exceeded") {
    throw new MapoAiProviderError(
      "too-long",
      `${request.model} on ${server.name} ran out of context before the end of its answer`,
      { usage, ...served },
    );
  }
  if (streamed.stop === "refusal") {
    return {
      status: "refused",
      refusal: refusalText(streamed),
      usage,
      ...served,
      ...found,
    };
  }
  // Without the grammar, Claude may put the JSON in a block of code, or
  // write a word around it; and a listed value with another case than its
  // schema's in either mode.
  const output =
    mode === "grammar"
      ? answerOutput(streamed.text)
      : jsonInText(streamed.text);
  return {
    status: "answered",
    output: withEnumCase(output, request.schema),
    usage,
    ...served,
    ...found,
  };
}

/** A count of tokens the API wrote: a whole number from 0; `undefined` otherwise. */
function countOf(value: unknown): number | undefined {
  return Number.isInteger(value) && Number(value) >= 0
    ? Number(value)
    : undefined;
}

/**
 * What a refusal says: the model's own words, when it wrote some that are
 * not the start of an answer; otherwise that the filters declined, and the
 * kind of request.
 */
function refusalText(streamed: Streamed): string {
  const said = streamed.text.trim();
  const isWords = said !== "" && !said.startsWith("{");
  if (isWords) return said.slice(0, 1000);
  const kind = streamed.category ? ` (${streamed.category})` : "";
  return `Anthropic's safety filters declined the request${kind}`;
}
