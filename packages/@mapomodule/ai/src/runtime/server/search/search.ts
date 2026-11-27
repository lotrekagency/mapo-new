/**
 * `search`, the operation: the pages of a record on the web, found by the
 * model of a provider that searches, with the provider's own web search.
 * The model gets the values of the fields the AI may see, as the app's
 * `mapo-ai:source` hooks leave them, and the fields still empty; it writes
 * its queries, searches, and proposes pages. The gateway keeps a page only
 * when the search returned it, on a host the app does not keep out (and on
 * the operator's site, when they named one), and never reads one: the
 * operator picks pages, which the browser reads as links.
 *
 * The order of `run` holds: what costs comes last. The switch of the app
 * and the admins, the provider and model, the permission, the site and
 * the user's limit (looked at) come before the record and the hooks; the
 * limit counts a call once they have passed, and only a call that reached
 * the provider is audited, with its searches, never a query or a page.
 * Its dependencies are passed in, and `nitro.ts` wires them to the server.
 */

import type { JSONSchema } from "@mapomodule/utils";
import { createError } from "h3";
import { MAPO_AI_MAX_SITE } from "../../shared/gateway";
import type {
  MapoAiRefusalReason,
  MapoAiSearchMode,
  MapoAiSearchPage,
  MapoAiSearchRequest,
  MapoAiSearchResponse,
  MapoAiUsage,
} from "../../shared/gateway";
import { isRecord } from "../../shared/guards";
import { requireModelPermission } from "../auth/nitro";
import type { MapoAiSession } from "../auth/nitro";
import { linksAreOn } from "../links/link";
import { hostPatternOf, linkRulesOf, refusalOf } from "../links/rules";
import type { MapoAiLinkRules } from "../links/rules";
import { composeMapoAiSearchPrompt } from "../prompts/compose";
import {
  MAX_SEARCH_DOMAINS,
  pageKeyOf,
  providerSearches,
  searchResultOf,
} from "../providers/search";
import { MapoAiProviderError } from "../providers/types";
import type {
  MapoAiProviderSearch,
  MapoAiProviderSearchFound,
} from "../providers/types";
import type { PurposeStore } from "../storage/sealed";
import { AUDIT_RECORD_VERSION } from "../run/audit";
import type { MapoAiAuditOutcome, MapoAiAuditRecord } from "../run/audit";
import { compiledOf } from "../run/contract";
import type { RateLimiter } from "../run/limiter";
import { DEFAULT_LIMITS } from "../run/options";
import type { MapoAiRunOptions } from "../run/options";
import { chooseProvider } from "../run/policy";
import type { MapoAiPolicy } from "../run/policy";
import {
  FAILURES,
  NO_USAGE,
  callProvider,
  describe,
  describedEntity,
  failureOf,
  modelOf,
  refuseOverLimit,
  retryAfterOf,
  touchedUpSource,
  usageOf,
  writeAuditSafely,
} from "../run/run";
import type { ProviderAnswer, RunDependencies } from "../run/run";
import { searchRecordOf } from "./record";

/** What {@link searchMapoAi} needs from the server. */
export interface SearchDependencies {
  policy: MapoAiPolicy;
  /** The storage's `audit` purpose. */
  audit: PurposeStore;
  /** The counts of the users' calls of `search`, apart from `run`'s. */
  limiter: RateLimiter;
  /** The parts the app's `mapo-ai:source` hooks leave of the record. */
  touchUpSource: RunDependencies["touchUpSource"];
  /** The clock, in milliseconds. Default `Date.now`. */
  now?: () => number;
}

/**
 * The answer a search asks of the model: the pages it proposes, each with
 * why.
 * @param maxPages the most pages it proposes: `limits.pagesPerFind`
 */
export function searchAnswerSchema(maxPages: number): JSONSchema {
  return {
    type: "object",
    properties: {
      pages: {
        type: "array",
        description: `The pages about this record, at most ${maxPages}, the most useful first; none when no page is about it.`,
        items: {
          type: "object",
          properties: {
            url: {
              type: "string",
              description: "The page's address, as the search returned it.",
            },
            why: {
              type: "string",
              description: "Why the page is useful, in one sentence.",
            },
          },
          required: ["url", "why"],
          additionalProperties: false,
        },
      },
    },
    required: ["pages"],
    additionalProperties: false,
  };
}

/** Characters of the model's reason for a page kept. */
const MAX_WHY = 300;
/** What the record says when it holds no value yet: the search starts from the hint. */
const NO_VALUES = "(The record holds no value yet.)";

/**
 * Where the search is on, from the options with the admins' settings:
 * `undefined` when the app or the admins leave it off, links are off (the
 * pages could not be read), or the limits allow no search.
 */
export function searchModeOf(
  options: MapoAiRunOptions,
): MapoAiSearchMode | undefined {
  if (options.search === false) return undefined;
  if (!linksAreOn(options)) return undefined;
  const { searchesPerCall, findsPerUserPerMinute, pagesPerFind } =
    options.limits;
  const isCapped =
    searchesPerCall <= 0 || findsPerUserPerMinute <= 0 || pagesPerFind <= 0;
  if (isCapped) return undefined;
  return options.search === "pages" ? "pages" : "all";
}

/**
 * Finds the pages of a record for the user of `session`.
 * @throws H3Error 403 (the search off, a provider that does not search, a
 *   provider or model not enabled, the permission, a site kept out), 400
 *   (a site that is no host), 422 (nothing to search for), 429 (the
 *   user's limit, with `data.retryAfter`), 500 (a `mapo-ai:source` hook),
 *   503 (no provider or key; the provider busy), 502, 504, and 499 when the
 *   page went away (`run.signal`)
 */
export async function searchMapoAi(
  session: MapoAiSession,
  request: MapoAiSearchRequest,
  deps: SearchDependencies,
  run: { signal?: AbortSignal } = {},
): Promise<MapoAiSearchResponse> {
  const now = deps.now ?? Date.now;
  const { options } = deps.policy;
  if (!searchModeOf(options)) {
    refuse(403, "The web search is off", "search-off");
  }
  const { usable, model } = chooseProvider(
    deps.policy,
    "fill",
    request.provider,
  );
  if (!providerSearches(usable.provider)) {
    refuse(403, "This AI provider does not search the web", "no-search");
  }
  const action = request.existing === true ? "change" : "add";
  requireModelPermission(session, request.entity.model, action);
  const rules = linkRulesOf(options.web);
  const site = siteOf(request.site, rules);
  const perMinute = options.limits.findsPerUserPerMinute;
  refuseOverLimit(deps.limiter.peek(session.user.id, perMinute));

  // The fields the AI may see, as `run` compiles them: secrets and
  // exclusions are out before any value is read.
  const compiled = compiledOf(
    {
      task: "fill",
      entity: request.entity,
      parts: [{ kind: "text", text: NO_VALUES }],
      ...(request.language ? { language: request.language } : {}),
    },
    { secretWords: options.secretWords },
  );
  // `compiledOf()` refuses an entity with no field the AI may see.
  const entityModel = compiled.sources[0]?.entity;
  const record = entityModel
    ? searchRecordOf(entityModel, request.record)
    : { text: "", toFind: [] };
  const query = request.query?.trim() ?? "";
  const hint = request.instructions?.trim() ?? "";
  if (!record.text && !query && !hint) {
    throw createError({
      statusCode: 422,
      statusMessage:
        "Nothing to search for: no words, no value in the record, and no hint",
    });
  }
  const parts = await touchedUpSource(
    session,
    {
      task: "search",
      parts: [{ kind: "text", name: "Record", text: record.text || NO_VALUES }],
    },
    deps,
    false,
  );
  // A page gone while the hooks ran asked for nothing: no count, no call.
  if (run.signal?.aborted) {
    throw createError({
      ...FAILURES.cancelled,
      data: { failure: "cancelled" },
    });
  }
  refuseOverLimit(deps.limiter.take(session.user.id, perMinute));

  const maxSearches = options.limits.searchesPerCall;
  const maxPages = options.limits.pagesPerFind;
  const prompt = composeMapoAiSearchPrompt({
    parts,
    toFind: record.toFind,
    entity: {
      ...(request.entity.label ? { label: request.entity.label } : {}),
      ...(request.entity.description
        ? { description: request.entity.description }
        : {}),
    },
    ...(query ? { query } : {}),
    ...(hint ? { operator: hint } : {}),
    ...(site ? { site } : {}),
    ...(request.language ? { language: request.language } : {}),
    maxSearches,
    maxPages,
  });
  const search: MapoAiProviderSearch = {
    maxSearches,
    ...(site
      ? { allowedDomains: [site] }
      : { blockedDomains: keptOutDomains(rules) }),
  };
  const provider = { id: usable.provider.id, model };
  const keyLevel = usable.key
    ? {
        level: usable.key.level,
        ...(usable.key.group !== undefined ? { group: usable.key.group } : {}),
      }
    : undefined;
  const started = now();
  const audit = (
    outcome: MapoAiAuditOutcome,
    usage: MapoAiUsage,
    failure?: MapoAiAuditRecord["failure"],
    by: MapoAiAuditRecord["provider"] = provider,
  ) =>
    writeAuditSafely(deps.audit, {
      record: {
        v: AUDIT_RECORD_VERSION,
        at: new Date(started).toISOString(),
        user: {
          id: session.user.id,
          ...(session.user.username !== undefined
            ? { username: session.user.username }
            : {}),
        },
        task: "search",
        entities: [{ ...describedEntity(request.entity) }],
        provider: by,
        ...(keyLevel ? { key: keyLevel } : {}),
        prompt: prompt.version,
        usage,
        outcome,
        ...(failure ? { failure } : {}),
        durationMs: Math.max(0, now() - started),
      },
      at: started,
      retentionDays: options.audit.retentionDays,
      now: now(),
    });

  let answer: ProviderAnswer;
  try {
    answer = await callProvider(
      usable,
      {
        task: "search",
        model,
        prompt,
        parts: structuredClone(parts),
        schema: searchAnswerSchema(maxPages),
        contract: structuredClone(compiled.contract),
        search,
        ...(usable.apiKey !== undefined ? { apiKey: usable.apiKey } : {}),
      },
      run.signal,
    );
  } catch (error) {
    const failure = failureOf(error);
    if (failure !== "cancelled") {
      console.error(
        `[mapo-ai] The provider "${provider.id}" (${provider.model}) failed to search: ${describe(error)}`,
      );
    }
    const spent = error instanceof MapoAiProviderError ? error : undefined;
    const failedBy = modelOf(spent?.model);
    await audit(
      "failed",
      spent?.usage ? usageOf(spent.usage) : NO_USAGE,
      failure,
      failedBy ? { id: provider.id, model: failedBy } : provider,
    );
    const retryAfter =
      failure === "rate-limit" ? retryAfterOf(error) : undefined;
    throw createError({
      ...FAILURES[failure],
      data: { failure, ...(retryAfter !== undefined ? { retryAfter } : {}) },
    });
  }

  const by = answer.model ? { id: provider.id, model: answer.model } : provider;
  const usage = withSearches(answer.usage, answer.search);
  await audit(answer.status, usage, undefined, by);
  const base = {
    provider: by,
    prompt: prompt.version,
    usage,
    queries: [...(answer.search?.queries ?? [])],
  };
  if (answer.status === "refused") {
    return { status: "refused", refusal: answer.refusal, ...base };
  }
  const pages = pagesOf(answer.output, answer.search, rules, site, maxPages);
  return { status: "found", pages, ...base };
}

/**
 * The pages a search proposes: those the model names that the search
 * returned, in its order, each once, with the search's title and date and
 * the model's reason; on a host the link reader would read (not kept out,
 * a web port, no credentials) and, with a site, on that site. An answer
 * that names no list (unreadable JSON, a turn the provider paused) gives
 * the search's own pages, in its order, without a reason. At most
 * `maxPages`, `limits.pagesPerFind`.
 */
export function pagesOf(
  output: unknown,
  found: MapoAiProviderSearchFound | undefined,
  rules: MapoAiLinkRules,
  site?: string,
  maxPages = DEFAULT_LIMITS.pagesPerFind,
): MapoAiSearchPage[] {
  const returned = new Map<string, MapoAiSearchPage>();
  for (const result of found?.results ?? []) {
    const url = new URL(result.url);
    const isReadable = refusalOf(url, rules) === undefined;
    const isOnSite = !site || isHostOnSite(url.hostname, site);
    if (isReadable && isOnSite) returned.set(pageKeyOf(result.url), result);
  }
  const named =
    isRecord(output) && Array.isArray(output.pages) ? output.pages : undefined;
  if (!named) return [...returned.values()].slice(0, maxPages);
  const pages: MapoAiSearchPage[] = [];
  for (const item of named) {
    if (pages.length >= maxPages) break;
    if (!isRecord(item)) continue;
    const address = searchResultOf(item.url)?.url;
    const key = address ? pageKeyOf(address) : undefined;
    const page = key ? returned.get(key) : undefined;
    if (!key || !page) continue;
    returned.delete(key);
    const why = whyOf(item.why);
    pages.push({ ...page, ...(why ? { why } : {}) });
  }
  return pages;
}

/**
 * The operator's site, as the provider's search takes it: a host name,
 * lowercase, without a port, a path or a `*`; one the app keeps out is
 * refused, since no page of it could be read.
 * @throws H3Error 400 for a site that is no host; 403 for one kept out
 */
export function siteOf(
  written: string | undefined,
  rules: MapoAiLinkRules,
): string | undefined {
  const text = written
    ?.trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  if (!text) return undefined;
  const pattern = hostPatternOf(text);
  const isHost =
    pattern !== undefined &&
    !pattern.subdomains &&
    pattern.host !== "*" &&
    pattern.port === undefined &&
    pattern.host.includes(".") &&
    !pattern.host.startsWith("[") &&
    pattern.host.length <= MAPO_AI_MAX_SITE;
  if (!pattern || !isHost) {
    throw createError({
      statusCode: 400,
      statusMessage: "The site is not a host name, such as example.org",
    });
  }
  if (refusalOf(new URL(`https://${pattern.host}/`), rules) === "denied") {
    throw createError({
      statusCode: 403,
      statusMessage: "The app keeps this site out",
    });
  }
  return pattern.host;
}

/**
 * The hosts the app keeps out, as a provider's search takes them: host
 * names, a pattern of subdomains as its domain (which also keeps the
 * domain out), never one with a port, an address or `*`; the pages of any
 * other are dropped all the same when they come back.
 */
export function keptOutDomains(rules: MapoAiLinkRules): string[] {
  const domains = new Set<string>();
  for (const pattern of rules.deny) {
    const isName =
      pattern.host !== "*" &&
      pattern.port === undefined &&
      pattern.host.includes(".") &&
      !pattern.host.startsWith("[") &&
      !/^[\d.]+$/.test(pattern.host);
    if (isName) domains.add(pattern.host);
    if (domains.size >= MAX_SEARCH_DOMAINS) break;
  }
  return [...domains];
}

/** The usage with the searches the provider's search counted, when the usage has fewer. */
function withSearches(
  usage: MapoAiUsage,
  found: MapoAiProviderSearchFound | undefined,
): MapoAiUsage {
  const counted = found?.searches ?? 0;
  return counted > (usage.searches ?? 0)
    ? { ...usage, searches: counted }
    : usage;
}

/** Whether a host is the site's, or one of its subdomains. */
function isHostOnSite(host: string, site: string): boolean {
  const name = host.replace(/\.+$/, "").toLowerCase();
  return name === site || name.endsWith(`.${site}`);
}

/** The model's reason for a page: outside data, on one line, cut. */
function whyOf(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/\s+/g, " ").trim().slice(0, MAX_WHY);
  return text || undefined;
}

/** @throws H3Error with a reason a page reads, as `run` refuses */
function refuse(
  statusCode: number,
  statusMessage: string,
  reason: MapoAiRefusalReason,
): never {
  throw createError({ statusCode, statusMessage, data: { reason } });
}
