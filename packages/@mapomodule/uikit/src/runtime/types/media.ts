/**
 * Media **value** types are owned by `@mapomodule/form` (they are the value that
 * lands in the form model, next to their descriptors) and re-exported here so the
 * Media Manager keeps a single import surface. `uikit` already depends on `form`,
 * so this direction introduces no cycle.
 */
export type {
  MediaLink,
  MediaItem,
  EnhancedMediaValue,
} from "@mapomodule/form/types";

import type { MediaItem } from "@mapomodule/form/types";

export interface MediaFolder {
  id: number;
  name: string;
  /**
   * Id of the parent folder, `null` at the top level. The store reads a
   * parent given as an object (Camomilla's nested `updir`) by its `id`.
   */
  parent?: number | null;
  /**
   * Materialized path of the folder (e.g. "root/images/hero").
   * Camomilla returns it and the breadcrumb uses it for deduplication.
   * Falls back to `id` when absent.
   */
  path?: string;
}

export interface MediaApiResponse {
  media: {
    items: MediaItem[];
    paginator: { page: number; pages: number };
  };
  folders: MediaFolder[];
  parent_folder: MediaFolder | null;
}

export type SelectMode = "none" | "single" | "multi";

export interface MediaGetRootParams {
  page?: number;
  folder?: number | null;
  search?: string;
  mime?: string | null;
  all?: boolean;
}

export interface MediaUploadPayload {
  file: File;
  title?: string;
  alt_text?: string;
  description?: string;
  folder?: number | null;
}

/** What `findMedia` looks for, in the whole library. */
export interface MediaFindParams {
  /** The words the library's search takes, as the manager's search box sends them. */
  search: string;
  /** A MIME filter, as the manager's (`image/*`, `application/pdf`). */
  mime?: string | null;
}

/** What `getMedia` read of one media, by its id. */
export interface MediaLookup {
  id: number;
  /** The media as the backend's detail gives it: `links` with it, where the backend lists them. */
  media?: MediaItem;
  /** The backend has no media with this id: it answered 404. */
  missing?: boolean;
  /** Why it could not be read, when it is not missing: the request's error message. */
  error?: string;
}

/** What became of one media `removeMedia` was asked to delete. */
export interface MediaRemoval {
  id: number;
  /** The backend deleted it. */
  removed: boolean;
  /** Why it did not, when it did not: the request's error message. */
  error?: string;
}

/**
 * REST endpoints used by the media store. Configured via
 * `mapo.uikit.media.endpoints` in `nuxt.config.ts` and forwarded to
 * `runtimeConfig.public.mapoMedia`.
 */
export interface MediaEndpoints {
  /** Single-media CRUD: detail, partialUpdate, delete, upload (POST). Default `/api/media`. */
  media: string;
  /** Folder navigation + CRUD: list (root), detail (enter folder), create, delete. Default `/api/media-folders`. */
  folders: string;
}

/**
 * Context passed to the adapter when building list/detail query params.
 * Values are the **canonical** Mapo params — the adapter maps them to the
 * shape the target backend expects (e.g. `mime` → `fltr=mime_type=`).
 */
export interface MediaListParamsContext {
  page?: number;
  search?: string;
  mime?: string | null;
  all?: boolean;
}

/**
 * Backend adapter for the media store. Lets integrations (e.g. Camomilla)
 * remap request params and normalize responses without coupling the store to a
 * specific backend. Injected as `$mapoMediaAdapter` by a Nuxt plugin — functions
 * are not serializable through `runtimeConfig`, so this mirrors the
 * `$mapoFormRegistry` pattern.
 *
 * Every method is optional; the default adapter applies plain REST semantics.
 */
export interface MediaAdapter {
  /**
   * Build the query params object for the `getRoot` list/detail request.
   * @example
   * // Camomilla: { page, search, fltr: 'mime_type=image/png' }
   */
  buildListParams?(ctx: MediaListParamsContext): Record<string, unknown>;
  /**
   * Normalize a raw `getRoot` response (folder list or detail) into the
   * canonical {@link MediaApiResponse} shape. Default = identity.
   */
  parseRootResponse?(raw: unknown): MediaApiResponse;
  /**
   * Build query params for the single-media detail fetch (`openEditor`).
   * @example
   * // Camomilla: { language_code: 'it' }
   */
  buildDetailParams?(ctx: { lang?: string }): Record<string, unknown>;
  /**
   * Map a canonical folder (`{ name, parent }`) to the backend's create/update
   * payload.
   * @example
   * // Camomilla: { title, slug: slugify(title), updir: parent }
   */
  buildFolderPayload?(folder: Partial<MediaFolder>): Record<string, unknown>;
  /**
   * Build the PATCH payload for a media metadata update.
   *
   * `previous` is the media as it was when editing started; the editor always
   * passes it. Default: with `previous`, only the fields that changed, with
   * `translations` narrowed to the changed languages and fields; without it,
   * `{ title, alt_text, description, translations }`. An empty object skips
   * the request.
   */
  buildMediaPatchPayload?(
    media: MediaItem,
    previous?: MediaItem,
  ): Record<string, unknown>;
  /**
   * Build the PATCH payload that moves a media to folder `folderId` (`null`
   * is the root). Default: `{ folder: folderId }`, which Camomilla takes as
   * it is.
   */
  buildMoveMediaPayload?(folderId: number | null): Record<string, unknown>;
  /**
   * Build the multipart PATCH payload for a file replacement.
   * @example
   * // Default REST: { file, maintain_url } — Camomilla: { file, same_url }
   */
  buildReplaceFilePayload?(
    file: File,
    maintainUrl: boolean,
  ): Record<string, unknown>;
}
