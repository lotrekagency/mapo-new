/**
 * Public types for `@mapomodule/ai`.
 * Import from `@mapomodule/ai/types`, or from `mapomodule/types` in an app.
 */

import type { MapoAiAccessRule } from "./runtime/server/auth/user";
import type {
  MapoAiModelPrice,
  MapoAiProviderOptions,
} from "./runtime/server/run/options";
import type { MapoAiLimits } from "./runtime/shared/gateway";
import type { AiVerificationRules } from "./runtime/shared/sanitize";

export type {
  MapoAiDefaults,
  MapoAiExtractRequest,
  MapoAiFillRequest,
  MapoAiWriteOptions,
  MapoAiWriteRequest,
  MapoAiKeyAssignment,
  MapoAiKeyAssignmentInput,
  MapoAiKeyLevel,
  MapoAiKeyProvider,
  MapoAiKeyScope,
  MapoAiKeysAnswer,
  MapoAiKeyStatus,
  MapoAiLimits,
  MapoAiLinkBlock,
  MapoAiLinkFailure,
  MapoAiPreference,
  MapoAiAction,
  MapoAiActionKind,
  MapoAiActionsAnswer,
  MapoAiPreviewEntity,
  MapoAiPreviewField,
  MapoAiPreviewInput,
  MapoAiPreviewResponse,
  MapoAiPreviewSkipped,
  MapoAiProviderSettings,
  MapoAiProviderSettingsInput,
  MapoAiProviderStatus,
  MapoAiReaderStatus,
  MapoAiReadLinkRequest,
  MapoAiReadDetail,
  MapoAiReadLinkResponse,
  MapoAiReadResponse,
  MapoAiRefusalReason,
  MapoAiRunEntity,
  MapoAiRunMedium,
  MapoAiRunPreviewResponse,
  MapoAiRunRequest,
  MapoAiRunResponse,
  MapoAiSavedToken,
  MapoAiSearchMode,
  MapoAiSearchPage,
  MapoAiSearchRequest,
  MapoAiSearchResponse,
  MapoAiSecretState,
  MapoAiSettingsAnswer,
  MapoAiSettingsInput,
  MapoAiSourcePart,
  MapoAiStatus,
  MapoAiStorageState,
  MapoAiTaskInstructions,
  MapoAiTestInput,
  MapoAiTestResponse,
  MapoAiTextPart,
  MapoAiTokenInput,
  MapoAiUsage,
  MapoAiUsageAnswer,
  MapoAiUsageByDay,
  MapoAiUsageByModel,
  MapoAiUsageByUser,
  MapoAiUsageCall,
  MapoAiUsageTotals,
} from "./runtime/shared/gateway";
export type {
  MapoAiAccessRule,
  MapoAiUser,
  MapoAiUserContext,
} from "./runtime/server/auth/user";
export type { MapoAiRuntimeHooks } from "./runtime/server/auth/hooks";
export type {
  MapoAiModelInfo,
  MapoAiProvider,
  MapoAiProviderAnswer,
  MapoAiProviderCapabilities,
  MapoAiProviderFailure,
  MapoAiProviderRequest,
  MapoAiProviderSearch,
  MapoAiProviderSearchFound,
  MapoAiSearchResult,
} from "./runtime/server/providers/types";
export type { MapoAiMockFixture } from "./runtime/server/providers/mock";
export type {
  MapoAiReadContext,
  MapoAiReader,
  MapoAiReaderLimits,
  MapoAiReadFile,
  MapoAiReadResult,
} from "./runtime/server/readers/types";
export type {
  MapoAiMediaAnswer,
  MapoAiMediaCandidate,
  MapoAiMediaCleaned,
  MapoAiMediaFound,
  MapoAiMediaKind,
  MapoAiMediaOutcome,
  MapoAiMediaRefusal,
} from "./runtime/shared/media";
export type {
  MapoAiLibraryMedium,
  MapoAiMediaSession,
  MapoAiSourceMedium,
  MapoAiUploadedMedium,
} from "./runtime/shared/mediaFill";
export type {
  MapoAiMagicFillLibraryPick,
  MapoAiMagicFillLibraryState,
  MapoAiMagicFillMedia,
  MapoAiMagicFillMedium,
  MapoAiMagicFillMediumStatus,
  MapoAiMediaCleanup,
  MapoAiMediaFolder,
  MapoAiMediaLibrary,
  MapoAiMediaLookup,
} from "./runtime/composables/magicFillMedia";
export type { MapoAiMediaContext } from "./runtime/server/media/types";
export type { MapoAiMedia } from "./runtime/composables/useMapoAiMedia";
export type {
  MapoAiFetchedPage,
  MapoAiFetcher,
  MapoAiFetchRequest,
  MapoAiFetchResult,
} from "./runtime/server/links/types";
export type { MapoAiPrompt } from "./runtime/server/prompts/compose";
export type {
  MapoAiPromptContext,
  MapoAiPromptEntity,
  MapoAiSourceContext,
} from "./runtime/server/run/run";
export type {
  MapoAiModelPrice,
  MapoAiProviderOptions,
} from "./runtime/server/run/options";
export type { MapoAiEffort } from "./runtime/server/providers/cloud";
export type { AiChoice } from "./runtime/shared/entity";
export type {
  MapoAiFillAction,
  MapoAiFillEntity,
  MapoAiFillEntry,
  MapoAiFillResponse,
  MapoAiFillReview,
  MapoAiWrittenMeta,
  MapoAiWrittenResponse,
} from "./runtime/shared/fill";
export type { MapoAiWriteCall, MapoAiWriteInput } from "./runtime/shared/write";
export type {
  MapoAiReadDependencies,
  MapoAiReadOptions,
} from "./runtime/shared/read";
export type { MapoAiFillAnswer } from "./runtime/shared/fillSession";
export type {
  MapoAiRelationCandidate,
  MapoAiRelationMatch,
} from "./runtime/shared/relations";
export type { MapoAiRead } from "./runtime/composables/useMapoAiRead";
export type { MapoAiSearch } from "./runtime/composables/useMapoAiSearch";
export type {
  MapoAiSearchDependencies,
  MapoAiSearchInput,
} from "./runtime/shared/search";
export type {
  MapoAiFillSummary,
  MapoAiProposedItem,
  MapoAiProviderChoice,
  MapoAiSourceProblem,
  MapoAiToConfirm,
  MapoAiWaitReason,
} from "./runtime/shared/magicFill";
export type { MapoAiStatusState } from "./runtime/composables/useMapoAiStatus";
export type {
  MapoAiMagicFill,
  MapoAiMagicFillDetail,
  MapoAiMagicFillFile,
  MapoAiMagicFillFileState,
  MapoAiMagicFillOptions,
  MapoAiMagicFillPart,
  MapoAiMagicFillPagePreview,
  MapoAiMagicFillSearch,
  MapoAiMagicFillSearchState,
  MapoAiMagicFillPhase,
  MapoAiMagicFillPreview,
  MapoAiMagicFillProblem,
  MapoAiMagicFillMode,
  MapoAiMagicFillWrite,
  MapoAiMagicFillWriteField,
  MapoAiMagicFillWriteProblem,
} from "./runtime/composables/useMapoAiMagicFill";
export type {
  MapoAiFill,
  MapoAiFillApplyOptions,
  MapoAiFillCall,
  MapoAiFillError,
  MapoAiFillField,
  MapoAiFillFormField,
  MapoAiFillMedia,
  MapoAiFillMediaOptions,
  MapoAiFillMediumResolved,
  MapoAiFillOptions,
  MapoAiFillReplaced,
  MapoAiFillTarget,
} from "./runtime/composables/useMapoAiFill";
export type {
  AiAnswerWarning,
  AiDiscardReason,
  AiDroppedValue,
  AiExtractedItem,
  AiExtractResult,
  AiFieldOutcome,
  AiFieldOutcomes,
  AiFillResult,
  AiItemOutcome,
  AiQuote,
  AiQuoteAt,
  AiValue,
  AiVerificationRules,
  AiWriteChecks,
  AiWriteOutcome,
  AiWriteResult,
  AiWrittenFact,
} from "./runtime/shared/sanitize";
export type { AiFactSource, AiWriteContract } from "./runtime/shared/contract";

/**
 * How the AI treats a field of a form: `ai` on its descriptor, once
 * `@mapomodule/ai` is installed. A backend's schema gives the same options
 * with `x-mapo-ai`; what either side says holds.
 *
 * @example
 * const fields: FieldDescriptor<Article>[] = [
 *   { key: "summary", type: "textarea", ai: { hint: "Two sentences at most." } },
 *   { key: "internal_notes", type: "textarea", ai: { exclude: true } },
 *   {
 *     key: "reviewer",
 *     type: "fks",
 *     attrs: { endpoint: "/api/people/", itemText: "email" },
 *     ai: { list: false },
 *   },
 * ];
 */
export interface MapoAiFieldOptions {
  /** Guidance for the model about this field, beside its label: what to take, and how to write it. */
  hint?: string;
  /**
   * Guidance for Write (the `write` task) only, in place of `hint`: what
   * this text is for and how to write it, such as "The SEO description:
   * one sentence of 120 to 155 characters that names the subject". Extract
   * keeps reading `hint`, which can then say how to take the value from a
   * source.
   */
  writeHint?: string;
  /**
   * The kind of text the field holds when its type does not say it: `html`
   * for a rich text editor of the app's own, so the AI writes paragraphs,
   * lists and links instead of one line; `text` for a long text; `string`
   * for a line. It changes a text's kind only.
   */
  kind?: "string" | "text" | "html";
  /** `true`: the AI never fills the field, which is left out of what it is sent. */
  exclude?: boolean;
  /**
   * `false`, for a relation: its records never go to the AI as a list,
   * even when they are few. The AI writes the name it reads in the
   * source, and Magic Fill searches for it afterwards in the browser, as
   * for a relation with many records. For records whose names must not
   * reach the provider, as people listed by their email.
   */
  list?: false;
  /**
   * `false`: Write (the `write` task) never writes this field, which
   * Extract may still fill from a source. For a text whose words must stay
   * a person's, as a legal notice.
   */
  write?: false;
}

declare module "@mapomodule/form/types" {
  interface FieldExtensions {
    /** How the AI fills this field (`@mapomodule/ai`). */
    ai?: MapoAiFieldOptions;
  }
}

/**
 * Options of `@mapomodule/ai`: the `mapo.ai` key through the meta-module, or
 * `mapoAi` when the module is registered on its own.
 *
 * Setting the key installs the module and turns the gateway routes on. The
 * gateway knows the user from the backend session: it forwards the
 * request's cookie to `userInfoApi`, as core does when it renders a page.
 */
export interface MapoAiOptions {
  /**
   * Who administers the AI. Superusers always do; so does a user in one of
   * `groups`, or with one of `permissions` (codenames, as `userInfoApi`
   * sends them). An admin assigns keys, providers and models to everyone,
   * a group or a user (`/_mapo/ai/keys`), allows personal tokens, and is
   * told the state of the gateway's storage in `status`.
   * @default {} (superusers only)
   * @example { groups: ["ai-admin"] }
   */
  admin?: MapoAiAccessRule;
  /**
   * Who may use the AI. Unset, every user `userInfoApi` returns may. Set,
   * only superusers, the AI's admins and the users the rule picks: in one
   * of `groups`, or with one of `permissions`. A Nitro plugin can narrow it
   * further with the `mapo-ai:user` hook, for a rule no group expresses.
   * @default undefined (every signed-in user)
   * @example { groups: ["editors"], permissions: ["change_article"] }
   */
  users?: MapoAiAccessRule;
  /**
   * The providers `run` may call, by id, each with the models a request may
   * ask for (its default first) and the seconds a call may take. Only the
   * providers listed here are called: Mapo's own (`mock`; `openai` and
   * `anthropic` for OpenAI's and Anthropic's models, with an `effort` and an
   * optional `promptCache`; `ollama` and `openai-compatible` for models on
   * the app's own servers, with their `baseURL`) and those the app registers
   * with `registerMapoAiProvider()`. `false` turns off one a layer enables.
   * A provider's project key goes in the server's environment, not here:
   * `NUXT_MAPO_AI_PROVIDERS_OPENAI_API_KEY`,
   * `NUXT_MAPO_AI_PROVIDERS_ANTHROPIC_API_KEY`,
   * `NUXT_MAPO_AI_PROVIDERS_OLLAMA_API_KEY`,
   * `NUXT_MAPO_AI_PROVIDERS_OPENAI_COMPATIBLE_API_KEY`, and
   * `NUXT_MAPO_AI_PROVIDERS_<ID>_API_KEY` for an app's provider that
   * declares `key`. The AI's admins assign their own keys over it, and
   * narrow the models, for everyone, a group or a user.
   * @default {} (no provider: `run` answers 503)
   * @example { mock: { models: ["mock"], timeout: 120 } }
   */
  providers?: Record<string, MapoAiProviderOptions | false>;
  /**
   * The provider, and the model of each task, a request that names none
   * gets. Unset, or naming one not enabled: the first provider of
   * `providers`, and its first model.
   * @default {}
   * @example { provider: "mock", models: { fill: "mock", extract: "mock" } }
   */
  default?: { provider?: string; models?: { fill?: string; extract?: string } };
  /**
   * The app's rules for the AI, added to every prompt after Mapo's base
   * rules, which win where they disagree: `all` for every task, `fill` and
   * `extract` for one. A Nitro plugin adds rules per request with the
   * `mapo-ai:prompt` hook. The AI's admins add theirs on the AI settings
   * page, after these: where the two disagree, Mapo's rules and these win.
   * @default {}
   * @example { all: "Prices are in euros." }
   */
  instructions?: {
    all?: string;
    fill?: string;
    extract?: string;
    write?: string;
  };
  /**
   * Words that name a secret besides Mapo's (`password`, `token`, `api key`,
   * `credentials`…): a field whose key, or a key around it, holds one as
   * whole words in that order is never filled by the AI. `vault` keeps
   * `vault_url` out, never `vaulted`. The AI's admins add theirs on the AI
   * settings page; nothing removes Mapo's.
   * @default []
   * @example ["vault", "card number", "iban"]
   */
  secretWords?: string[];
  /**
   * What a quote must hold for a value to be verified, rule by rule; the
   * rules left out keep their prudent default. No rule verifies a value
   * without a quote found in the source. The AI's admins change them on
   * the AI settings page, where a rule less prudent than these or the
   * default shows a warning.
   * @default { dateYear: true, bareHours: false, timeZones: true, oneWordQuotes: "unique", richTextLinks: true, soleNumber: true }
   */
  verification?: Partial<AiVerificationRules>;
  /**
   * The readers `read` reads files with, by id, each `true` or `false`:
   * Mapo's (`text`, `markdown`, `json`, `html`, `csv`, `xlsx`) and those the
   * app registers with `registerMapoAiReader()`; `link`, the pages of links
   * `read/link` fetches; and `media`, the media a source refers to (its
   * images, videos, sounds and documents), which links turn off too. Every
   * reader is on unless turned off here, or in the environment
   * (`NUXT_MAPO_AI_READERS_XLSX=false`, `NUXT_MAPO_AI_READERS_LINK=false`,
   * `NUXT_MAPO_AI_READERS_MEDIA=false`). A file of a format that is off is
   * `unsupported`; with `link` off, `read/link` answers `off`; with `media`
   * off, a source gives no media.
   * @default {} (every reader on, links and media included)
   * @example { xlsx: false, link: false }
   */
  readers?: Record<string, boolean>;
  /**
   * How `read/link` fetches the page of a link. It refuses, before any
   * connection, an address that is not `http:` or `https:`, one with a
   * user or a password, a port other than 80 and 443, and a host of
   * `deny`; and, when the connection opens, a host that leads to the
   * server itself, a private network, the cloud's metadata or a reserved
   * address. `allow` opens hosts the guard would refuse, such as an
   * intranet's or the app's own in development: `"localhost:3000"` opens
   * that port too, `"*.intranet.example"` the subdomains. `deny` keeps
   * hosts out, and wins over `allow`; `"*"` keeps out every host. A host
   * of `allow` that cannot be read is left out, and a `deny` that cannot
   * be read keeps out every host. `userAgent` is what the requests name as
   * their client, `timeout` the seconds a page may take, its redirects
   * included (up to 120), `mediaTimeout` those a source's medium may take
   * (up to 600). A source's medium is fetched by the same rules.
   * @default { allow: [], deny: [], userAgent: "Mozilla/5.0 (compatible; MapoAI/1.0)", timeout: 20, mediaTimeout: 120 }
   * @example { allow: ["wiki.intranet.example"], deny: ["api.example.org"] }
   */
  web?: {
    allow?: string[];
    deny?: string[];
    userAgent?: string;
    timeout?: number;
    mediaTimeout?: number;
  };
  /**
   * The limits of `run`, `read` and `read/link`: the calls one user may
   * make to `run` in a minute (counted in the memory of each server
   * process), the characters of a source (`read` reads no file or page
   * into more), those of the operator's own instructions (`0` lets
   * operators send none), the bytes of a file `read` takes and of a page
   * `read/link` fetches (`0` takes none), the pages one user may read from
   * their links in a minute (`0` reads none), the media one source gives
   * at most (`0` gives none), the media one user may have the gateway fetch
   * or check in a minute (`0` none), the bytes the media a server
   * process fetches or checks may hold together, each counted three times
   * its weight, the pages of a PDF `read` reads (`0` reads none), the
   * seconds the reading of one PDF may take, the web searches one call of
   * `search` may make, the calls of `search` one user may make in a
   * minute, and the pages one call of `search` proposes, up to 20 (any of
   * the three `0` turns the search off).
   * @default { perUserPerMinute: 20, maxSourceChars: 100000, maxInstructionsChars: 2000, maxFileBytes: 10485760, linksPerUserPerMinute: 20, mediaPerSource: 50, mediaPerUserPerMinute: 60, mediaMemory: 268435456, maxPdfPages: 500, pdfSeconds: 30, searchesPerCall: 5, findsPerUserPerMinute: 10, pagesPerFind: 8 }
   */
  limits?: Partial<MapoAiLimits>;
  /**
   * The audit of `run`: one sealed record per call, metadata only, kept
   * `retentionDays` days. The AI settings page reads it for the usage.
   * @default { retentionDays: 90 }
   */
  audit?: { retentionDays?: number };
  /**
   * The folder of the media library where Magic Fill uploads the media of a
   * source at first, by its id: the operator picks another for a session.
   * Without it, the root. `NUXT_MAPO_AI_MEDIA_FOLDER` changes it at runtime.
   * @default null
   * @example 12
   */
  mediaFolder?: number | null;
  /**
   * The app's prices of its models, for the costs of the usage on the AI
   * settings page: by provider id, then model id, the price of a million
   * tokens of the prompt (`input`), of the answer with its reasoning
   * (`output`), and of the prompt's tokens read from or written to the
   * provider's cache (`cacheRead`, `cacheWrite`, as `input` unless set),
   * and the price of a thousand web searches (`search`), without which the
   * searches are counted but not in the cost. Mapo keeps no price list: a
   * model the app does not price shows its tokens only.
   * @default { currency: "USD", providers: {} }
   * @example { currency: "USD", providers: { openai: { "gpt-6.1-sol": { input: 2, output: 10, cacheRead: 0.1 } } } }
   */
  prices?: {
    currency?: string;
    providers: Record<string, Record<string, MapoAiModelPrice>>;
  };
  /**
   * The web search of Magic Fill (`search`): the model of a provider that
   * searches (`openai`, `anthropic`, the mock, an app's that declares it)
   * finds a record's pages with the provider's own web search, sending the
   * provider the values of the fields the AI may see; the operator picks
   * pages, which are read as links. Every search is billed by the
   * provider. `false` leaves it off; `true` turns it on in every Magic
   * Fill; `"pages"` only on the pages that ask for it with
   * `definePageMeta({ magicFill: { search: true } })`, which is where Magic
   * Fill offers Find, not a gate: the gateway answers a search from any
   * page. The AI's admins may turn it off for everyone. It is off with
   * links off too. `NUXT_MAPO_AI_SEARCH` changes it at runtime.
   * @default false
   * @example "pages"
   */
  search?: boolean | "pages";
  /**
   * Writing a record's texts (`run` with `task: "write"`, Write in Magic
   * Fill): the model writes the texts the operator asks for, from the
   * operator's request, the record's values and the source, each fact it
   * states with its source; nothing goes into the form by itself. Off by
   * default; `true` turns it on. The AI's admins may turn it off for
   * everyone, never on. It is off when the app takes no instructions
   * (`limits.maxInstructionsChars: 0`). `NUXT_MAPO_AI_WRITE` changes it at
   * runtime.
   * @default false
   * @example true
   */
  write?: boolean;
  /**
   * The AI settings page, which the module adds when the app has no page on
   * its path: each user picks their provider and model, sees the key in
   * use, saves their own token where allowed and checks the connection;
   * the AI's admins assign keys. `path`, `false` for no page (the app puts
   * `<MapoAiSettings />` in a page of its own); `label`, its entry in the
   * sidebar; `usersApi` and `groupsApi`, the backend's endpoints that list
   * users and groups as Django REST Framework does, which the admins search
   * with `?search=`: without them, they write a user's id and a group's
   * name.
   * @default { path: "/ai-settings", label: "AI settings" }
   * @example { label: "Impostazioni AI", usersApi: "/api/users/", groupsApi: "/api/groups/" }
   */
  settings?: {
    path?: string | false;
    label?: string;
    usersApi?: string;
    groupsApi?: string;
  };
  /**
   * Magic Fill on every `MapoDetail` of the app, with `@mapomodule/uikit`:
   * a button in the sidebar card that opens a panel (a text or files, the
   * operator's instructions, what is sent, the provider and the model),
   * and a banner above the form with where a call is and its summary.
   * `false` leaves it out of the app. A page turns it off with
   * `definePageMeta({ magicFill: false })`, or shows only some extensions
   * with the `extensions` prop of `MapoDetail`; it asks for no quotes with
   * `definePageMeta({ magicFill: { evidence: false } })`, and turns Find,
   * the web search, on or off with `definePageMeta({ magicFill: { search } })`
   * (see `search`).
   * @default true
   */
  magicFill?: boolean;
}
