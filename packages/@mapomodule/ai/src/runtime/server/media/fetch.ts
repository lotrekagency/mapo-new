/**
 * `media` and `media/check`, the operations: a source's medium fetched for
 * its ticket, and an operator's file, each checked and cleaned before the
 * operator's browser gets it. A fetch goes, in order, through the switch,
 * the ticket, the rules of links of its moment, the user's limit, the
 * memory of the process, the fetcher (the app's, or Mapo's with the guard
 * of links) and the checks, Mapo's and the app's. Its dependencies are
 * passed in, and `nitro.ts` wires them to the server.
 */

import type { MapoAiMediaKind, MapoAiMediaOutcome } from "../../shared/media";
import { pageOf } from "../links/link";
import { linkUrl, refusalOf } from "../links/rules";
import type { MapoAiLinkRules } from "../links/rules";
import type { MapoAiFetcher } from "../links/types";
import type { MediaBudget } from "./budget";
import type { MediaCheckResult } from "./check/check";
import type { MediaFormat } from "./check/sniff";
import { OPERATOR_ORIGIN, mediaHostOf, readMediaTicket } from "./ticket";

/** What the gateway asks a medium's server for: the media it takes, a page last. */
export const MEDIA_ACCEPT =
  "image/avif,image/webp,image/jpeg,image/png,image/gif,image/heic,video/mp4,video/webm,video/*;q=0.9,audio/*;q=0.9,application/pdf,application/vnd.openxmlformats-officedocument.*,application/vnd.oasis.opendocument.*,application/rtf;q=0.9,*/*;q=0.1";
/** Characters of a file's name, without its extension, that are kept. */
const MAX_NAME = 100;
/**
 * The copies of a medium the server holds at once: the bytes as they
 * arrive, the bytes it checks, the image it cleans; for the operator's
 * file, the request, the form and the file. Its memory counts a medium
 * this many times its weight.
 */
export const MEDIA_COPIES = 3;

/** A medium the gateway gives the browser. */
export interface GivenMedium {
  status: "ok";
  /** Its bytes, cleaned for an image. */
  bytes: Uint8Array;
  /** The media type its bytes make. */
  type: string;
  /** Its name, with the extension its bytes make. */
  name: string;
  kind: MapoAiMediaKind;
  /** What the cleaning took away. */
  cleaned: string[];
}

/** What the gateway answers for a medium. */
export type MediaResult = GivenMedium | MapoAiMediaOutcome;

/** What the checks of a medium are told of it. */
export interface MediaFacts {
  /** The kind it says it is: its source's, or its name's. */
  kind?: MapoAiMediaKind;
  /** Its name, for the app's checks. */
  name: string;
  /** The type its server, or the browser, declared. */
  type: string;
  /** Where it was fetched from, for a source's medium. */
  url?: string;
}

/** What both operations need from the server. */
export interface MediaCheckDependencies {
  /** The bytes a medium of a kind may have; with no kind, the most of any. */
  maxBytes(kind?: MapoAiMediaKind): number;
  /** The memory of the process's media. */
  budget: MediaBudget;
  /** The bytes all the media may hold together. */
  memory: number;
  /** Milliseconds a medium may wait for memory. */
  waitMs: number;
  /** Counts a medium against the user's limit: it throws past it. */
  count(): void;
  /** Mapo's checks, then the app's: what passes, or why not. */
  check(bytes: Uint8Array, facts: MediaFacts): Promise<MediaCheckResult>;
  /** The error that tells the browser to come back: the memory is full. */
  busy(): Error;
}

/** What `media` needs besides the checks. */
export interface MediaFetchDependencies extends MediaCheckDependencies {
  /** Whether the app gives the media of sources. */
  isOn: boolean;
  /** The user of the request, by the backend's id. */
  user: string;
  /** The key the tickets are signed with; none without a usable secret. */
  key?: CryptoKey;
  /** The hosts the app opens and keeps out. */
  rules: MapoAiLinkRules;
  /**
   * The fetcher, for the rules of this fetch: the app's, or Mapo's, whose
   * guard of the network opens the hosts of those rules only.
   */
  fetcherFor(rules: MapoAiLinkRules): MapoAiFetcher;
  /** Seconds a medium may take: `web.mediaTimeout`. */
  timeout: number;
  /** The operator's languages, as their browser asks for them. */
  languages?: string;
  /** Now, in seconds since 1970. */
  now(): number;
}

/**
 * Fetches a source's medium for its ticket, checked and cleaned; or why
 * there is none.
 * @throws The errors of `count()` (past the user's limit) and of `busy()`
 *   (no memory in time)
 */
export async function fetchSourceMedium(
  ticket: unknown,
  deps: MediaFetchDependencies,
  options: { signal?: AbortSignal } = {},
): Promise<MediaResult> {
  if (!deps.isOn || !deps.key) return { status: "off" };
  const reading = await readMediaTicket(
    ticket,
    deps.key,
    deps.user,
    deps.now(),
  );
  if (reading.status !== "valid") return { status: reading.status };
  const { facts } = reading;
  const url = linkUrl(facts.url);
  if (!url) return { status: "blocked", reason: "scheme" };
  // A host `allow` opens is the operator's: for their own files, and for
  // the pages of that very host.
  const isOwnHost =
    facts.origin === OPERATOR_ORIGIN || facts.origin === mediaHostOf(url);
  const rules = isOwnHost ? deps.rules : { ...deps.rules, allow: [] };
  const refusal = refusalOf(url, rules);
  if (refusal) {
    console.warn(`[mapo-ai] A medium on ${url.host} is refused: ${refusal}.`);
    return { status: "blocked", reason: refusal };
  }
  deps.count();
  const fetcher = deps.fetcherFor(rules);
  const maxBytes = deps.maxBytes(facts.kind);
  const release = await deps.budget.acquire(
    maxBytes * MEDIA_COPIES,
    deps.memory,
    deps.waitMs,
    options.signal,
  );
  if (!release) throw deps.busy();
  try {
    const signals = [AbortSignal.timeout(deps.timeout * 1000)];
    if (options.signal) signals.push(options.signal);
    let fetched: unknown;
    try {
      fetched = await fetcher.fetch({
        url: url.href,
        maxBytes,
        signal: AbortSignal.any(signals),
        accept: MEDIA_ACCEPT,
        ...(deps.languages ? { languages: deps.languages } : {}),
      });
    } catch (error) {
      console.warn(
        `[mapo-ai] The fetcher "${fetcher.label ?? "of the app"}" could not fetch a medium of ${url.host}: ${describe(error)}`,
      );
      return { status: "unreachable", reason: "connection" };
    }
    const page = pageOf(fetched, url, maxBytes);
    if ("status" in page) {
      const isOutcome =
        page.status === "blocked" ||
        page.status === "unreachable" ||
        page.status === "http-error" ||
        page.status === "too-large";
      return isOutcome ? page : { status: "unreachable", reason: "connection" };
    }
    const name = nameOf(new URL(page.url).pathname);
    return await given(page.bytes, deps, {
      kind: facts.kind,
      name,
      type: page.type,
      url: page.url,
    });
  } finally {
    release();
  }
}

/**
 * Checks an operator's file and cleans it; or why it is refused.
 * @throws As {@link fetchSourceMedium}
 */
export async function checkOperatorMedium(
  file: { name: string; type: string; bytes: Uint8Array },
  deps: MediaCheckDependencies & {
    isOn: boolean;
    kindOf(name: string): MapoAiMediaKind | undefined;
  },
): Promise<MediaResult> {
  if (!deps.isOn) return { status: "off" };
  const kind = deps.kindOf(file.name);
  return given(file.bytes, deps, {
    ...(kind ? { kind } : {}),
    name: file.name,
    type: file.type,
  });
}

/**
 * Reserves room for a file of `bytes` the request is about to read, counts
 * it, and gives the release: for `media/check`, whose body is the file.
 * @throws As {@link fetchSourceMedium}
 */
export async function admitOperatorMedium(
  bytes: number,
  deps: MediaCheckDependencies,
  signal?: AbortSignal,
): Promise<() => void> {
  deps.count();
  const release = await deps.budget.acquire(
    bytes * MEDIA_COPIES,
    deps.memory,
    deps.waitMs,
    signal,
  );
  if (!release) throw deps.busy();
  return release;
}

/** A medium checked: given with its name, or refused; too large for its kind. */
async function given(
  bytes: Uint8Array,
  deps: MediaCheckDependencies,
  facts: MediaFacts,
): Promise<MediaResult> {
  const checked = await deps.check(bytes, facts);
  if (checked.status !== "ok") {
    const where = facts.url ? ` of ${new URL(facts.url).host}` : "";
    console.warn(`[mapo-ai] A medium${where} is refused: ${checked.reason}.`);
    return checked;
  }
  const maxBytes = deps.maxBytes(checked.kind);
  if (checked.bytes.byteLength > maxBytes) {
    return { status: "too-large", maxBytes };
  }
  return {
    status: "ok",
    bytes: checked.bytes,
    type: checked.format.type,
    name: namedAs(facts.name, checked.format),
    kind: checked.kind,
    cleaned: checked.cleaned,
  };
}

/** The last segment of an address's path, decoded: a file's name. */
function nameOf(path: string): string {
  const segment = path.split("/").filter(Boolean).at(-1) ?? "";
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * A file's name as the browser gets it: one line, no path, no quotes, cut
 * to 100 characters, with the extension its bytes make (R179); `medium`
 * when nothing is left.
 */
export function namedAs(name: string, format: MediaFormat): string {
  const clean = Array.from(name.normalize("NFC"))
    .filter((char) => {
      const code = char.charCodeAt(0);
      const isControl = code < 32 || code === 127;
      return !isControl && !'/\\"'.includes(char);
    })
    .join("")
    .trim();
  const dot = clean.lastIndexOf(".");
  const hasExtension = dot > 0;
  const extension = hasExtension ? clean.slice(dot + 1).toLowerCase() : "";
  const stem = (hasExtension ? clean.slice(0, dot) : clean).slice(0, MAX_NAME);
  const isTheirs = format.extensions.includes(extension);
  const kept = isTheirs ? extension : (format.extensions[0] ?? "bin");
  return `${stem || "medium"}.${kept}`;
}

/** An error, for the server's log: one line, a few hundred characters at most. */
function describe(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/\s+/g, " ").slice(0, 300);
}
