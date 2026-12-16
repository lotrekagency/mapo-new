import type { H3Event } from "h3";
import {
  createError,
  getRequestHeader,
  readBody,
  readMultipartFormData,
} from "h3";
import { requireUser } from "./session";

// The media library of the example, as uikit's media manager talks to it
// with its default adapter (mapo.uikit.media): the explorer of a folder at
// /api/media-folders/, the media at /api/media/, a write as Mapo's multipart
// envelope (the payload as JSON in `data`, the file in `file`). Magic Fill
// uploads a source's media here, finds them again by their file's name and
// the line `Source: <address>` of their description, and deletes those an
// operator does not keep. In memory: an upload keeps its bytes, served at
// /media-files/<id>/<name> (server/routes/media-files), until the server
// restarts.

/** A medium of the library, as the media manager reads it. */
export interface Medium {
  id: number;
  /** Its address: /media-files/<id>/<name> for an upload. */
  file: string;
  /** The name of the file uploaded. */
  name: string;
  mime_type: string;
  size: number;
  title: string;
  alt_text: string;
  description: string;
  folder: number | null;
  created: string;
  modified: string;
}

/** A folder of the library. */
export interface Folder {
  id: number;
  name: string;
  parent: number | null;
  path: string;
}

interface Upload {
  name: string;
  type: string;
  bytes: Uint8Array;
}

/**
 * The folders to start from. `mapo.ai.mediaFolder` (nuxt.config.ts) names
 * "From the AI", where Magic Fill uploads at first; "Events" and its
 * "Posters" give the operator another to pick for a session.
 */
const folders: Folder[] = [
  { id: 1, name: "From the AI", parent: null, path: "from-the-ai" },
  { id: 2, name: "Events", parent: null, path: "events" },
  { id: 3, name: "Posters", parent: 2, path: "events/posters" },
];
let nextFolderId = 4;

const media: Medium[] = [];
const uploads = new Map<number, Upload>();
let nextMediumId = 1;

/** Title and alternative text: 200 characters, as Camomilla's media keep. */
const MAX_TEXT = 200;
const PAGE_SIZE = 20;

/**
 * The signed-in user may `action` media: a superuser always may. The
 * accounts' permissions are in server/utils/session.ts: `editor` does
 * everything, `writer` adds and never deletes, `intern` only looks.
 */
export function requireMediaPermission(
  event: H3Event,
  action: "view" | "add" | "change" | "delete",
): void {
  const user = requireUser(event);
  const codename = `${action}_media`;
  if (user.is_superuser || user.all_permissions.includes(codename)) return;
  throw createError({
    statusCode: 403,
    data: { detail: "You do not have permission to perform this action." },
  });
}

/** The query of an explorer: a page, a search, a type, the whole library (`all`). */
export interface ExplorerQuery {
  page?: unknown;
  search?: unknown;
  mime?: unknown;
  all?: unknown;
}

/**
 * The explorer of a folder, or of the root, as uikit's default adapter reads
 * it: `{ media: { items, paginator }, folders, parent_folder }`. `all=true`
 * searches every folder, as uikit's `findMedia()` asks; the search reads the
 * title, the alternative text, the description and the file's name.
 */
export function explorer(folder: number | null, query: ExplorerQuery) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1);
  const search =
    typeof query.search === "string" ? query.search.toLowerCase() : "";
  const mime = typeof query.mime === "string" ? query.mime : "";
  const isAll = query.all === "true";
  if (folder !== null && !folders.some((one) => one.id === folder)) {
    throw createError({ statusCode: 404, data: { detail: "Not found." } });
  }
  let items = isAll ? [...media] : media.filter((one) => one.folder === folder);
  if (search) {
    items = items.filter((one) =>
      [one.title, one.alt_text, one.description, one.name].some((text) =>
        text.toLowerCase().includes(search),
      ),
    );
  }
  if (mime) {
    const prefix = mime.endsWith("/*") ? mime.slice(0, -1) : mime;
    items = items.filter((one) => one.mime_type.startsWith(prefix));
  }
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  return {
    media: {
      items: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      paginator: { page, pages },
    },
    folders: folders.filter((one) => one.parent === folder),
    parent_folder: folders.find((one) => one.id === folder) ?? null,
  };
}

/** The body of a media write: JSON, or Mapo's multipart envelope with its file. */
export async function readMediaWrite(
  event: H3Event,
): Promise<{ data: Record<string, unknown>; upload?: Upload }> {
  const type = getRequestHeader(event, "content-type") ?? "";
  if (!type.includes("multipart/form-data")) {
    const body: unknown = await readBody(event).catch(() => ({}));
    return { data: isRecord(body) ? body : {} };
  }
  const parts = (await readMultipartFormData(event)) ?? [];
  const envelope = parts.find((part) => part.name === "data");
  const parsed: unknown = envelope ? envelopeData(envelope.data) : {};
  const data = isRecord(parsed) ? parsed : {};
  const file = parts.find((part) => part.name === "file");
  if (!file) return { data };
  return {
    data,
    upload: {
      name: file.filename ?? "upload",
      type: file.type ?? "application/octet-stream",
      bytes: new Uint8Array(file.data),
    },
  };
}

/** The errors of a write, by field as DRF answers them, or `null`. */
export function mediaWriteErrors(
  data: Record<string, unknown>,
): Record<string, string[]> | null {
  const errors: Record<string, string[]> = {};
  for (const field of ["title", "alt_text"] as const) {
    const value = data[field];
    if (typeof value === "string" && value.length > MAX_TEXT) {
      errors[field] = [
        `Ensure this field has no more than ${MAX_TEXT} characters.`,
      ];
    }
  }
  const folder = data.folder;
  const isFolder =
    folder === undefined ||
    folder === null ||
    folders.some((one) => one.id === Number(folder));
  if (!isFolder) errors.folder = ["The folder does not exist."];
  return Object.keys(errors).length ? errors : null;
}

/** A new medium from an upload. */
export function addMedium(
  data: Record<string, unknown>,
  upload: Upload,
): Medium {
  const now = new Date().toISOString();
  const id = nextMediumId++;
  const medium: Medium = {
    id,
    file: fileAddress(id, upload.name),
    name: upload.name,
    mime_type: upload.type,
    size: upload.bytes.length,
    title: "",
    alt_text: "",
    description: "",
    folder: null,
    created: now,
    modified: now,
  };
  writeMetadata(medium, data);
  uploads.set(id, upload);
  media.push(medium);
  return medium;
}

export function getMedium(id: number): Medium {
  const medium = media.find((one) => one.id === id);
  if (!medium) {
    throw createError({ statusCode: 404, data: { detail: "Not found." } });
  }
  return medium;
}

/** A change of a medium's texts or folder, or a new file in its place. */
export function updateMedium(
  id: number,
  data: Record<string, unknown>,
  upload?: Upload,
): Medium {
  const medium = getMedium(id);
  writeMetadata(medium, data);
  if (upload) {
    uploads.set(id, upload);
    medium.name = upload.name;
    medium.mime_type = upload.type;
    medium.size = upload.bytes.length;
    medium.file = fileAddress(id, upload.name);
  }
  medium.modified = new Date().toISOString();
  return medium;
}

export function deleteMedium(id: number): void {
  getMedium(id);
  media.splice(
    media.findIndex((one) => one.id === id),
    1,
  );
  uploads.delete(id);
}

/** The bytes of a medium's file, while the server runs. */
export function fileOf(id: number): Upload | undefined {
  return uploads.get(id);
}

export function addFolder(data: Record<string, unknown>): Folder {
  const parent = data.parent == null ? null : Number(data.parent);
  const folder: Folder = {
    id: nextFolderId++,
    name: typeof data.name === "string" && data.name ? data.name : "New folder",
    parent: folders.some((one) => one.id === parent) ? parent : null,
    path: "",
  };
  folder.path = pathOf(folder);
  folders.push(folder);
  return folder;
}

/** Renames or moves a folder; never inside itself or one of its subfolders. */
export function updateFolder(
  id: number,
  data: Record<string, unknown>,
): Folder {
  const folder = folders.find((one) => one.id === id);
  if (!folder) {
    throw createError({ statusCode: 404, data: { detail: "Not found." } });
  }
  if (typeof data.name === "string" && data.name) folder.name = data.name;
  if (data.parent !== undefined) {
    const parent = data.parent === null ? null : Number(data.parent);
    if (parent !== null && isInside(parent, id)) {
      throw createError({
        statusCode: 400,
        data: { parent: ["A folder cannot go inside itself."] },
      });
    }
    folder.parent = parent;
  }
  for (const one of folders) one.path = pathOf(one);
  return folder;
}

/** Deletes a folder: its media go to the root, its folders up a level. */
export function deleteFolder(id: number): void {
  const at = folders.findIndex((one) => one.id === id);
  if (at === -1) {
    throw createError({ statusCode: 404, data: { detail: "Not found." } });
  }
  const [folder] = folders.splice(at, 1);
  for (const one of media) if (one.folder === id) one.folder = null;
  for (const one of folders) {
    if (one.parent === id) one.parent = folder?.parent ?? null;
  }
  for (const one of folders) one.path = pathOf(one);
}

/** What a media field's value reads as: a medium, a list, or an error to answer. */
export type MediaFieldRead<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

/**
 * A `media` field's value, as the record keeps it: the medium of the
 * library it names by its `id`, as it is now, or `null`.
 */
export function readMediumField(value: unknown): MediaFieldRead<Medium | null> {
  if (value === null || value === "") return { ok: true, value: null };
  const id = isRecord(value) ? Number(value.id) : Number(value);
  const medium = media.find((one) => one.id === id);
  return medium
    ? { ok: true, value: { ...medium } }
    : { ok: false, error: "The medium does not exist." };
}

/** A `media-m2m` field's value: the media it names, each once, in order. */
export function readMediaField(value: unknown): MediaFieldRead<Medium[]> {
  if (value === null) return { ok: true, value: [] };
  if (!Array.isArray(value))
    return { ok: false, error: "Expected a list of media." };
  const read: Medium[] = [];
  for (const one of value) {
    const medium = readMediumField(one);
    if (!medium.ok) return medium;
    const isNew =
      medium.value && !read.some((held) => held.id === medium.value?.id);
    if (medium.value && isNew) read.push(medium.value);
  }
  return { ok: true, value: read };
}

/** An `enhanced-media` field's value: a medium with an alternative text and a caption of the record's own. */
export interface EnhancedMedium {
  media: Medium | null;
  alt: string;
  caption: string;
}

export function readEnhancedField(
  value: unknown,
): MediaFieldRead<EnhancedMedium | null> {
  if (value === null) return { ok: true, value: null };
  if (!isRecord(value))
    return { ok: false, error: "Expected a medium with its texts." };
  const medium = readMediumField(value.media ?? null);
  if (!medium.ok) return medium;
  const alt = typeof value.alt === "string" ? value.alt : "";
  const caption = typeof value.caption === "string" ? value.caption : "";
  return { ok: true, value: { media: medium.value, alt, caption } };
}

/** The endpoint's metadata, as DRF answers `OPTIONS`: the media are not translated. */
export function mediaMetadata() {
  return {
    name: "Media",
    renders: ["application/json"],
    parses: ["application/json", "multipart/form-data"],
    actions: {
      POST: {
        file: { type: "file upload", required: true, label: "File" },
        title: {
          type: "string",
          required: false,
          label: "Title",
          max_length: MAX_TEXT,
        },
        alt_text: {
          type: "string",
          required: false,
          label: "Alternative text",
          max_length: MAX_TEXT,
        },
        description: { type: "string", required: false, label: "Description" },
        folder: { type: "field", required: false, label: "Folder" },
      },
    },
  };
}

function writeMetadata(medium: Medium, data: Record<string, unknown>): void {
  for (const field of ["title", "alt_text", "description"] as const) {
    const value = data[field];
    if (typeof value === "string") medium[field] = value;
  }
  if (data.folder !== undefined) {
    medium.folder = data.folder === null ? null : Number(data.folder);
  }
}

function fileAddress(id: number, name: string): string {
  return `/media-files/${id}/${encodeURIComponent(name)}`;
}

function pathOf(folder: Folder): string {
  const slug = folder.name.toLowerCase().replace(/\s+/g, "-");
  const parent = folders.find((one) => one.id === folder.parent);
  return parent && parent !== folder ? `${pathOf(parent)}/${slug}` : slug;
}

/** Whether folder `id` is `ancestor` or under it. */
function isInside(id: number, ancestor: number): boolean {
  let current: number | null = id;
  while (current !== null) {
    if (current === ancestor) return true;
    const above = folders.find((one) => one.id === current);
    current = above?.parent ?? null;
  }
  return false;
}

/**
 * The JSON of the envelope's `data` part. One that does not parse is the
 * client's error, a 400 as DRF's parser answers it, never a 500.
 */
function envelopeData(bytes: Buffer): unknown {
  try {
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    throw createError({
      statusCode: 400,
      data: { detail: "JSON parse error: the data part is not JSON." },
    });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
