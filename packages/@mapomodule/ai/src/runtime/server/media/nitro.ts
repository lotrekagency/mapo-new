/**
 * The media of sources wired to the app's Nitro server: whether they are
 * on, from the runtime config; their tickets, signed with a key derived
 * from the module's secret for the user of the request; and the fetch and
 * the checks of `media` and `media/check`: the process's memory for media
 * and its limit per user, the weights of uikit's media library, the
 * fetcher of links, Mapo's checks (loaded with the first medium) and the
 * app's `mapo-ai:media` hooks. The logic lives in `find.ts`, `ticket.ts`,
 * `fetch.ts`, `budget.ts` and `check/`, which the tests run without Nitro.
 */

import { createError, getRequestHeader } from "h3";
import type { H3Event } from "h3";
import { useNitroApp, useRuntimeConfig } from "nitropack/runtime";
import { isRecord } from "../../shared/guards";
import {
  type MapoAiMediaCandidate,
  type MapoAiMediaFound,
  type MapoAiMediaKind,
  mapoAiMediaKindOf,
} from "../../shared/media";
import type { MapoAiSession } from "../auth/nitro";
import { mapoAiLinkFetcher } from "../links/nitro";
import { linkRulesOf } from "../links/rules";
import type { MediaDependencies } from "../readers/read";
import { createRateLimiter } from "../run/limiter";
import type { LimitOutcome } from "../run/limiter";
import { mapoAiRunOptions } from "../run/nitro";
import { canSeal } from "../storage/secret";
import { useMapoAiSecret } from "../storage/nitro";
import { createMediaBudget } from "./budget";
import type { MediaCheckResult } from "./check/check";
import { namedAs } from "./fetch";
import type {
  MediaCheckDependencies,
  MediaFacts,
  MediaFetchDependencies,
} from "./fetch";
import { mediaAreOn, mediaFilesAreOn } from "./options";
import { MEDIA_TICKET_DAYS, issueMediaTicket, mediaTicketKey } from "./ticket";
import type { MapoAiMediaContext } from "./types";

/** The weights of uikit's media library, in MB, when the app does not change them. */
const DEFAULT_SIZES = { image: 10, video: 100, other: 10 } as const;
const MB = 1024 * 1024;
/** The languages a request may ask a medium in: a header of a browser, on one line. */
const LANGUAGES = /^[\w\s,;=.*-]{1,200}$/;

let warnedNoSecret = false;
const budget = createMediaBudget();
const limiter = createRateLimiter();

/** What `read` and `read/link` need for the media of a source; `undefined` when the app gives none. */
export function mapoAiMediaDependencies(
  event: H3Event,
  session: MapoAiSession,
): MediaDependencies | undefined {
  const options = mapoAiRunOptions(event);
  if (!mediaAreOn(options)) return undefined;
  return {
    perSource: options.limits.mediaPerSource,
    issue: (media, origin) =>
      issueCandidates(event, session.user.id, media, origin),
  };
}

/** Whether sources give their media, as `status` says it: on, and a secret to sign their tickets. */
export function mapoAiMediaAreOn(event?: H3Event): boolean {
  return mediaAreOn(mapoAiRunOptions(event)) && canSeal(useMapoAiSecret(event));
}

/** The folder of the media library Magic Fill uploads into at first, as `status` says it. */
export function mapoAiMediaFolder(event?: H3Event): number | null {
  return mapoAiRunOptions(event).mediaFolder;
}

/** Whether the gateway checks the operator's files, as `status` says it. */
export function mapoAiMediaFilesAreOn(event?: H3Event): boolean {
  return mediaFilesAreOn(mapoAiRunOptions(event));
}

/** What `media` needs from the server, for this request. */
export async function mapoAiMediaFetchDependencies(
  event: H3Event,
  session: MapoAiSession,
): Promise<MediaFetchDependencies> {
  const options = mapoAiRunOptions(event);
  const secret = useMapoAiSecret(event);
  const key = canSeal(secret) ? await mediaTicketKey(secret.secret) : undefined;
  const rules = linkRulesOf(options.web);
  const languages = getRequestHeader(event, "accept-language")?.trim() ?? "";
  return {
    ...checkDependencies(event, session),
    isOn: mediaAreOn(options),
    user: session.user.id,
    ...(key ? { key } : {}),
    rules,
    fetcherFor: (fetchRules) =>
      mapoAiLinkFetcher(fetchRules, options.web.userAgent),
    timeout: options.web.mediaTimeout,
    ...(LANGUAGES.test(languages) ? { languages } : {}),
    now: () => Math.floor(Date.now() / 1000),
  };
}

/** What `media/check` needs from the server, for this request. */
export function mapoAiMediaCheckDependencies(
  event: H3Event,
  session: MapoAiSession,
): MediaCheckDependencies & {
  isOn: boolean;
  kindOf(name: string): MapoAiMediaKind | undefined;
  /** The bytes the largest medium may have: the bound of the request's file. */
  maxUpload: number;
} {
  const deps = checkDependencies(event, session);
  return {
    ...deps,
    isOn: mediaFilesAreOn(mapoAiRunOptions(event)),
    kindOf: (name) =>
      mapoAiMediaKindOf(`https://file.invalid/${encodeURIComponent(name)}`),
    maxUpload: deps.maxBytes(),
  };
}

/** What both routes need: the weights, the memory, the limit, the checks. */
function checkDependencies(
  event: H3Event,
  session: MapoAiSession,
): MediaCheckDependencies {
  const options = mapoAiRunOptions(event);
  const sizes = mediaSizes(event);
  return {
    maxBytes(kind) {
      if (kind === "image") return sizes.image;
      if (kind === "video") return sizes.video;
      if (kind) return sizes.other;
      return Math.max(sizes.image, sizes.video, sizes.other);
    },
    budget,
    memory: options.limits.mediaMemory,
    waitMs: options.web.timeout * 1000,
    count: () =>
      refuseOverLimit(
        limiter.take(session.user.id, options.limits.mediaPerUserPerMinute),
      ),
    check: (bytes, facts) => checkMedium(event, session, bytes, facts),
    busy: () =>
      createError({
        statusCode: 503,
        statusMessage: "The server is fetching other media: try again soon",
        data: { retryAfter: 5 },
      }),
  };
}

/**
 * The weights of uikit's media library (`mapo.uikit.media`, in the public
 * runtime config as `mapoMedia`), read as outside data, in bytes; its
 * defaults without uikit.
 */
function mediaSizes(event: H3Event): {
  image: number;
  video: number;
  other: number;
} {
  const config: unknown = useRuntimeConfig(event).public;
  const media =
    isRecord(config) && isRecord(config.mapoMedia) ? config.mapoMedia : {};
  const size = (value: unknown, fallback: number) => {
    const isSize =
      typeof value === "number" && Number.isFinite(value) && value > 0;
    return Math.round((isSize ? value : fallback) * MB);
  };
  return {
    image: size(media.maxImageSize, DEFAULT_SIZES.image),
    video: size(media.maxVideoSize, DEFAULT_SIZES.video),
    other: size(media.maxDefaultSize, DEFAULT_SIZES.other),
  };
}

/**
 * Mapo's checks, imported with the first medium, then the app's
 * `mapo-ai:media` hooks on what passed: a hook that rejects, or throws,
 * refuses the medium (`app`), and a refusal stays.
 */
async function checkMedium(
  event: H3Event,
  session: MapoAiSession,
  bytes: Uint8Array,
  facts: MediaFacts,
): Promise<MediaCheckResult> {
  const { checkMediaFile } = await import("./check/check");
  const checked = await checkMediaFile(
    bytes,
    facts.kind ? { kind: facts.kind } : {},
  );
  if (checked.status !== "ok") return checked;
  let rejected: string | undefined;
  let copy: Uint8Array | undefined;
  const context: MapoAiMediaContext = {
    event,
    user: session.user,
    admin: session.admin,
    media: Object.freeze({
      name: namedAs(facts.name, checked.format),
      type: checked.format.type,
      kind: checked.kind,
      size: checked.bytes.byteLength,
      // A copy, made when a hook first reads it: a hook may only refuse,
      // so what it does to the bytes never reaches the browser.
      get bytes() {
        copy ??= checked.bytes.slice();
        return copy;
      },
      ...(facts.url ? { url: facts.url } : {}),
    }),
    reject(reason) {
      rejected ??= typeof reason === "string" ? reason : "";
    },
  };
  try {
    await useNitroApp().hooks.callHook("mapo-ai:media", context);
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    rejected ??= `a hook failed: ${text}`;
  }
  if (rejected === undefined) return checked;
  const why = rejected.replace(/\s+/g, " ").slice(0, 300);
  console.warn(
    `[mapo-ai] The app's checks refused a medium${why ? `: ${why}` : ""}.`,
  );
  return { status: "refused", reason: "app" };
}

/**
 * The candidates of the media found, each with its ticket, valid seven
 * days; none without a secret to sign them with, and the log says so once.
 */
async function issueCandidates(
  event: H3Event,
  user: string,
  media: (MapoAiMediaFound & { ref: string })[],
  origin: string,
): Promise<MapoAiMediaCandidate[]> {
  const secret = useMapoAiSecret(event);
  if (!canSeal(secret)) {
    if (!warnedNoSecret) {
      warnedNoSecret = true;
      console.warn(
        "[mapo-ai] NUXT_MAPO_AI_SECRET is not usable, so the media of sources get no ticket and are left out.",
      );
    }
    return [];
  }
  const key = await mediaTicketKey(secret.secret);
  const expires = Math.floor(Date.now() / 1000) + MEDIA_TICKET_DAYS * 86_400;
  return Promise.all(
    media.map(async (medium) => ({
      ...medium,
      ticket: await issueMediaTicket(
        { user, url: medium.url, kind: medium.kind, origin, expires },
        key,
      ),
    })),
  );
}

function refuseOverLimit(outcome: LimitOutcome): void {
  if (outcome.allowed) return;
  throw createError({
    statusCode: 429,
    statusMessage: "Too many media: try again in a minute",
    data: { retryAfter: outcome.retryAfter },
  });
}
