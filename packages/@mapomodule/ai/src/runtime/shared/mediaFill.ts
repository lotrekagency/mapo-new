/**
 * Magic Fill's media, the pure half: the media of every source joined in
 * one list (each reference once across them, the marks of the text
 * renumbered), what `run` is told of them, what a medium uploaded into the
 * media library is called, the line of its description that says where it
 * came from, rich text with the library's media in the place of their
 * placeholders, and the value each kind of media field takes. Shared by the
 * browser and the tests; no Vue, no Nuxt.
 */

import type { MapoAiRunMedium, MapoAiSourcePart } from "./gateway";
import { MAPO_AI_MAX_RUN_MEDIA } from "./gateway";
import { isRecord } from "./guards";
import { itemFieldsOf } from "./relations";
import {
  MAPO_AI_MAX_MEDIA_TEXT,
  MAPO_AI_MEDIA_EXTENSIONS,
  MAPO_AI_MEDIA_REF,
  isMediaKind,
  withMediaPlaceholders,
  withoutMediaMarks,
} from "./media";
import type { MapoAiMediaCandidate, MapoAiMediaKind } from "./media";

/**
 * A medium of Magic Fill's sources, under its reference in the call: one
 * a source refers to (`url`, `ticket`), or a file of the operator's
 * (`local`, the file's place in the panel), which is in the browser already.
 */
export interface MapoAiSourceMedium {
  /** Its reference in the call: `M` and a number, unique across the sources. */
  ref: string;
  kind: MapoAiMediaKind;
  /** Its alternative text, as the source writes it. */
  alt?: string;
  /** Its caption, as the source writes it. */
  caption?: string;
  /** The part of the source it was found in. */
  part?: string;
  /** The name of its file: from its address, or the operator's file. */
  name?: string;
  /** Its address, for one a source refers to. */
  url?: string;
  /** What lets the gateway fetch it, for one a source refers to. */
  ticket?: string;
  /** For a file of the operator's: its place in the panel's files. */
  local?: number;
}

/** One source's text and media, as `read` gave them. */
export interface MapoAiMediaSource {
  parts: readonly MapoAiSourcePart[];
  /** Its media, each with the reference its parts mark it with. */
  media?: readonly MapoAiMediaCandidate[];
  /** A file of the operator's that is a medium: no text, itself a candidate. */
  local?: { id: number; name: string; kind: MapoAiMediaKind };
}

/** The sources of a call joined: their parts, and one list of media. */
export interface MapoAiJoinedSources {
  /** The parts, in order, each medium's mark under its reference in the call. */
  parts: MapoAiSourcePart[];
  /** The media, each once, in the order the sources show them, at most {@link MAPO_AI_MAX_RUN_MEDIA}. */
  media: MapoAiSourceMedium[];
  /** Media past the limit, left out with their marks. */
  leftOut: number;
}

/** Characters of a medium's file name that are kept. */
const MAX_NAME = 100;

/** A medium's mark with its reference, for renumbering. */
const MARK = /!\[([^\]\n]{0,300})\]\((M[1-9]\d{0,3})\)/g;

/**
 * The name of a medium's file, from its address: the last part of its
 * path, decoded, at most 100 characters; `undefined` for an address that
 * has none.
 */
export function mapoAiMediumName(address: string): string | undefined {
  let path: string;
  try {
    path = new URL(address).pathname;
  } catch {
    return undefined;
  }
  const last = path.split("/").filter(Boolean).at(-1) ?? "";
  let name = last;
  try {
    name = decodeURIComponent(last);
  } catch {
    // A name written with a broken escape stays as it is written.
  }
  const trimmed = name.trim().slice(0, MAX_NAME);
  return trimmed || undefined;
}

/**
 * The sources of a call as one: each medium once (the same address in two
 * sources is one medium, with the alternative text and the caption of the
 * first that gives them), numbered from `M1` in the order the sources show
 * them, and the marks of every part under the new references. Past `max`
 * the rest are left out, with their marks. An operator's file that is a
 * medium is one too, after the media of the sources before it.
 */
export function joinMapoAiSources(
  sources: readonly MapoAiMediaSource[],
  max = MAPO_AI_MAX_RUN_MEDIA,
): MapoAiJoinedSources {
  const media: MapoAiSourceMedium[] = [];
  const byUrl = new Map<string, MapoAiSourceMedium>();
  let leftOut = 0;
  const parts: MapoAiSourcePart[] = [];

  const add = (medium: Omit<MapoAiSourceMedium, "ref">) => {
    if (media.length >= max) {
      leftOut += 1;
      return undefined;
    }
    const joined: MapoAiSourceMedium = {
      ...medium,
      ref: `M${media.length + 1}`,
    };
    media.push(joined);
    return joined;
  };

  for (const source of sources) {
    // This source's references, and what each becomes in the call.
    const renamed = new Map<string, string | undefined>();
    for (const candidate of source.media ?? []) {
      const known = byUrl.get(candidate.url);
      if (known) {
        // The first source that names it keeps it; a text the first gives
        // none of comes from a later one.
        if (known.alt === undefined && candidate.alt) known.alt = candidate.alt;
        if (known.caption === undefined && candidate.caption)
          known.caption = candidate.caption;
        renamed.set(candidate.ref, known.ref);
        continue;
      }
      const name = mapoAiMediumName(candidate.url);
      const joined = add({
        kind: candidate.kind,
        ...(candidate.alt ? { alt: candidate.alt } : {}),
        ...(candidate.caption ? { caption: candidate.caption } : {}),
        ...(candidate.part ? { part: candidate.part } : {}),
        ...(name ? { name } : {}),
        url: candidate.url,
        ticket: candidate.ticket,
      });
      if (joined) byUrl.set(candidate.url, joined);
      renamed.set(candidate.ref, joined?.ref);
    }
    for (const part of source.parts) {
      parts.push({ ...part, text: renumbered(part.text, renamed) });
    }
    if (source.local) {
      add({
        kind: source.local.kind,
        name: source.local.name.slice(0, MAX_NAME),
        local: source.local.id,
      });
    }
  }
  return { parts, media, leftOut };
}

/**
 * A text with each mark under the reference its medium has in the call;
 * the mark of a medium left out, or of one the source does not give, goes.
 */
function renumbered(
  text: string,
  renamed: ReadonlyMap<string, string | undefined>,
): string {
  // A mark whose medium is not in the call names nothing: it goes first,
  // then every other is renamed in one pass, so no two swap.
  const kept = withoutMediaMarks(text, (ref) => !!renamed.get(ref));
  return kept.replace(MARK, (mark, alt: string, ref: string) => {
    const next = renamed.get(ref);
    return next ? `![${alt}](${next})` : mark;
  });
}

/**
 * The kind of a medium by its file's name, as the media of a text are told
 * by their address: `undefined` for a name without the extension of one.
 */
export function mapoAiMediaKindOfName(
  name: string,
): MapoAiMediaKind | undefined {
  const extension = /\.([a-z0-9]{1,5})$/i.exec(name.trim())?.[1]?.toLowerCase();
  if (!extension) return undefined;
  const kinds = Object.keys(MAPO_AI_MEDIA_EXTENSIONS) as MapoAiMediaKind[];
  return kinds.find((kind) =>
    MAPO_AI_MEDIA_EXTENSIONS[kind].includes(extension),
  );
}

/** What `run` is told of the media of a call: never an address, a ticket or a file. */
export function mapoAiRunMedia(
  media: readonly MapoAiSourceMedium[],
): MapoAiRunMedium[] {
  return media.map((medium) => ({
    ref: medium.ref,
    kind: medium.kind,
    ...(medium.alt ? { alt: medium.alt } : {}),
    ...(medium.caption ? { caption: medium.caption } : {}),
    ...(medium.part ? { part: medium.part } : {}),
    ...(medium.name ? { name: medium.name } : {}),
  }));
}

/**
 * The title of a medium uploaded into the library: the source's caption,
 * else its alternative text, else its file's name without the extension.
 * Always the source's words, never the AI's.
 */
export function mapoAiMediumTitle(medium: MapoAiSourceMedium): string {
  const caption = medium.caption?.trim();
  if (caption) return mapoAiLibraryText(caption);
  const alt = medium.alt?.trim();
  if (alt) return mapoAiLibraryText(alt);
  const name = medium.name ?? "";
  const dot = name.lastIndexOf(".");
  return mapoAiLibraryText(dot > 0 ? name.slice(0, dot) : name);
}

/**
 * How many characters a library keeps of a medium's title and alternative
 * text: Camomilla's media, as Django's usual `CharField`, keep 200, and
 * refuse a longer one. A source's texts hold up to 300 (`MAPO_AI_MAX_MEDIA_TEXT`).
 */
export const MAPO_AI_LIBRARY_TEXT = 200;

/**
 * A text cut to what a library keeps, at a word where one ends near the
 * limit. Counted in characters, as Django counts a `CharField`, so a
 * character outside the basic plane (an emoji) is one, and never cut in
 * half.
 */
export function mapoAiLibraryText(text: string): string {
  const trimmed = text.trim();
  const chars = Array.from(trimmed);
  if (chars.length <= MAPO_AI_LIBRARY_TEXT) return trimmed;
  const cut = chars.slice(0, MAPO_AI_LIBRARY_TEXT - 1).join("");
  const space = cut.lastIndexOf(" ");
  const charsBefore = space < 0 ? 0 : Array.from(cut.slice(0, space)).length;
  const isNearTheEnd = charsBefore > MAPO_AI_LIBRARY_TEXT * 0.8;
  const atWord = isNearTheEnd ? cut.slice(0, space) : cut;
  return `${atWord.trimEnd()}…`;
}

/**
 * The line a medium uploaded from a source gets in its description, so a
 * later upload of the same address finds it: fixed, in any language.
 */
const SOURCE_LINE = "Source: ";

/** The description of a medium uploaded from `url`: the line that says where it came from. */
export function mapoAiMediumSource(url: string): string {
  return `${SOURCE_LINE}${url}`;
}

/**
 * Whether a description says, on a line of its own, exactly that its
 * medium came from `url`: a medium with an address that only looks like it
 * is another medium.
 */
export function holdsMapoAiMediumSource(
  description: unknown,
  url: string,
): boolean {
  if (typeof description !== "string") return false;
  const line = mapoAiMediumSource(url);
  return description.split(/\r?\n/).some((one) => one.trim() === line);
}

/** A medium of the library, as a media field holds it: what Magic Fill reads of one. */
export interface MapoAiLibraryMedium {
  id: number;
  /** Its address, which an image or a link of rich text points to. */
  file: string;
  mime_type?: string;
  title?: string;
  alt_text?: string;
  description?: string;
  [key: string]: unknown;
}

/** A medium of the library, read as outside data: one with an id and a file. */
export function readMapoAiLibraryMedium(
  value: unknown,
): MapoAiLibraryMedium | undefined {
  if (!isRecord(value)) return undefined;
  const { id, file } = value;
  const isId = typeof id === "number" && Number.isFinite(id);
  const isFile = typeof file === "string" && file !== "";
  return isId && isFile ? (value as MapoAiLibraryMedium) : undefined;
}

function escapeAttribute(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * An address with a backslash or a control character, which a browser
 * reads as a slash or drops: `/\host` would leave the site as `//host`
 * does.
 */
function isUnsafeAddress(file: string): boolean {
  return [...file].some((char) => {
    const code = char.charCodeAt(0);
    const isControl = code < 32 || code === 127;
    return isControl || char === "\\";
  });
}

/** An `http`, `https` or same-site address of the library, as an attribute can hold it; `undefined` otherwise. */
function libraryAddress(file: string): string | undefined {
  if (isUnsafeAddress(file)) return undefined;
  const isRelative = file.startsWith("/") && !file.startsWith("//");
  if (isRelative) return file;
  try {
    const url = new URL(file);
    const isWeb = url.protocol === "http:" || url.protocol === "https:";
    return isWeb ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * What a medium of the source is in rich text once it is in the library:
 * an image where the placeholder was, as the editor inserts one; any other
 * medium a link to its file, its alternative text, title or name as the
 * label.
 */
export function mapoAiMediumHtml(
  item: MapoAiLibraryMedium,
  medium: Pick<MapoAiSourceMedium, "kind" | "alt" | "name">,
): string {
  const address = libraryAddress(item.file);
  if (!address) return "";
  const alt = medium.alt?.trim() || item.alt_text?.trim() || "";
  if (medium.kind === "image") {
    return `<img src="${escapeAttribute(address)}" alt="${escapeAttribute(alt)}">`;
  }
  const label = alt || item.title?.trim() || medium.name || address;
  return `<a href="${escapeAttribute(address)}">${escapeText(label)}</a>`;
}

/**
 * Rich text with each medium's placeholder replaced: by its medium of the
 * library (`resolve` gives it), by nothing (`null`, a medium left out). `undefined`
 * while one is neither: its medium is not in the library yet.
 */
export function resolveMapoAiMediaHtml(
  html: string,
  resolve: (ref: string) => string | null | undefined,
): string | undefined {
  let isWaiting = false;
  const resolved = withMediaPlaceholders(html, (ref) => {
    const replacement = resolve(ref);
    if (replacement === undefined) isWaiting = true;
    return replacement ?? "";
  });
  return isWaiting ? undefined : resolved;
}

/** How a media field holds media: one, a list, or one with its texts. */
export type MapoAiMediaShape = "one" | "many" | "enhanced";

/** The form's media field types, and how each holds media. */
export const MAPO_AI_MEDIA_SHAPES: Readonly<Record<string, MapoAiMediaShape>> =
  {
    media: "one",
    "media-m2m": "many",
    "enhanced-media": "enhanced",
  };

/** A media field of the form, where the AI may pick a medium of the source. */
export interface MapoAiMediaFieldPlace {
  /** Its path in the answer, `*` for an item of a list: `cover`, `blocks.*.image`. */
  path: string;
  shape: MapoAiMediaShape;
  /** For a field of a templated item: the key of its template. */
  template?: string;
}

/**
 * The media fields of a form, by the path the answer names them with: the
 * record's own, and those of the items of its lists (`blocks.*.image`),
 * with their template. Not deeper: the gateway asks no medium there.
 */
export function mapoAiMediaFields(
  descriptors: readonly unknown[],
): MapoAiMediaFieldPlace[] {
  const found: MapoAiMediaFieldPlace[] = [];
  for (const descriptor of descriptors) {
    if (!isRecord(descriptor)) continue;
    const { key, type } = descriptor;
    if (typeof key !== "string" || key === "") continue;
    const shape = typeof type === "string" ? shapeOf(type) : undefined;
    if (shape) found.push({ path: key, shape });
    if (type !== "repeater") continue;
    for (const [items, template] of itemFieldsOf(descriptor)) {
      for (const item of items) {
        if (!isRecord(item)) continue;
        const itemKey = item.key;
        const itemType = item.type;
        if (typeof itemKey !== "string" || itemKey === "") continue;
        const itemShape =
          typeof itemType === "string" ? shapeOf(itemType) : undefined;
        if (!itemShape) continue;
        found.push({
          path: `${key}.*.${itemKey}`,
          shape: itemShape,
          ...(template !== undefined ? { template } : {}),
        });
      }
    }
  }
  return found;
}

function shapeOf(type: string): MapoAiMediaShape | undefined {
  return Object.hasOwn(MAPO_AI_MEDIA_SHAPES, type)
    ? MAPO_AI_MEDIA_SHAPES[type]
    : undefined;
}

/** The references a media field's value names: one, or a list of them; each once. */
export function mapoAiMediaRefsOf(value: unknown): string[] {
  const values: readonly unknown[] = Array.isArray(value) ? value : [value];
  const refs = values.filter(
    (one): one is string =>
      typeof one === "string" && MAPO_AI_MEDIA_REF.test(one),
  );
  return [...new Set(refs)];
}

/** A value of the media library a field holds: what the marks call it. */
export function mapoAiLibraryLabel(value: unknown): string | undefined {
  const item = isRecord(value) && isRecord(value.media) ? value.media : value;
  const medium = readMapoAiLibraryMedium(item);
  if (!medium) return undefined;
  const title = medium.title?.trim();
  return title || medium.file.split("/").filter(Boolean).at(-1) || undefined;
}

/**
 * The value a media field takes for the media of the library the operator
 * picked: the medium itself (`one`); a list with them after those the
 * field holds, each once (`many`); the medium with the source's
 * alternative text and caption (`enhanced`, which the operator can change).
 * `undefined` when there is nothing to write: no medium, or every one of a
 * list held already.
 */
export function mapoAiMediaFieldValue(
  shape: MapoAiMediaShape,
  picked: readonly {
    item: MapoAiLibraryMedium;
    medium: Pick<MapoAiSourceMedium, "alt" | "caption">;
  }[],
  current: unknown,
): unknown {
  const [first] = picked;
  if (shape === "one") return first ? first.item : undefined;
  if (shape === "enhanced") {
    if (!first) return undefined;
    return {
      media: first.item,
      alt: first.medium.alt ?? first.item.alt_text ?? "",
      caption: first.medium.caption ?? "",
    };
  }
  const own = Array.isArray(current) ? current : [];
  const held = new Set(
    own.map((entry: unknown) => (isRecord(entry) ? entry.id : entry)),
  );
  const added: MapoAiLibraryMedium[] = [];
  for (const { item } of picked) {
    if (held.has(item.id)) continue;
    held.add(item.id);
    added.push(item);
  }
  return added.length ? [...own, ...added] : undefined;
}

/** A medium uploaded in the session, as the session keeps it. */
export interface MapoAiUploadedMedium {
  /** The library's id. */
  id: number;
  /** Its title, for the list of the cleaning. */
  title: string;
  /** Its file in the library. */
  file: string;
  /** The address it came from; none for an operator's file. */
  url?: string;
  /** The SHA-256 of the file uploaded, in hex: the same bytes are one medium. */
  hash?: string;
  /** The record was saved since: the medium is the record's now, never removed. */
  saved: boolean;
}

/** What a session keeps of its media, in a draft: never a file. */
export interface MapoAiMediaSession {
  /** The media of each answer of the session, by its round. */
  rounds: Record<string, MapoAiSourceMedium[]>;
  /** The media uploaded in the session. */
  uploaded: MapoAiUploadedMedium[];
  /** The folder the session uploads into: `null` is the root. */
  folder?: { id: number | null; name?: string };
}

const MAX_ROUNDS = 100;
const MAX_UPLOADED = 500;
const MAX_TEXT = 2048;

function textOf(value: unknown, max = MAX_TEXT): string | undefined {
  return typeof value === "string" && value !== ""
    ? value.slice(0, max)
    : undefined;
}

function sourceMediumOf(value: unknown): MapoAiSourceMedium | undefined {
  if (!isRecord(value)) return undefined;
  const { ref, kind, local } = value;
  const isRef = typeof ref === "string" && MAPO_AI_MEDIA_REF.test(ref);
  const isKind = typeof kind === "string" && isMediaKind(kind);
  if (!isRef || !isKind) return undefined;
  const url = textOf(value.url);
  const isWeb = url !== undefined && /^https?:\/\//i.test(url);
  const isLocal = typeof local === "number" && Number.isInteger(local);
  const fields = (["alt", "caption", "part", "name"] as const).flatMap(
    (name) => {
      const text = textOf(value[name], MAPO_AI_MAX_MEDIA_TEXT);
      return text ? [[name, text] as const] : [];
    },
  );
  const ticket = textOf(value.ticket, 8192);
  return {
    ref,
    kind,
    ...Object.fromEntries(fields),
    ...(isWeb ? { url } : {}),
    ...(isWeb && ticket ? { ticket } : {}),
    ...(isLocal ? { local } : {}),
  };
}

function uploadedOf(value: unknown): MapoAiUploadedMedium | undefined {
  if (!isRecord(value)) return undefined;
  const { id, saved } = value;
  const file = textOf(value.file);
  const isId = typeof id === "number" && Number.isFinite(id);
  if (!isId || !file) return undefined;
  const url = textOf(value.url);
  const hash = textOf(value.hash, 64);
  return {
    id,
    title: textOf(value.title, MAPO_AI_MAX_MEDIA_TEXT) ?? "",
    file,
    ...(url ? { url } : {}),
    ...(hash ? { hash } : {}),
    saved: saved === true,
  };
}

/**
 * What a draft kept of a session's media, read as outside data: the media
 * of each round, those uploaded, the folder. What cannot be read is left
 * out; `undefined` for anything that is not such a record.
 */
export function readMapoAiMediaSession(
  value: unknown,
): MapoAiMediaSession | undefined {
  if (!isRecord(value)) return undefined;
  const rounds: Record<string, MapoAiSourceMedium[]> = {};
  const given = isRecord(value.rounds) ? value.rounds : {};
  for (const [round, list] of Object.entries(given).slice(0, MAX_ROUNDS)) {
    const isRound = /^[1-9]\d{0,5}$/.test(round);
    if (!isRound || !Array.isArray(list)) continue;
    const media = list
      .slice(0, MAPO_AI_MAX_RUN_MEDIA)
      .map(sourceMediumOf)
      .filter((medium): medium is MapoAiSourceMedium => !!medium);
    rounds[round] = media;
  }
  const uploaded = Array.isArray(value.uploaded)
    ? value.uploaded
        .slice(0, MAX_UPLOADED)
        .map(uploadedOf)
        .filter((one): one is MapoAiUploadedMedium => !!one)
    : [];
  const folder = isRecord(value.folder) ? value.folder : undefined;
  const folderId = folder?.id;
  const isFolder =
    folderId === null ||
    (typeof folderId === "number" && Number.isInteger(folderId));
  const name = textOf(folder?.name, 200);
  return {
    rounds,
    uploaded,
    ...(folder && isFolder
      ? { folder: { id: folderId, ...(name ? { name } : {}) } }
      : {}),
  };
}
