/**
 * Magic Fill's media, with Vue: what became of each medium of the sources
 * the AI proposed for a field, and what the operator does with it. After
 * each answer the media of the values that wait are looked for in the
 * media library and, when it has none of them, fetched through the
 * gateway, checked and cleaned, three at a time: the preview shows them
 * with their thumbnails and their refusals before anything goes in. A
 * medium goes into the library only when the operator applies its value,
 * after one confirmation for every upload, into the session's folder, with
 * the operator's session: the gateway never writes to the backend. The
 * session remembers what it uploaded, and offers to delete it on Undo all
 * and when its draft is discarded, once the library, read again, says it
 * still has it and no record uses it. A media field Write gave words for is
 * searched in the library with them, and the operator picks the medium:
 * it goes in as the library has it, never uploaded. Not public:
 * `useMapoAiMagicFill()` uses it, and gives its state as `media`.
 */

import { computed, onScopeDispose, shallowRef, watch } from "vue";
import type { Component, ComputedRef, Ref } from "vue";
import type { MapoAiStatus } from "../shared/gateway";
import { isRecord } from "../shared/guards";
import { checkMapoAiMediaFile, fetchMapoAiMedium } from "../shared/media";
import type {
  MapoAiMediaCleaned,
  MapoAiMediaDependencies,
  MapoAiMediaKind,
} from "../shared/media";
import {
  holdsMapoAiMediumSource,
  mapoAiMediaKindOfName,
  mapoAiLibraryText,
  mapoAiMediumSource,
  mapoAiMediumTitle,
  readMapoAiLibraryMedium,
} from "../shared/mediaFill";
import type {
  MapoAiLibraryMedium,
  MapoAiMediaSession,
  MapoAiSourceMedium,
  MapoAiUploadedMedium,
} from "../shared/mediaFill";
import type { MapoAiToConfirm } from "../shared/magicFill";
import { MAPO_AI_LIBRARY_REF } from "../shared/write";
import type { Translate } from "./translate";
import type {
  MapoAiFill,
  MapoAiFillApplyOptions,
  MapoAiFillField,
  MapoAiFillMediaOptions,
} from "./useMapoAiFill";

/**
 * The app's media library, as Magic Fill uploads into it. The plugin the
 * module generates in an app with uikit builds it from uikit's store
 * (`useMediaStore()`), the user's permissions on the media's model and the
 * confirmation dialog of `@mapomodule/store`.
 */
export interface MapoAiMediaLibrary {
  /** The user may add media to the library. */
  canAdd(): boolean;
  /** The user may delete media of the library. */
  canDelete(): boolean;
  /** The first page of the whole library's media the search finds (`findMedia()`). */
  find(search: string, mime?: string | null): Promise<unknown[]>;
  /** Uploads a file into the library (`uploadMedia()`), and gives the medium. */
  upload(
    payload: {
      file: File;
      title?: string;
      alt_text?: string;
      description?: string;
      folder?: number | null;
    },
    onProgress?: (percent: number) => void,
  ): Promise<unknown>;
  /** Deletes media without asking (`removeMedia()`): what became of each. */
  remove(
    ids: number[],
  ): Promise<{ id: number; removed: boolean; error?: string }[]>;
  /**
   * Reads media by id (`getMedia()`): what became of each, never a
   * rejection. Before offering to delete what a session uploaded, Magic
   * Fill reads it again, and offers only a medium the library still has,
   * with the same file, that no record uses (`links`); a medium reused by
   * its bytes after a reload is read whole, and one whose id now names
   * another file goes up again. The file is the same when its path is: an
   * address the detail writes whole and the upload relative, or signed
   * with other parameters, still matches. Without it, the cleaning offers
   * every upload no value of the record holds.
   */
  get?(ids: number[]): Promise<MapoAiMediaLookup[]>;
  /** Asks the operator to confirm, as the app's dialogs do. */
  confirm(options: {
    title: string;
    message: string;
    confirmText?: string;
    dangerous?: boolean;
  }): Promise<boolean>;
  /**
   * The dialog that picks a folder of the library: `open`, `title`,
   * `confirmLabel`, and `confirm` with the folder (`{ id, name }`) or `null`
   * for the root. Without it, the session uploads into the app's folder.
   */
  folderPicker?: Component;
}

/**
 * What the library read of one medium, by its id (`MapoAiMediaLibrary.get()`).
 * The same shape as uikit's `MediaLookup`, which this package never
 * imports: keep the two in step.
 */
export interface MapoAiMediaLookup {
  id: number;
  /** The medium as the library gives it, read as outside data: `links` lists the records that use it. */
  media?: unknown;
  /** The library has no medium with this id. */
  missing?: boolean;
  /** Why it could not be read, when it is not missing. */
  error?: string;
}

/** What became of a medium of the source the AI proposed. */
export type MapoAiMagicFillMediumStatus =
  /** The library is asked whether it has it, from the same address. */
  | "searching"
  /** The gateway fetches it, and checks it. */
  | "fetching"
  /** Checked and cleaned, in the browser: it goes up with its value. */
  | "ready"
  /** The library has it, from the same address: it is used as it is. */
  | "in-library"
  /** Uploaded in this session: used as it is. */
  | "uploaded"
  /** The checks refused it: `reason` says why. */
  | "refused"
  /** It could not be fetched, or uploaded: `reason` says why. */
  | "failed"
  /** Its ticket's seven days are over: the source must be read again. */
  | "expired"
  /** A file of the operator's the page no longer has, after a reload. */
  | "missing";

/** A medium of the source the AI proposed, and what became of it. */
export interface MapoAiMagicFillMedium {
  /** Its reference in the answer. */
  ref: string;
  /** What the source says of it. */
  source: MapoAiSourceMedium;
  status: MapoAiMagicFillMediumStatus;
  /** For `refused`, the refusal's code; for `failed`, what went wrong. */
  reason?: string;
  /** Where the page shows it: the cleaned file, or the library's. */
  thumbnail?: string;
  /** The library's medium: found from the same address, or uploaded. */
  item?: MapoAiLibraryMedium;
  /** Bytes of the cleaned file. */
  size?: number;
  /** What the cleaning took away. */
  cleaned?: MapoAiMediaCleaned[];
  /** The operator asked to upload it although the library has it. */
  again?: boolean;
}

/**
 * Where the search of the library is for a media field Write gave words
 * for: `searching`; `found`, its media wait for the operator's pick;
 * `none`, the library has no medium for the words; `failed`, it could not
 * be searched (`reason`); `off`, the app has no media library.
 */
export type MapoAiMagicFillLibraryState =
  | "searching"
  | "found"
  | "none"
  | "failed"
  | "off";

/** The media of the library a media field may take, found by the AI's words (Write). */
export interface MapoAiMagicFillLibraryPick {
  /** The AI's words, as the library was searched with them. */
  words: string;
  state: MapoAiMagicFillLibraryState;
  /** The first media the search found, of the field's types: six at most. */
  items: MapoAiLibraryMedium[];
  /** The id of the medium the operator picked; none at first. */
  chosen?: number;
  /** For `failed`: what went wrong. */
  reason?: string;
}

/** The folder of the library a session uploads into: `null` is the root. */
export interface MapoAiMediaFolder {
  id: number | null;
  /** Its name, once the operator picked it. */
  name?: string;
}

/** The media a session uploaded and no value uses: the operator decides which go. */
export interface MapoAiMediaCleanup {
  media: MapoAiUploadedMedium[];
  /** The ids ticked to delete: every one at first. */
  ticked: number[];
  /** The user may delete media of the library: otherwise the list says they stay. */
  canDelete: boolean;
  /** The deletion is under way. */
  removing: boolean;
  /** Those the library did not delete, after a try. */
  failed: { id: number; title: string; error?: string }[];
}

/** What Magic Fill gives of its media: `useMapoAiMagicFill().media`. */
export interface MapoAiMagicFillMedia {
  /** The library the session uploads into: none in an app without uikit's media manager. */
  library: MapoAiMediaLibrary | undefined;
  /** The user may upload into the library. */
  canUpload: ComputedRef<boolean>;
  /** The media a value that waits names, by its path, in its order. */
  of(path: string): MapoAiMagicFillMedium[];
  /** The media an item of a list names, by the list's path and the item's place. */
  ofItem(path: string, index: number): MapoAiMagicFillMedium[];
  /**
   * Whether the preview ticks a medium of a `media-m2m` value: the
   * operator's tick, else the preview's own, which ticks a medium that
   * passed the checks and that the library has or the user may upload.
   */
  isTicked(path: string, ref: string): boolean;
  /** Ticks or unticks a medium of a `media-m2m` value. */
  tick(path: string, ref: string, on: boolean): void;
  /** Whether some medium that waits would be uploaded: the preview shows the folder. */
  hasUploads: ComputedRef<boolean>;
  /** The folder the session uploads into. */
  folder: Readonly<Ref<MapoAiMediaFolder>>;
  /** Picks the folder of the session's uploads: `null` is the root. */
  pickFolder(folder: { id: number; name?: string } | null): void;
  /** The uploads under way: how many are done, of how many. */
  uploading: Readonly<Ref<{ done: number; total: number } | undefined>>;
  /** Saves the cleaned file of a medium on the operator's computer, or opens the library's. */
  download(path: string, ref: string): void;
  /** Uploads a medium the library has, all the same, when its value is applied. */
  uploadAgain(path: string, ref: string): void;
  /** Applies rich text, or a list's items, with no medium in it. */
  applyWithout(path: string, options?: MapoAiFillApplyOptions): void;
  /** The media the session uploaded that no value uses, offered for deletion. */
  cleanup: Readonly<Ref<MapoAiMediaCleanup | undefined>>;
  /** Ticks or unticks a medium of the cleaning. */
  tickCleanup(id: number, on: boolean): void;
  /** Deletes the ticked media of the cleaning. */
  removeCleanup(): Promise<void>;
  /** Keeps every medium of the cleaning, and closes it. */
  keepCleanup(): void;
  /**
   * For a media field Write gave words for, by its value's path: the
   * library's media the words find, and the one the operator picked.
   */
  libraryOf(path: string): MapoAiMagicFillLibraryPick | undefined;
  /**
   * Picks a medium among those the library's search found for a field, by
   * its id, or none: the value goes in with it once applied, as the
   * library has it.
   */
  pick(path: string, id: number | undefined): void;
}

/** What the media of Magic Fill need from it. */
export interface MagicFillMediaDependencies {
  library: MapoAiMediaLibrary | undefined;
  status: Readonly<Ref<MapoAiStatus | undefined>>;
  /** How the browser reaches the gateway's `media` and `media/check`. */
  gateway: MapoAiMediaDependencies;
  /** The record's values: a medium a field holds is never offered for deletion. */
  model: () => unknown;
  /** Calls `handler` after each save of the record. */
  onSaved?: (handler: () => void) => () => void;
  /** Whether the form shows the field of a value, by its path. */
  isShown: (path: string) => boolean;
  /** The media types a media field takes, by its key, as its `mime` says: the library is searched with them. */
  mimeOf?: (key: string) => string | undefined;
  t: Translate;
}

/** The internal side: the handler `useMapoAiFill()` takes, and what the panel's sources need. */
export interface MagicFillMediaInternals {
  state: MapoAiMagicFillMedia;
  /** The handler of `useMapoAiFill()`'s `media`. */
  handler: MapoAiFillMediaOptions;
  /** Starts watching the session's values: call it once the fill exists. */
  attach(fill: MapoAiFill): void;
  /**
   * The media of the call about to start, under the round its answer will
   * take: the marks the answer writes as it joins name them. Gives the
   * call's number, which `endCall()` takes.
   */
  beginCall(media: readonly MapoAiSourceMedium[]): number;
  /**
   * The call ended, however it ended: its media stay only when its answer
   * joined the session. A call a newer one followed leaves the round to it.
   */
  endCall(call: number, joined: boolean): void;
  /** Checks a file of the operator's as a medium; keeps the cleaned file when it passes. */
  checkLocal(
    id: number,
    file: File,
  ): Promise<
    | { status: "ready"; kind: MapoAiMediaKind | undefined }
    | { status: "refused"; reason: string }
    | { status: "failed" }
  >;
  /** Forgets a file of the operator's the panel let go. */
  forgetLocal(id: number): void;
  /** Applies values that name media: the media go up first, after one confirmation. */
  applyFields(
    requests: readonly { path: string; options: MapoAiFillApplyOptions }[],
  ): Promise<void>;
  /** The default tick of a value that names media, for the preview. */
  defaultTick(item: MapoAiToConfirm): boolean;
  /** The media of `media-m2m` values the preview ticks, by path. */
  ticked(path: string): string[];
  /** Ticks or unticks every medium of a `media-m2m` value. */
  tickAll(path: string, on: boolean): void;
  /** The media uploaded and not saved with the record: those Undo all may delete. */
  unsaved(): MapoAiUploadedMedium[];
  /**
   * Offers the operator to delete media the session uploaded, which no
   * value uses; read again from the library first, when it can be.
   */
  offerCleanup(media: readonly MapoAiUploadedMedium[]): Promise<void>;
}

/** What one medium is, inside: its key and its state. */
interface MediumState {
  status: MapoAiMagicFillMediumStatus;
  reason?: string;
  file?: File;
  thumbnail?: string;
  item?: MapoAiLibraryMedium;
  size?: number;
  cleaned?: MapoAiMediaCleaned[];
  hash?: string;
  again?: boolean;
  /** For `failed` and `expired`: the ticket it was fetched with; a new one tries again. */
  ticket?: string;
}

/** Statuses a new ticket for the same address tries again from (R259): a refusal is of the bytes, which stay. */
const RETRIED = new Set<MapoAiMagicFillMediumStatus>(["failed", "expired"]);

/** Media fetched at once, at most (R194). */
const MAX_CONCURRENT = 3;

/** Media of the library offered for a field Write gave words for, at most. */
const MAX_PICKS = 6;

/** The kind of a medium of the library, by its type: an image when it names none. */
function kindOfItem(item: MapoAiLibraryMedium | undefined): MapoAiMediaKind {
  const family = item?.mime_type?.split("/")[0];
  if (family === "video" || family === "audio") return family;
  return family === "application" || family === "text" ? "document" : "image";
}

/** The MIME filter of the library a kind of medium is searched with. */
const MIME_OF_KIND: Readonly<Record<MapoAiMediaKind, string>> = {
  image: "image/*",
  video: "video/*",
  audio: "audio/*",
  document: "application/*",
};

/** Statuses a medium can be used from: in the library, or ready to go up. */
const USABLE = new Set<MapoAiMagicFillMediumStatus>([
  "ready",
  "in-library",
  "uploaded",
]);

export function createMagicFillMedia(
  deps: MagicFillMediaDependencies,
): MagicFillMediaInternals {
  const { library, t } = deps;
  let fill: MapoAiFill | undefined;

  /** The media of each answer, by its round, by reference. */
  const rounds = new Map<number, Map<string, MapoAiSourceMedium>>();
  /** The round the answer of the call under way takes, when it joins. */
  let calling: number | undefined;
  /** The number of the last call begun: only it ends the round it began. */
  let calls = 0;
  /** The media the session uploaded, whole as the library gave them, by id (R260). */
  const uploadedItems = new Map<number, MapoAiLibraryMedium>();
  /**
   * The last offer of the cleaning: one still waiting for the library when
   * another begins, or when Magic Fill goes away, offers nothing.
   */
  let cleanupTurn = 0;
  /** The operator's checked files, by their place in the panel. */
  const locals = new Map<
    number,
    { file: File; cleaned: MapoAiMediaCleaned[] }
  >();
  /** Each medium's state, by its key: its address, or its file's place. */
  const states = shallowRef<ReadonlyMap<string, MediumState>>(new Map());
  const preparing = new Map<string, Promise<void>>();
  /** Object URLs the page made, to let go of them. */
  const objectUrls = new Set<string>();
  const uploads = shallowRef<readonly MapoAiUploadedMedium[]>([]);
  const ticks = shallowRef<ReadonlyMap<string, boolean>>(new Map());
  /** The media each value goes in with, while it is applied: the rest are left out. */
  const intents = new Map<string, ReadonlySet<string>>();
  const folder = shallowRef<MapoAiMediaFolder>({ id: null });
  let isFolderChosen = false;
  const uploading = shallowRef<{ done: number; total: number }>();
  const cleanup = shallowRef<MapoAiMediaCleanup>();
  const controller = new AbortController();

  const canUpload = computed(() => !!library && library.canAdd());

  watch(
    () => deps.status.value?.mediaFolder,
    (id) => {
      if (!isFolderChosen) folder.value = { id: id ?? null };
    },
    { immediate: true },
  );

  // ─── Where a medium is ────────────────────────────────────────────────────

  /** The media standing for a pick in the library, by the path of their value. */
  const pickMedia = new WeakMap<MapoAiSourceMedium, string>();
  /** The searches of the library, by the path of their value. */
  const picks = shallowRef<ReadonlyMap<string, MapoAiMagicFillLibraryPick>>(
    new Map(),
  );

  const keyOf = (medium: MapoAiSourceMedium) => {
    const picked = pickMedia.get(medium);
    if (picked !== undefined) return `library:${picked}`;
    return medium.local !== undefined
      ? `local:${medium.local}`
      : (medium.url ?? "");
  };

  function fieldAt(path: string): MapoAiFillField | undefined {
    return fill?.fields.value.find((field) => field.path === path);
  }

  function mediumAt(path: string, ref: string): MapoAiSourceMedium | undefined {
    const field = fieldAt(path);
    if (!field) return undefined;
    const isPick = ref === MAPO_AI_LIBRARY_REF && !!field.written?.library;
    return isPick ? pickMedium(path) : rounds.get(field.round)?.get(ref);
  }

  /** The medium the operator picked in the library for a value, as a medium of its sources. */
  function pickMedium(path: string): MapoAiSourceMedium | undefined {
    const pick = picks.value.get(path);
    if (!pick) return undefined;
    const chosen = pick.items.find((item) => item.id === pick.chosen);
    const medium: MapoAiSourceMedium = {
      ref: MAPO_AI_LIBRARY_REF,
      kind: kindOfItem(chosen),
      name: chosen?.title || pick.words,
      ...(chosen?.alt_text ? { alt: chosen.alt_text } : {}),
    };
    pickMedia.set(medium, path);
    return medium;
  }

  function stateOf(medium: MapoAiSourceMedium): MediumState {
    const path = pickMedia.get(medium);
    if (path !== undefined) {
      // A pick is in the library already: usable once the operator chose it.
      const pick = picks.value.get(path);
      const chosen = pick?.items.find((item) => item.id === pick.chosen);
      return chosen
        ? { status: "in-library", item: chosen, thumbnail: chosen.file }
        : { status: "searching" };
    }
    return states.value.get(keyOf(medium)) ?? { status: "searching" };
  }

  function set(key: string, state: MediumState): void {
    const next = new Map(states.value);
    next.set(key, state);
    states.value = next;
  }

  function update(key: string, change: Partial<MediumState>): void {
    const current = states.value.get(key);
    if (current) set(key, { ...current, ...change });
  }

  function view(
    ref: string,
    medium: MapoAiSourceMedium,
  ): MapoAiMagicFillMedium {
    const state = stateOf(medium);
    return {
      ref,
      source: medium,
      status: state.status,
      ...(state.reason ? { reason: state.reason } : {}),
      ...(state.thumbnail ? { thumbnail: state.thumbnail } : {}),
      ...(state.item ? { item: state.item } : {}),
      ...(state.size !== undefined ? { size: state.size } : {}),
      ...(state.cleaned ? { cleaned: state.cleaned } : {}),
      ...(state.again ? { again: true } : {}),
    };
  }

  function of(path: string): MapoAiMagicFillMedium[] {
    const media = fill?.mediaOf(path);
    if (!media) return [];
    return media.refs.flatMap((ref) => {
      const medium = mediumAt(path, ref);
      return medium ? [view(ref, medium)] : [];
    });
  }

  function ofItem(path: string, index: number): MapoAiMagicFillMedium[] {
    const refs = fill?.mediaOf(path)?.items?.[index] ?? [];
    return refs.flatMap((ref) => {
      const medium = mediumAt(path, ref);
      return medium ? [view(ref, medium)] : [];
    });
  }

  // ─── Preparing the media of the values that wait ──────────────────────────

  let active = 0;
  const queue: (() => void)[] = [];

  /** Runs a job when fewer than {@link MAX_CONCURRENT} are under way. */
  async function inTurn(job: () => Promise<void>): Promise<void> {
    while (active >= MAX_CONCURRENT) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    active += 1;
    try {
      await job();
    } finally {
      active -= 1;
      queue.shift()?.();
    }
  }

  function objectUrlOf(file: File, kind: MapoAiMediaKind): string | undefined {
    const canShow =
      kind === "image" && typeof URL.createObjectURL === "function";
    if (!canShow) return undefined;
    const url = URL.createObjectURL(file);
    objectUrls.add(url);
    return url;
  }

  async function hashOf(file: File): Promise<string | undefined> {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return undefined;
    try {
      const digest = await subtle.digest("SHA-256", await file.arrayBuffer());
      return Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
    } catch {
      return undefined;
    }
  }

  function readyState(
    file: File,
    cleaned: MapoAiMediaCleaned[],
    kind: MapoAiMediaKind,
    again = false,
  ): MediumState {
    const thumbnail = objectUrlOf(file, kind);
    return {
      status: "ready",
      file,
      size: file.size,
      cleaned,
      ...(thumbnail ? { thumbnail } : {}),
      ...(again ? { again } : {}),
    };
  }

  /**
   * Looks a medium up in the library, then fetches it if the library has
   * none: once per medium, and once more for each new ticket of a medium
   * that failed or expired (R259), as a source read again gives.
   */
  function ensure(given: MapoAiSourceMedium): void {
    const key = keyOf(given);
    if (!key || preparing.has(key)) return;
    const known = states.value.get(key);
    const medium = known ? retriedWith(key, known) : given;
    if (!medium) return;
    if (medium.local !== undefined) {
      const local = locals.get(medium.local);
      if (!local) {
        set(key, { status: "missing" });
        return;
      }
      set(key, readyState(local.file, local.cleaned, medium.kind));
      void hashOf(local.file).then((hash) => hash && update(key, { hash }));
      return;
    }
    if (!medium.url || !medium.ticket) {
      set(key, { status: "failed" });
      return;
    }
    set(key, { status: library ? "searching" : "fetching" });
    const job = inTurn(async () => {
      const found = await lookUp(medium);
      if (found) {
        set(key, { status: "in-library", item: found, thumbnail: found.file });
        return;
      }
      await fetchInto(key, medium);
    });
    preparing.set(key, job);
    void job.finally(() => preparing.delete(key));
  }

  /**
   * For a medium that failed or expired, the newest medium of the same
   * address with a ticket it was not fetched with: a later answer's, as a
   * source read again gives (R259). By address, not by the value's round:
   * an answer that names the same references leaves the value in its
   * earlier round, and the state, kept by address, shows on it.
   */
  function retriedWith(
    key: string,
    known: MediumState,
  ): MapoAiSourceMedium | undefined {
    if (!RETRIED.has(known.status)) return undefined;
    const newestFirst = [...rounds.entries()].sort(([a], [b]) => b - a);
    for (const [, media] of newestFirst) {
      for (const one of media.values()) {
        if (keyOf(one) !== key || !one.ticket) continue;
        return one.ticket === known.ticket ? undefined : one;
      }
    }
    return undefined;
  }

  /** The medium of the library that came from the same address: by its file's name, then its source line. */
  async function lookUp(
    medium: MapoAiSourceMedium,
  ): Promise<MapoAiLibraryMedium | undefined> {
    const url = medium.url;
    if (!library || !url || !medium.name) return undefined;
    try {
      const found = await library.find(medium.name, MIME_OF_KIND[medium.kind]);
      return found
        .map(readMapoAiLibraryMedium)
        .find(
          (item) => !!item && holdsMapoAiMediumSource(item.description, url),
        );
    } catch {
      // A library that cannot be searched finds nothing: the medium goes up.
      return undefined;
    }
  }

  async function fetchInto(
    key: string,
    medium: MapoAiSourceMedium,
    again = false,
  ): Promise<void> {
    const ticket = medium.ticket;
    if (!ticket) {
      set(key, { status: "failed" });
      return;
    }
    set(key, { ...states.value.get(key), status: "fetching" });
    try {
      const answer = await fetchMapoAiMedium({ ticket }, deps.gateway, {
        signal: controller.signal,
      });
      if (answer.status === "ready") {
        set(key, readyState(answer.file, answer.cleaned, medium.kind, again));
        const hash = await hashOf(answer.file);
        if (hash) update(key, { hash });
      } else if (answer.status === "refused") {
        set(key, { status: "refused", reason: answer.reason });
      } else if (answer.status === "expired") {
        set(key, { status: "expired", ticket });
      } else {
        set(key, { status: "failed", reason: answer.status, ticket });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      set(key, { status: "failed", reason: messageOf(error), ticket });
    }
  }

  /**
   * Searches the library with the AI's words for a media field Write
   * gave them for, once per words: the first media of the field's types,
   * six at most, none picked.
   */
  function ensurePick(field: MapoAiFillField): void {
    const words = field.written?.library;
    if (!words) return;
    const known = picks.value.get(field.path);
    if (known?.words === words) return;
    const setPick = (pick: MapoAiMagicFillLibraryPick) => {
      const next = new Map(picks.value);
      next.set(field.path, pick);
      picks.value = next;
    };
    if (!library) {
      setPick({ words, state: "off", items: [] });
      return;
    }
    setPick({ words, state: "searching", items: [] });
    const mime = deps.mimeOf?.(field.key) ?? null;
    void searchLibrary(library, words, mime)
      .then((items) => {
        if (picks.value.get(field.path)?.words !== words) return;
        setPick({ words, state: items.length ? "found" : "none", items });
      })
      .catch((error: unknown) => {
        if (picks.value.get(field.path)?.words !== words) return;
        setPick({
          words,
          state: "failed",
          items: [],
          reason: messageOf(error),
        });
      });
  }

  function libraryOf(path: string): MapoAiMagicFillLibraryPick | undefined {
    return fieldAt(path)?.written?.library ? picks.value.get(path) : undefined;
  }

  function pick(path: string, id: number | undefined): void {
    const current = picks.value.get(path);
    if (!current) return;
    const isListed =
      id === undefined || current.items.some((item) => item.id === id);
    if (!isListed) return;
    const next = new Map(picks.value);
    const { chosen: _chosen, ...rest } = current;
    next.set(path, id === undefined ? rest : { ...rest, chosen: id });
    picks.value = next;
  }

  /** Looks up and fetches the media every value that waits names. */
  function prepareAll(): void {
    for (const field of fill?.fields.value ?? []) {
      const isWaiting = !field.applied && field.review === undefined;
      if (!isWaiting) continue;
      ensurePick(field);
      const media = fill?.mediaOf(field.path);
      for (const ref of media?.refs ?? []) {
        const medium = rounds.get(field.round)?.get(ref);
        if (medium) ensure(medium);
      }
    }
  }

  // ─── Ticks ────────────────────────────────────────────────────────────────

  const tickKey = (path: string, ref: string) => `${path}\u0000${ref}`;

  /** A medium can go into a value: the library has it, or the user may upload it once it is ready. */
  function canUse(state: MediumState): boolean {
    if (!USABLE.has(state.status)) return false;
    return state.item !== undefined || canUpload.value;
  }

  function isTicked(path: string, ref: string): boolean {
    const tick = ticks.value.get(tickKey(path, ref));
    if (tick !== undefined) return tick;
    const medium = mediumAt(path, ref);
    return medium ? canUse(stateOf(medium)) : false;
  }

  function tick(path: string, ref: string, on: boolean): void {
    ticks.value = new Map([...ticks.value, [tickKey(path, ref), on]]);
  }

  function ticked(path: string): string[] {
    const refs = fill?.mediaOf(path)?.refs ?? [];
    return refs.filter((ref) => isTicked(path, ref));
  }

  function tickAll(path: string, on: boolean): void {
    const refs = fill?.mediaOf(path)?.refs ?? [];
    ticks.value = new Map([
      ...ticks.value,
      ...refs.map((ref) => [tickKey(path, ref), on] as const),
    ]);
  }

  /**
   * The preview's own tick of a value that names media (R195): a medium
   * for an empty field the form shows, once it passed the checks and the
   * library has it or the user may upload it; rich text as a value without
   * media, its media going with it.
   */
  function defaultTick(item: MapoAiToConfirm): boolean {
    const isFree =
      !item.reasons.includes("replaces") &&
      !item.reasons.includes("hidden") &&
      deps.isShown(item.path);
    if (!isFree) return false;
    const media = fill?.mediaOf(item.path);
    if (!media) return false;
    if (media.shape === "rich") return !item.reasons.includes("not-proven");
    if (media.shape === "many") return ticked(item.path).length > 0;
    const [ref] = media.refs;
    const medium = ref ? mediumAt(item.path, ref) : undefined;
    return medium ? canUse(stateOf(medium)) : false;
  }

  // ─── Applying ─────────────────────────────────────────────────────────────

  /** The media a value goes in with: those the operator ticked, of the items chosen, that can be used. */
  function refsToApply(
    path: string,
    options: MapoAiFillApplyOptions,
  ): string[] {
    const media = fill?.mediaOf(path);
    if (!media) return [];
    const chosen =
      media.shape === "items"
        ? (options.items ?? Object.keys(media.items ?? {}).map(Number)).flatMap(
            (index) => media.items?.[index] ?? [],
          )
        : media.shape === "many"
          ? ticked(path)
          : media.refs;
    return [...new Set(chosen)].filter((ref) => {
      const medium = mediumAt(path, ref);
      return medium ? USABLE.has(stateOf(medium).status) : false;
    });
  }

  /** The library's medium a medium goes in as, uploaded before when it has to be. */
  function itemOf(medium: MapoAiSourceMedium): MapoAiLibraryMedium | undefined {
    const state = stateOf(medium);
    return state.again ? undefined : state.item;
  }

  /** The library's medium of the same bytes, uploaded earlier in the session (R168). */
  function uploadedWithHash(
    hash: string | undefined,
  ): MapoAiUploadedMedium | undefined {
    return hash ? uploads.value.find((one) => one.hash === hash) : undefined;
  }

  /** The Apply under way: the next waits for it, so a medium never goes up twice. */
  let applying: Promise<void> = Promise.resolve();

  function applyFields(
    requests: readonly { path: string; options: MapoAiFillApplyOptions }[],
  ): Promise<void> {
    // Two clicks before the confirmation would both upload: the second
    // runs once the first is done, and finds the media uploaded.
    const next = applying.then(() => applyNow(requests));
    applying = next.catch(() => undefined);
    return next;
  }

  async function applyNow(
    requests: readonly { path: string; options: MapoAiFillApplyOptions }[],
  ): Promise<void> {
    if (!fill) return;
    // The media still being prepared are waited for: a refusal is known
    // before anything goes up.
    const wanted = requests.map((request) => ({
      ...request,
      refs: refsToApply(request.path, request.options),
    }));
    const pendingRefs = wanted.flatMap((request) =>
      request.refs.flatMap((ref) => {
        const medium = mediumAt(request.path, ref);
        const job = medium ? preparing.get(keyOf(medium)) : undefined;
        return job ? [job] : [];
      }),
    );
    await Promise.all(pendingRefs);
    const ready = requests.map((request) => ({
      ...request,
      refs: refsToApply(request.path, request.options),
    }));
    await readReusedWhole(ready);

    // Each medium once: by its key, then by its bytes.
    const toUpload = new Map<string, MapoAiSourceMedium>();
    for (const request of ready) {
      for (const ref of request.refs) {
        const medium = mediumAt(request.path, ref);
        if (!medium || itemOf(medium)) continue;
        const state = stateOf(medium);
        const earlier = uploadedWithHash(state.hash);
        if (earlier && !state.again) {
          // The medium as the library gave it, `mime_type` and `alt_text`
          // with it; only its id, file and title when it cannot be read.
          const item = uploadedItems.get(earlier.id) ?? libraryItemOf(earlier);
          set(keyOf(medium), { ...state, status: "uploaded", item });
          continue;
        }
        if (state.file && canUpload.value) toUpload.set(keyOf(medium), medium);
      }
    }

    if (toUpload.size > 0) {
      const names = [...toUpload.values()]
        .map((medium) => medium.name ?? mapoAiMediumTitle(medium))
        .join(", ");
      const isConfirmed = await library?.confirm({
        title: t("mapo.ai.magicFill.media.confirmTitle"),
        message: t("mapo.ai.magicFill.media.confirmMessage", {
          n: toUpload.size,
          folder: folderName(),
          names,
        }),
        confirmText: t("mapo.ai.magicFill.media.confirmAction"),
      });
      if (!isConfirmed) return;
      await uploadAll([...toUpload.entries()]);
    }

    for (const request of ready) {
      const usable = request.refs.filter((ref) => {
        const medium = mediumAt(request.path, ref);
        return medium ? itemOf(medium) !== undefined : false;
      });
      intents.set(request.path, new Set(usable));
      try {
        fill.apply(request.path, request.options);
      } finally {
        intents.delete(request.path);
      }
    }
  }

  function libraryItemOf(upload: MapoAiUploadedMedium): MapoAiLibraryMedium {
    return { id: upload.id, file: upload.file, title: upload.title };
  }

  /**
   * The uploads a value reuses by their bytes, read whole from the library
   * when the session does not hold them, as after a reload brought them
   * back from the draft (R260). One the library no longer has, or whose id
   * names another file, leaves the session, and its medium goes up again.
   */
  async function readReusedWhole(
    requests: readonly { path: string; refs: readonly string[] }[],
  ): Promise<void> {
    const reused = new Map<number, MapoAiUploadedMedium>();
    for (const request of requests) {
      for (const ref of request.refs) {
        const medium = mediumAt(request.path, ref);
        if (!medium || itemOf(medium)) continue;
        const state = stateOf(medium);
        const earlier = state.again ? undefined : uploadedWithHash(state.hash);
        if (!earlier) continue;
        if (!uploadedItems.has(earlier.id)) reused.set(earlier.id, earlier);
      }
    }
    const read = await readLibrary([...reused.keys()]);
    if (!read) return;
    for (const upload of reused.values()) {
      const lookup = read.get(upload.id);
      // Gone, or its id names another file now: it goes up again, and the
      // draft's id never reaches the record.
      if (isNoLongerTheUpload(lookup, upload)) {
        forgetUploads([upload.id]);
        continue;
      }
      const item = sameMedium(lookup, upload);
      if (item) uploadedItems.set(upload.id, item);
    }
  }

  /**
   * The library's media by id, read as outside data; `undefined` when the
   * library cannot read media, or could not answer.
   */
  async function readLibrary(
    ids: readonly number[],
  ): Promise<ReadonlyMap<number, MapoAiMediaLookup> | undefined> {
    if (!library?.get || !ids.length) return undefined;
    try {
      const found: unknown = await library.get([...ids]);
      if (!Array.isArray(found)) return undefined;
      const read = new Map<number, MapoAiMediaLookup>();
      for (const one of found as unknown[]) {
        if (!isRecord(one) || typeof one.id !== "number") continue;
        read.set(one.id, {
          id: one.id,
          media: one.media,
          ...(one.missing === true ? { missing: true } : {}),
        });
      }
      return read;
    } catch {
      return undefined;
    }
  }

  /** The library's medium a lookup gives, when it is the one the session uploaded: the same file. */
  function sameMedium(
    lookup: MapoAiMediaLookup | undefined,
    upload: MapoAiUploadedMedium,
  ): MapoAiLibraryMedium | undefined {
    const item = readMapoAiLibraryMedium(lookup?.media);
    return item && isSameFile(item.file, upload.file) ? item : undefined;
  }

  /**
   * The library says the upload is not the session's any more: it has no
   * medium with that id, or one with another file.
   */
  function isNoLongerTheUpload(
    lookup: MapoAiMediaLookup | undefined,
    upload: MapoAiUploadedMedium,
  ): boolean {
    const isGone = lookup?.missing === true;
    const item = readMapoAiLibraryMedium(lookup?.media);
    const isAnotherFile = !!item && !isSameFile(item.file, upload.file);
    return isGone || isAnotherFile;
  }

  /** Forgets uploads of the session the library no longer has. */
  function forgetUploads(ids: readonly number[]): void {
    if (!ids.length) return;
    const gone = new Set(ids);
    uploads.value = uploads.value.filter((one) => !gone.has(one.id));
    for (const id of gone) uploadedItems.delete(id);
  }

  async function uploadAll(
    entries: readonly [string, MapoAiSourceMedium][],
  ): Promise<void> {
    if (!library) return;
    uploading.value = { done: 0, total: entries.length };
    try {
      for (const [key, medium] of entries) {
        const state = states.value.get(key);
        const file = state?.file;
        if (!state || !file) continue;
        try {
          const answer = await library.upload({
            file,
            title: mapoAiMediumTitle(medium),
            alt_text: mapoAiLibraryText(medium.alt ?? ""),
            ...(medium.url
              ? { description: mapoAiMediumSource(medium.url) }
              : {}),
            folder: folder.value.id,
          });
          const item = readMapoAiLibraryMedium(answer);
          if (!item) throw new Error(t("mapo.ai.magicFill.media.unreadable"));
          uploadedItems.set(item.id, item);
          set(key, { ...state, status: "uploaded", item, again: false });
          uploads.value = [
            ...uploads.value,
            {
              id: item.id,
              title: item.title ?? mapoAiMediumTitle(medium),
              file: item.file,
              ...(medium.url ? { url: medium.url } : {}),
              ...(state.hash ? { hash: state.hash } : {}),
              saved: false,
            },
          ];
        } catch (error) {
          // Its ticket stays: the same ticket never fetches it again by
          // itself, so the operator reads why it failed.
          set(key, {
            ...state,
            status: "failed",
            reason: messageOf(error),
            ...(medium.ticket ? { ticket: medium.ticket } : {}),
          });
        }
        const done: number = (uploading.value?.done ?? 0) + 1;
        uploading.value = { done, total: entries.length };
      }
    } finally {
      uploading.value = undefined;
    }
  }

  function folderName(): string {
    const chosen = folder.value;
    if (chosen.name) return chosen.name;
    return chosen.id === null
      ? t("mapo.ai.magicFill.media.root")
      : t("mapo.ai.magicFill.media.appFolder");
  }

  function pickFolder(picked: { id: number; name?: string } | null): void {
    isFolderChosen = true;
    folder.value = picked
      ? { id: picked.id, ...(picked.name ? { name: picked.name } : {}) }
      : { id: null };
  }

  function applyWithout(
    path: string,
    options: MapoAiFillApplyOptions = {},
  ): void {
    if (!fill) return;
    intents.set(path, new Set());
    try {
      fill.apply(path, options);
    } finally {
      intents.delete(path);
    }
  }

  function download(path: string, ref: string): void {
    const medium = mediumAt(path, ref);
    if (!medium || typeof document === "undefined") return;
    const state = stateOf(medium);
    const link = document.createElement("a");
    if (state.file && typeof URL.createObjectURL === "function") {
      const url = URL.createObjectURL(state.file);
      link.href = url;
      link.download = state.file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    if (state.item) {
      link.href = state.item.file;
      link.target = "_blank";
      link.rel = "noopener";
      link.click();
    }
  }

  function uploadAgain(path: string, ref: string): void {
    const medium = mediumAt(path, ref);
    if (!medium) return;
    const key = keyOf(medium);
    const state = stateOf(medium);
    if (state.file) {
      set(key, { ...state, status: "ready", again: true });
      return;
    }
    void inTurn(() => fetchInto(key, medium, true));
  }

  // ─── The cleaning ─────────────────────────────────────────────────────────

  /**
   * Whether the record's values hold a medium anywhere, so it is in use: a
   * media field's value (`{ id, file }`), or its file's address in a text,
   * as rich text holds an image or a link of the library.
   */
  function isHeld(upload: MapoAiUploadedMedium): boolean {
    const seen = new Set<unknown>();
    // The address as a text writes it, and as HTML escapes it.
    const addresses = upload.file
      ? [upload.file, upload.file.replaceAll("&", "&amp;")]
      : [];
    const visit = (value: unknown, depth: number): boolean => {
      if (typeof value === "string") {
        return addresses.some((address) => value.includes(address));
      }
      if (depth > 16 || value === null || typeof value !== "object") {
        return false;
      }
      if (seen.has(value)) return false;
      seen.add(value);
      if (Array.isArray(value)) {
        return value.some((one: unknown) => visit(one, depth + 1));
      }
      if (!isRecord(value)) return false;
      const isIt = value.id === upload.id && value.file === upload.file;
      return isIt || Object.values(value).some((one) => visit(one, depth + 1));
    };
    return visit(deps.model(), 0);
  }

  function unsaved(): MapoAiUploadedMedium[] {
    return uploads.value.filter((one) => !one.saved);
  }

  async function offerCleanup(
    media: readonly MapoAiUploadedMedium[],
  ): Promise<void> {
    const turn = ++cleanupTurn;
    const unused = media.filter((one) => !one.saved && !isHeld(one));
    if (!unused.length) return;
    // A library that reads media by id is asked first (R206); without it
    // the list is the session's, offered at once.
    const checked = library?.get ? await stillUnused(unused) : unused;
    // Another offer began, or Magic Fill went away, while the library
    // answered: this one is stale.
    if (turn !== cleanupTurn) return;
    // The operator may have applied one meanwhile.
    const offered = checked.filter((one) => !isHeld(one));
    if (!offered.length) return;
    cleanup.value = {
      media: offered.map((one) => ({ ...one })),
      ticked: offered.map((one) => one.id),
      canDelete: !!library && library.canDelete(),
      removing: false,
      failed: [],
    };
  }

  /**
   * The uploads the cleaning may offer, read again from the library (R206):
   * those it still has, with the file the session uploaded (an id a draft
   * holds that names another medium does not match), that no record uses
   * (`links`, where the backend lists them). One the library no longer has
   * leaves the session; one it cannot read is never offered.
   */
  async function stillUnused(
    uploaded: readonly MapoAiUploadedMedium[],
  ): Promise<MapoAiUploadedMedium[]> {
    const read = await readLibrary(uploaded.map((one) => one.id));
    if (!read) return [];
    const gone = uploaded.filter((one) =>
      isNoLongerTheUpload(read.get(one.id), one),
    );
    forgetUploads(gone.map((one) => one.id));
    return uploaded.filter((one) => {
      const item = sameMedium(read.get(one.id), one);
      return item !== undefined && !isLinked(item);
    });
  }

  /** The library says records use the medium. */
  function isLinked(item: MapoAiLibraryMedium): boolean {
    return Array.isArray(item.links) && item.links.length > 0;
  }

  function tickCleanup(id: number, on: boolean): void {
    const current = cleanup.value;
    if (!current) return;
    const ticked = new Set(current.ticked);
    if (on) ticked.add(id);
    else ticked.delete(id);
    cleanup.value = {
      ...current,
      ticked: current.media
        .map((one) => one.id)
        .filter((one) => ticked.has(one)),
    };
  }

  async function removeCleanup(): Promise<void> {
    const current = cleanup.value;
    if (!current || !library || !current.canDelete) return;
    const ids = current.ticked;
    if (!ids.length) {
      cleanup.value = undefined;
      return;
    }
    cleanup.value = { ...current, removing: true, failed: [] };
    let results: { id: number; removed: boolean; error?: string }[];
    try {
      results = await library.remove(ids);
    } catch (error) {
      results = ids.map((id) => ({
        id,
        removed: false,
        error: messageOf(error),
      }));
    }
    const removed = new Set(
      results.filter((one) => one.removed).map((one) => one.id),
    );
    uploads.value = uploads.value.filter((one) => !removed.has(one.id));
    for (const id of removed) uploadedItems.delete(id);
    const failed = results
      .filter((one) => !one.removed)
      .map((one) => ({
        id: one.id,
        title: current.media.find((media) => media.id === one.id)?.title ?? "",
        ...(one.error ? { error: one.error } : {}),
      }));
    cleanup.value = failed.length
      ? {
          ...current,
          media: current.media.filter((one) => !removed.has(one.id)),
          ticked: failed.map((one) => one.id),
          removing: false,
          failed,
        }
      : undefined;
  }

  function keepCleanup(): void {
    cleanup.value = undefined;
  }

  // ─── The session ──────────────────────────────────────────────────────────

  function beginCall(media: readonly MapoAiSourceMedium[]): number {
    // The answer joins as the session's next round, and writes its marks
    // before the call returns: its media must be there by then.
    calling = (fill?.rounds.value ?? 0) + 1;
    // Written or taken away, always: a call cancelled before it ended may
    // have left its media under the same round.
    if (media.length) {
      rounds.set(calling, new Map(media.map((medium) => [medium.ref, medium])));
    } else {
      rounds.delete(calling);
    }
    calls += 1;
    return calls;
  }

  function endCall(call: number, joined: boolean): void {
    // A newer call holds the round now: it ends it.
    if (call !== calls) return;
    if (!joined && calling !== undefined) rounds.delete(calling);
    calling = undefined;
    prepareAll();
  }

  /** Forgets the media of a session that ended: its uploads stay in the library. */
  function reset(): void {
    rounds.clear();
    intents.clear();
    for (const url of objectUrls) URL.revokeObjectURL?.(url);
    objectUrls.clear();
    states.value = new Map();
    ticks.value = new Map();
    picks.value = new Map();
    uploads.value = [];
    uploadedItems.clear();
    isFolderChosen = false;
    folder.value = { id: deps.status.value?.mediaFolder ?? null };
  }

  function snapshot(): MapoAiMediaSession | undefined {
    if (!rounds.size && !uploads.value.length) return undefined;
    return {
      rounds: Object.fromEntries(
        [...rounds].map(([round, media]) => [
          String(round),
          [...media.values()],
        ]),
      ),
      uploaded: uploads.value.map((one) => ({ ...one })),
      ...(isFolderChosen ? { folder: { ...folder.value } } : {}),
    };
  }

  function resume(data: MapoAiMediaSession | undefined): void {
    reset();
    if (!data) return;
    for (const [round, media] of Object.entries(data.rounds)) {
      rounds.set(
        Number(round),
        new Map(media.map((medium) => [medium.ref, medium])),
      );
    }
    uploads.value = data.uploaded.map((one) => ({ ...one }));
    if (data.folder) {
      isFolderChosen = true;
      folder.value = { ...data.folder };
    }
    prepareAll();
  }

  // ─── The operator's files ─────────────────────────────────────────────────

  async function checkLocal(
    id: number,
    file: File,
  ): ReturnType<MagicFillMediaInternals["checkLocal"]> {
    try {
      const answer = await checkMapoAiMediaFile(file, deps.gateway, {
        name: file.name,
        signal: controller.signal,
      });
      if (answer.status === "ready") {
        locals.set(id, { file: answer.file, cleaned: answer.cleaned });
        return {
          status: "ready",
          kind: mapoAiMediaKindOfName(answer.file.name),
        };
      }
      if (answer.status === "refused") {
        return { status: "refused", reason: answer.reason };
      }
      return { status: "failed" };
    } catch {
      return { status: "failed" };
    }
  }

  function forgetLocal(id: number): void {
    locals.delete(id);
  }

  // ─── The handler of the fill ──────────────────────────────────────────────

  const handler: MapoAiFillMediaOptions = {
    resolve(path, ref) {
      const intent = intents.get(path);
      if (!intent) return undefined;
      if (!intent.has(ref)) return null;
      const medium = mediumAt(path, ref);
      if (!medium) return null;
      const item = itemOf(medium);
      if (!item) return undefined;
      return {
        item,
        medium: {
          kind: medium.kind,
          ...(medium.alt ? { alt: medium.alt } : {}),
          ...(medium.caption ? { caption: medium.caption } : {}),
          ...(medium.name ? { name: medium.name } : {}),
        },
      };
    },
    request(path, options) {
      void applyFields([{ path, options }]);
    },
    label(path, ref) {
      const medium = mediumAt(path, ref);
      if (!medium) return undefined;
      return medium.name ?? medium.alt ?? ref;
    },
    actions(path) {
      const media = fill?.mediaOf(path);
      if (!media) return [];
      const withoutMedia = {
        label: t("mapo.ai.magicFill.media.applyWithout"),
        icon: "i-lucide-image-off",
        onClick: () => applyWithout(path),
      };
      const isText = media.shape === "rich" || media.shape === "items";
      const downloads = isText
        ? []
        : media.refs.flatMap((ref) => {
            const medium = mediumAt(path, ref);
            const state = medium ? stateOf(medium) : undefined;
            const canSave = !!state && (!!state.file || !!state.item);
            return canSave
              ? [
                  {
                    label: t("mapo.ai.magicFill.media.downloadOne", {
                      name: medium?.name ?? ref,
                    }),
                    icon: "i-lucide-download",
                    onClick: () => download(path, ref),
                  },
                ]
              : [];
          });
      return [...(isText ? [withoutMedia] : []), ...downloads];
    },
    snapshot,
    resume,
  };

  function attach(created: MapoAiFill): void {
    fill = created;
    watch(created.fields, () => prepareAll());
    // A session that ends forgets its media: what it uploaded stays.
    watch(created.rounds, (count) => {
      if (count === 0) reset();
    });
  }

  // A save makes the media of the record its own: never offered for deletion.
  const leaveSaved = deps.onSaved?.(() => {
    uploads.value = uploads.value.map((one) => ({ ...one, saved: true }));
  });

  onScopeDispose(() => {
    controller.abort();
    cleanupTurn += 1;
    leaveSaved?.();
    for (const url of objectUrls) URL.revokeObjectURL?.(url);
    objectUrls.clear();
  });

  const hasUploads = computed(() => {
    if (!canUpload.value || !fill) return false;
    return fill.fields.value.some((field) => {
      const isWaiting = !field.applied && field.review === undefined;
      if (!isWaiting) return false;
      return of(field.path).some(
        (medium) => medium.status === "ready" || medium.again === true,
      );
    });
  });

  const state: MapoAiMagicFillMedia = {
    library,
    canUpload,
    of,
    ofItem,
    isTicked,
    tick,
    hasUploads,
    folder,
    pickFolder,
    uploading,
    download,
    uploadAgain,
    applyWithout,
    cleanup,
    tickCleanup,
    removeCleanup,
    keepCleanup,
    libraryOf,
    pick,
  };

  return {
    state,
    handler,
    attach,
    beginCall,
    endCall,
    checkLocal,
    forgetLocal,
    applyFields,
    defaultTick,
    ticked,
    tickAll,
    unsaved,
    offerCleanup,
  };
}

/** Words searched one by one when they find nothing together, at most. */
const MAX_SINGLE_WORDS = 3;

/**
 * The first media of the library the AI's words find, of the field's
 * types, six at most. A library that wants every word in a medium (DRF's
 * search does) may find nothing for them all: each word of three letters
 * or more is searched alone then, the longest first, three at most.
 */
async function searchLibrary(
  library: MapoAiMediaLibrary,
  words: string,
  mime: string | null,
): Promise<MapoAiLibraryMedium[]> {
  const read = (found: unknown[]) =>
    found
      .map(readMapoAiLibraryMedium)
      .filter((item): item is MapoAiLibraryMedium => !!item);
  const whole = read(await library.find(words, mime));
  if (whole.length) return whole.slice(0, MAX_PICKS);
  const single = [
    ...new Set(words.split(/\s+/).filter((word) => word.length >= 3)),
  ]
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_SINGLE_WORDS);
  if (single.length < 2) return [];
  const items = new Map<number, MapoAiLibraryMedium>();
  for (const word of single) {
    for (const item of read(await library.find(word, mime))) {
      if (items.size >= MAX_PICKS) break;
      if (!items.has(item.id)) items.set(item.id, item);
    }
    if (items.size >= MAX_PICKS) break;
  }
  return [...items.values()];
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Two addresses of a library's file name the same file when their paths do:
 * a backend may write it whole in one answer and relative to its host in
 * another, or sign it with other parameters each time it is read.
 */
function isSameFile(a: string, b: string): boolean {
  return filePathOf(a) === filePathOf(b);
}

function filePathOf(address: string): string {
  try {
    return new URL(address, "https://mapo.invalid").pathname;
  } catch {
    return address;
  }
}
