/**
 * In-memory media store for the example-e2e app.
 * Emulates the Camomilla media-folders explorer contract:
 *   - list (root) and detail (folder) both return { media, folders, parent_folder }
 *   - single media CRUD lives under the media endpoint
 *   - the metadata is translated, and written the way Camomilla writes it
 *     (see `applyMediaWrite`)
 */

/** Languages the media metadata is translated into; the first is the default. */
const MEDIA_LANGUAGES = ["it", "en"];
const DEFAULT_LANGUAGE = "it";
const TRANSLATABLE_FIELDS = ["title", "alt_text", "description"] as const;

type TranslatableField = (typeof TRANSLATABLE_FIELDS)[number];
type MockMetadata = Record<TranslatableField, string>;

/** `lang_info` of the media endpoint's OPTIONS, shaped like Camomilla's. */
export const mediaLangInfo = {
  translatable: true,
  languages: MEDIA_LANGUAGES,
  site_languages: MEDIA_LANGUAGES,
  default: DEFAULT_LANGUAGE,
  active: DEFAULT_LANGUAGE,
  translatable_fields: [...TRANSLATABLE_FIELDS],
};

export interface MockMediaItem extends MockMetadata {
  id: number;
  file: string;
  mime_type: string;
  size: number;
  created: string;
  modified: string;
  folder: number | null;
  name?: string;
  /** Per-language metadata; the plain fields mirror the default language. */
  translations: Record<string, MockMetadata>;
}

export interface MockFolder {
  id: number;
  name: string;
  parent: number | null;
  path: string;
}

let mediaIdSeq = 100;
let folderIdSeq = 10;

export const mockFolders: MockFolder[] = [
  { id: 1, name: "Website images", parent: null, path: "website-images" },
  { id: 2, name: "Videos", parent: null, path: "videos" },
  { id: 3, name: "Documents", parent: null, path: "documents" },
  {
    id: 4,
    name: "Hero banners",
    parent: 1,
    path: "website-images/hero-banners",
  },
];

const DEMO_IMAGES = [
  {
    url: "https://picsum.photos/seed/mapo1/400/300",
    mime: "image/jpeg",
    size: 45120,
  },
  {
    url: "https://picsum.photos/seed/mapo2/600/400",
    mime: "image/jpeg",
    size: 78340,
  },
  {
    url: "https://picsum.photos/seed/mapo3/800/600",
    mime: "image/jpeg",
    size: 124500,
  },
  {
    url: "https://picsum.photos/seed/mapo4/300/400",
    mime: "image/jpeg",
    size: 38000,
  },
  {
    url: "https://picsum.photos/seed/mapo5/500/500",
    mime: "image/jpeg",
    size: 65200,
  },
  {
    url: "https://picsum.photos/seed/mapo6/900/600",
    mime: "image/jpeg",
    size: 156000,
  },
  {
    url: "https://picsum.photos/seed/mapo7/400/600",
    mime: "image/jpeg",
    size: 89000,
  },
  {
    url: "https://picsum.photos/seed/mapo8/700/400",
    mime: "image/jpeg",
    size: 110000,
  },
  {
    url: "https://picsum.photos/seed/mapo9/500/300",
    mime: "image/jpeg",
    size: 55000,
  },
  {
    url: "https://picsum.photos/seed/mapo10/600/600",
    mime: "image/jpeg",
    size: 93000,
  },
  {
    url: "https://picsum.photos/seed/mapo11/300/300",
    mime: "image/png",
    size: 42000,
  },
  {
    url: "https://picsum.photos/seed/mapo12/800/400",
    mime: "image/jpeg",
    size: 135000,
  },
];

export const mockMediaItems: MockMediaItem[] = DEMO_IMAGES.map((img, i) => {
  const translations = {
    it: {
      title: `Immagine ${i + 1}`,
      alt_text: `Descrizione alternativa dell'immagine ${i + 1}`,
      description: "",
    },
    en: {
      title: `Image ${i + 1}`,
      alt_text: `Alternative description for image ${i + 1}`,
      description: "",
    },
  };
  return {
    id: i + 1,
    file: img.url,
    mime_type: img.mime,
    ...translations[DEFAULT_LANGUAGE],
    translations,
    size: img.size,
    created: new Date(Date.now() - i * 86400000).toISOString(),
    modified: new Date(Date.now() - i * 43200000).toISOString(),
    folder: i < 4 ? 1 : i < 6 ? 4 : null,
  };
});

const emptyMetadata = (): MockMetadata => ({
  title: "",
  alt_text: "",
  description: "",
});

// Keys a media write never sets directly: the id, the plain translatable
// fields (see `applyMediaWrite`), the file (uploads and replacements set it)
// and the file-replacement flags of the default and the Camomilla adapters.
const NOT_WRITABLE = new Set<string>([
  "id",
  ...TRANSLATABLE_FIELDS,
  "translations",
  "file",
  "maintain_url",
  "same_url",
]);

/**
 * Apply a write the way Camomilla applies it to a translated model: the plain
 * translatable fields are ignored (Camomilla drops them, so a client must send
 * `translations`), `translations` is merged language by language and field by
 * field, and the plain fields mirror the default language again. Every other
 * field is taken as it is.
 */
function applyMediaWrite(item: MockMediaItem, data: Record<string, unknown>) {
  for (const [key, value] of Object.entries(data)) {
    if (NOT_WRITABLE.has(key)) continue;
    (item as unknown as Record<string, unknown>)[key] = value;
  }

  const incoming = (data.translations ?? {}) as Record<
    string,
    Partial<Record<string, unknown>>
  >;
  for (const lang of MEDIA_LANGUAGES) {
    const values = incoming[lang];
    if (!values) continue;
    const target = (item.translations[lang] ??= emptyMetadata());
    for (const field of TRANSLATABLE_FIELDS) {
      const value = values[field];
      if (typeof value === "string") target[field] = value;
    }
  }

  const mirrored = item.translations[DEFAULT_LANGUAGE] ?? emptyMetadata();
  for (const field of TRANSLATABLE_FIELDS) item[field] = mirrored[field];
}

// Camomilla's Media model: title and alt text are CharField(max_length=200).
const MAX_LENGTH: Partial<Record<TranslatableField, number>> = {
  title: 200,
  alt_text: 200,
};

/**
 * Field errors of a write, as a DRF body keyed like Camomilla reports
 * translated fields (`title_it`), or `null` when the write is valid.
 */
export function validateMediaWrite(
  data: Record<string, unknown>,
): Record<string, string[]> | null {
  const errors: Record<string, string[]> = {};
  const incoming = (data.translations ?? {}) as Record<
    string,
    Partial<Record<string, unknown>>
  >;
  for (const [lang, values] of Object.entries(incoming)) {
    for (const [field, max] of Object.entries(MAX_LENGTH)) {
      const value = values?.[field];
      const isText = typeof value === "string";
      if (!isText || value.length <= max) continue;
      errors[`${field}_${lang}`] = [
        `Ensure this field has no more than ${max} characters.`,
      ];
    }
  }
  return Object.keys(errors).length ? errors : null;
}

/** The file part of a multipart write: what the mock keeps of an upload. */
export interface UploadedFile {
  name: string;
  type: string;
  size: number;
  /** Its bytes, which `/media-files/<id>/<name>` serves. */
  bytes: Uint8Array;
}

/** The bytes of the files uploaded since the server started, by medium. */
const uploadedFiles = new Map<number, UploadedFile>();

/** The file uploaded for a medium, while the server runs. */
export function uploadedFileOf(id: number): UploadedFile | undefined {
  return uploadedFiles.get(id);
}

/**
 * The body of a media write, as JSON or as Mapo's multipart envelope: the
 * payload as JSON in the `data` part, the files in parts named by their path.
 */
export async function readMediaWrite(
  event: Parameters<typeof readBody>[0],
): Promise<{ data: Record<string, unknown>; file?: UploadedFile }> {
  const contentType = getRequestHeader(event, "content-type") ?? "";
  const isMultipart = contentType.includes("multipart/form-data");
  if (!isMultipart) {
    const body = await readBody(event).catch(() => ({}));
    return { data: (body ?? {}) as Record<string, unknown> };
  }

  const parts = (await readMultipartFormData(event)) ?? [];
  const envelope = parts.find((part) => part.name === "data");
  const data = envelope ? envelopeData(envelope.data) : {};
  const upload = parts.find((part) => part.name === "file");
  if (!upload) return { data };
  const file: UploadedFile = {
    name: upload.filename ?? "upload",
    type: upload.type ?? "application/octet-stream",
    size: upload.data.length,
    bytes: new Uint8Array(upload.data),
  };
  return { data, file };
}

/**
 * The JSON of the envelope's `data` part, an object or `{}`. One that does
 * not parse is the client's error, a 400 as DRF's parser answers it, never
 * a 500.
 */
function envelopeData(bytes: Buffer): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw createError({
      statusCode: 400,
      data: { detail: "JSON parse error: the data part is not JSON." },
    });
  }
  return isObject(parsed) ? parsed : {};
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Extract a mime filter from either the canonical `mime` param (default adapter)
 * or the Camomilla `fltr=mime_type=<value>` param (Camomilla adapter).
 */
export function parseMimeFilter(query: Record<string, unknown>): string | null {
  if (query.mime) return String(query.mime);
  const fltr = query.fltr ? String(query.fltr) : "";
  const match = fltr.match(/mime_type=([^&]+)/);
  return match?.[1] ?? null;
}

/**
 * Build the explorer payload for a given folder (or root when `folder` is null).
 * Returns the canonical `{ media, folders, parent_folder }` shape.
 */
export function getExplorer(opts: {
  page?: number;
  pageSize?: number;
  folder?: number | null;
  search?: string;
  mime?: string | null;
  /** The whole library, every folder, as `findMedia()` of uikit asks (`all`). */
  all?: boolean;
}) {
  const { page = 1, pageSize = 20, folder = null, search, mime } = opts;

  let items = opts.all
    ? [...mockMediaItems]
    : mockMediaItems.filter((m) => m.folder === folder);

  // The search reads the title, the alternative text, the description and
  // the file's name, so Magic Fill finds a medium it uploaded from the same
  // address (its name, then the line `Source: <address>`).
  if (search) {
    const q = search.toLowerCase();
    items = items.filter((m) =>
      [m.title, m.alt_text, m.description, m.name ?? "", m.file].some((text) =>
        text.toLowerCase().includes(q),
      ),
    );
  }
  if (mime) {
    const pattern = mime.endsWith("/*") ? mime.replace("/*", "/") : mime;
    items = items.filter((m) => m.mime_type.startsWith(pattern));
  }

  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const paginatedItems = items.slice(start, start + pageSize);

  const parentFolder =
    folder != null ? (mockFolders.find((f) => f.id === folder) ?? null) : null;
  const currentFolders = mockFolders.filter((f) => f.parent === folder);

  return {
    media: { items: paginatedItems, paginator: { page, pages } },
    folders: currentFolders,
    parent_folder: parentFolder,
  };
}

// A write without a file is shown with a placeholder image; an upload keeps
// its bytes in memory, served at /media-files/<id>/<name> while the server
// runs (server/routes/media-files).
const placeholderUrl = () => `https://picsum.photos/seed/${Date.now()}/400/300`;

export function addMediaItem(
  data: Record<string, unknown>,
  file?: UploadedFile,
): MockMediaItem {
  const now = new Date().toISOString();
  const item: MockMediaItem = {
    id: ++mediaIdSeq,
    file: placeholderUrl(),
    mime_type: file?.type ?? "image/jpeg",
    ...emptyMetadata(),
    translations: {},
    size: file?.size ?? Math.floor(Math.random() * 100000) + 20000,
    created: now,
    modified: now,
    folder: null,
  };
  applyMediaWrite(item, data);
  item.folder = data.folder ? parseInt(String(data.folder), 10) : null;
  if (file) {
    uploadedFiles.set(item.id, file);
    item.name = file.name;
    item.file = `/media-files/${item.id}/${encodeURIComponent(file.name)}`;
  }
  mockMediaItems.push(item);
  return item;
}

export function updateMediaItem(
  id: number,
  data: Record<string, unknown>,
  file?: UploadedFile,
): MockMediaItem | null {
  const existing = mockMediaItems.find((m) => m.id === id);
  if (!existing) return null;
  applyMediaWrite(existing, data);
  if (file) {
    // A replacement keeps the URL only when asked to (`maintain_url` from the
    // default adapter, `same_url` from Camomilla's), like the real backends.
    const keepUrl = Boolean(data.maintain_url ?? data.same_url);
    uploadedFiles.set(existing.id, file);
    existing.name = file.name;
    if (!keepUrl) {
      existing.file = `/media-files/${existing.id}/${encodeURIComponent(file.name)}`;
    }
    existing.mime_type = file.type;
    existing.size = file.size;
  }
  existing.modified = new Date().toISOString();
  return existing;
}

export function deleteMediaItem(id: number): boolean {
  const idx = mockMediaItems.findIndex((m) => m.id === id);
  if (idx === -1) return false;
  mockMediaItems.splice(idx, 1);
  uploadedFiles.delete(id);
  return true;
}

// A folder's path is its parent's path and its own slug, as in Camomilla.
function folderPathOf(folder: MockFolder): string {
  const slug = folder.name.toLowerCase().replace(/\s+/g, "-");
  const parent = mockFolders.find((f) => f.id === folder.parent);
  return parent ? `${parent.path}/${slug}` : slug;
}

// Recomputes the path of `folder` and of everything under it.
function refreshFolderPaths(folder: MockFolder): void {
  folder.path = folderPathOf(folder);
  for (const child of mockFolders.filter((f) => f.parent === folder.id)) {
    refreshFolderPaths(child);
  }
}

export function addFolder(data: Partial<MockFolder>): MockFolder {
  const folder: MockFolder = {
    id: ++folderIdSeq,
    name: data.name ?? "New folder",
    parent: data.parent ?? null,
    path: "",
  };
  folder.path = folderPathOf(folder);
  mockFolders.push(folder);
  return folder;
}

/**
 * Why a write to folder `id` must be refused, or null. The new parent must
 * exist and must not be the folder itself or one of its subfolders: a real
 * backend has to refuse that move (Camomilla does not, and recurses).
 */
export function folderWriteError(
  id: number,
  data: Partial<MockFolder>,
): string | null {
  // An unknown folder is the handler's 404, as DRF looks it up first.
  const exists = mockFolders.some((f) => f.id === id);
  if (!exists) return null;
  if (data.parent == null) return null;
  const parentId = Number(data.parent);
  const parentExists = mockFolders.some((f) => f.id === parentId);
  if (!parentExists) return "The parent folder does not exist.";
  // Walk up from the new parent: meeting the folder means a cycle.
  let current: number | null = parentId;
  while (current != null) {
    if (current === id) {
      return "A folder cannot go inside itself or one of its subfolders.";
    }
    const above: MockFolder | undefined = mockFolders.find(
      (f) => f.id === current,
    );
    current = above?.parent ?? null;
  }
  return null;
}

/** Renames or moves a folder: only `name` and `parent` are written. */
export function updateFolder(
  id: number,
  data: Partial<MockFolder>,
): MockFolder | null {
  const existing = mockFolders.find((f) => f.id === id);
  if (!existing) return null;
  if (data.name !== undefined) existing.name = data.name;
  if (data.parent !== undefined) {
    existing.parent = data.parent == null ? null : Number(data.parent);
  }
  refreshFolderPaths(existing);
  return existing;
}

export function removeFolder(id: number): boolean {
  const idx = mockFolders.findIndex((f) => f.id === id);
  if (idx === -1) return false;
  mockFolders.splice(idx, 1);
  return true;
}
