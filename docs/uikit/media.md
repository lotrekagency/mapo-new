# Media Manager

The Mapo v2 Media Manager handles the full lifecycle of files and media: upload, cataloguing, search, folder organization, and form integration through a picker dialog.

## TL;DR

A full media library page is one component:

```vue
<script setup lang="ts">
definePageMeta({
  layout: "mapo-default",
  label: "Media",
  icon: "i-lucide-image",
  middleware: ["auth"],
});
</script>

<template>
  <div class="h-[calc(100vh-3.5rem)]">
    <MapoMediaManager />
  </div>
</template>
```

That renders a folder tree with MIME filters, breadcrumbs, a searchable paginated gallery with bulk delete, an upload tab with per-file progress, and a metadata editor drawer — all backed by `useMediaStore`.

Inside a form, media are regular field descriptors — no imports, the types are injected by `@mapomodule/uikit`:

```ts
const fields: FieldDescriptor[] = [
  {
    key: "hero_image",
    type: "media",
    label: "Hero",
    attrs: { mime: "image/*" },
  },
  {
    key: "gallery",
    type: "media-m2m",
    label: "Gallery",
    attrs: { mime: "image/*" },
  },
];
```

---

## Architecture

```
useMediaStore (Pinia)
    │
    ├── MapoMediaManager          ← orchestrator shell
    │     ├── MapoMediaFolders    ← folder tree (create, rename, move, delete,
    │     │                          drop target) + MIME filters
    │     ├── MapoMediaBreadcrumbs← path navigation
    │     ├── MapoMediaGallery    ← CSS grid + bulk ops (move, delete) + pagination,
    │     │                          Upload here + file drop, cards dragged to the tree
    │     ├── MapoMediaEditor     ← side drawer for metadata, move
    │     ├── MapoMediaFolderPicker ← folder tree dialog (move destination)
    │     └── MapoMediaUploader   ← drop area + per-file title, alt text,
    │                                description, folder + progress
    │
    └── MapoMediaManagerDialog    ← UModal wrapper (picker mode)

@mapomodule/form
    └── Form fields (in the default registry, like every other field type)
          ├── MapoMediaField         type: 'media'
          ├── MapoMediaM2mField      type: 'media-m2m'
          └── MapoEnhancedMediaField type: 'enhanced-media'
```

**Placement note**: the Media Manager (`useMediaStore` + components) lives in `@mapomodule/uikit`; the three **field types** live in `@mapomodule/form` alongside every other field, registered in its default registry — no plugin, no special casing.

The fields reach the picker through `resolveComponent('MapoMediaManagerDialog')` at runtime rather than a static import. That keeps `@mapomodule/form` free of a dependency on `@mapomodule/uikit` (which depends on `form`, so a static import would be a cycle) and lets `form` be used standalone: without `uikit` the fields render an explicit "requires `@mapomodule/uikit`" notice instead of a broken picker.

Media **value** types (`MediaItem`, `MediaLink`, `EnhancedMediaValue`) are owned by `@mapomodule/form` too — they are what lands in the form model — and re-exported by `@mapomodule/uikit` so the Media Manager keeps a single import surface.

---

## Backend contract

The Media Manager mirrors the Camomilla CMS media API. Two endpoints, both configurable (see [Configuration](#configuration)):

### Folders endpoint (default `/api/media-folders`)

Drives navigation. **Both list and detail return the explorer payload** — this is the key contract: entering a folder is a `detail(folderId)` call, not a `?folder=` query.

| Call                             | Returns                                                  |
| -------------------------------- | -------------------------------------------------------- |
| `GET /api/media-folders/`        | Root explorer: `{ media, folders, parent_folder: null }` |
| `GET /api/media-folders/:id/`    | Folder explorer: `{ media, folders, parent_folder }`     |
| `POST /api/media-folders/`       | Create folder                                            |
| `PUT /api/media-folders/:id/`    | Rename (`updateOrCreateFolder`), move (`moveFolder`)     |
| `DELETE /api/media-folders/:id/` | Delete folder                                            |

Explorer payload shape:

```json
{
  "media": { "items": [MediaItem, ...], "paginator": { "page": 1, "pages": 5 } },
  "folders": [MediaFolder, ...],
  "parent_folder": MediaFolder | null
}
```

The gallery's list and detail calls carry the page (`page`) and the page size (`page_size`) it shows; the adapter can rename them (Camomilla's sends `items`). A backend that ignores `page_size` keeps its own page size, and the gallery's select then has no effect; so does a custom `buildListParams` that does not forward `ctx.pageSize`.

A `parent_folder` without an `id` counts as the root too: Camomilla answers the root with an empty folder (`{ "title": "", "updir": null }`) instead of `null`.

A folder's `parent` is an id. A parent given as an object is read by its `id`: Camomilla serializes `updir` as the whole parent folder, and an adapter may pass it on as it is.

Moving a folder sends its new `parent` through the same PUT. The backend should refuse a parent that is the folder itself or one of its subfolders. Camomilla does not check it, and its `update_childs` recurses on such a move, so the manager never offers those folders as a destination, and `moveFolder` refuses them as far as the folder cache knows the tree.

### Media endpoint (default `/api/media`)

Single-media CRUD:

| Call                           | Purpose                                    |
| ------------------------------ | ------------------------------------------ |
| `GET /api/media/:id/`          | Fetch full media detail (opens the editor) |
| `POST /api/media/` (multipart) | Upload                                     |
| `PATCH /api/media/:id/`        | Update metadata / replace file             |
| `DELETE /api/media/:id/`       | Delete                                     |

### Thumbnails

A media may carry `thumbnail`, the URL of a small copy of an image made by the backend. Every image preview in the backoffice loads it instead of `file`: the gallery and its selection strip, the editor drawer, and the `media`, `media-m2m` and `enhanced-media` fields. An image without a thumbnail, or whose thumbnail does not load, shows `file`. The media of a field come with the record that holds them, so a backend that nests media in its records sends `thumbnail` there too.

The editor's links still open `file`, and an image inserted in a rich text points at `file`: the text is what the site publishes.

To load the whole `file` instead, turn thumbnails off:

- for the whole app, with `thumbnails: false` in `mapo.uikit.media` ([Configuration](#configuration));
- for one library, with the `thumbnails` prop of `MapoMediaManager`, `MapoMediaManagerDialog`, `MapoMediaGallery` or `MapoMediaEditor`, and of a single `MapoMediaPreview`;
- for one field, with `attrs.thumbnails` on a `media`, `media-m2m` or `enhanced-media` field.

A prop or an `attrs` value wins over the app's, `true` included; without one a preview follows the app. A field's picker is a library of its own and follows the app, and so do the repeater mini-cards.

Camomilla makes a thumbnail for every image it can read and sends it with every media, the ones it nests in records included. Its thumbnail fits a box of 50×50 px by default, which the previews stretch to their size, so it looks blurry in the gallery. The box is set with `CAMOMILLA.MEDIA.THUMBNAIL` (`WIDTH`, `HEIGHT`) in the Django settings, and `python manage.py regenerate_thumbnails` makes the thumbnails again after a change; until then, `thumbnails: false` shows the whole files.

---

## Configuration

All endpoints and upload limits are configurable via `mapo.uikit.media` (or `mapoUikit.media` when using `@mapomodule/uikit` standalone). Values are forwarded to `runtimeConfig.public.mapoMedia`:

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  mapo: {
    uikit: {
      media: {
        endpoints: {
          media: "/api/media", // default
          folders: "/api/media-folders", // default
        },
        maxImageSize: 10, // MB, default 10
        maxVideoSize: 100, // MB, default 100
        maxDefaultSize: 10, // MB for any other type, default 10
        permissionsModel: "media", // Django model for change/delete checks in the editor
        pageSize: 20, // media per page until the user picks another size, default 20
        pageSizeOptions: [20, 50, 100], // sizes offered next to the pagination; pageSize is added when missing
        thumbnails: true, // previews load the media's thumbnail; false loads the whole file
      },
    },
  },
});
```

The page size applies to the whole library: the media page, the picker dialog and the media fields of a form, which open the dialog.

---

## Backend adapters

Backend-specific request/response transforms (filter syntax, response shape, language params) are handled by a **media adapter** — not hard-coded into the store. The store speaks **canonical** params (`page`, `pageSize`, `search`, `mime`, `all`); the adapter maps them to the target backend.

The adapter is injected as `$mapoMediaAdapter` by a Nuxt plugin (functions are not serializable through `runtimeConfig`, so this mirrors the `$mapoFormRegistry` pattern). The default adapter applies plain REST semantics:

```ts
interface MediaAdapter {
  /** Map canonical list params to backend query params. */
  buildListParams?(ctx: {
    page?;
    pageSize?; // default adapter: page_size
    search?;
    mime?;
    all?;
  }): Record<string, unknown>;
  /** Normalize a raw explorer response into the canonical shape. */
  parseRootResponse?(raw: unknown): MediaApiResponse;
  /** Build query params for the single-media detail fetch. */
  buildDetailParams?(ctx: { lang?: string }): Record<string, unknown>;
  /** Map a canonical folder ({ name, parent }) to the backend's create/update payload. */
  buildFolderPayload?(folder: Partial<MediaFolder>): Record<string, unknown>;
  /**
   * Build the PATCH payload for a metadata update. `previous` is the media as it was
   * when editing started (the editor always passes it): the default then sends only
   * the changed fields, `translations` narrowed to the changed languages and fields.
   * Without it: title/alt_text/description/translations. `{}` skips the request.
   */
  buildMediaPatchPayload?(
    media: MediaItem,
    previous?: MediaItem,
  ): Record<string, unknown>;
  /** Build the PATCH payload that moves a media to a folder (`null` = root). Default: `{ folder }`. */
  buildMoveMediaPayload?(folderId: number | null): Record<string, unknown>;
  /** Build the multipart PATCH payload for a file replacement (default REST: { file, maintain_url }). */
  buildReplaceFilePayload?(
    file: File,
    maintainUrl: boolean,
  ): Record<string, unknown>;
}
```

Every method is optional; the default adapter applies plain REST semantics.

### Camomilla adapter

`@mapomodule/mapo-integrations-camomilla` auto-registers an adapter that speaks Camomilla's dialect:

- mime filter → `fltr=mime_type=<value>`
- page size → `items` (Camomilla's paginator reads no `page_size`; its media folders view shows 18 media per page when none is asked, and sets no upper limit)
- detail params → `language_code`
- folder create/update payload → `{ title, slug, updir }` (instead of `{ name, parent }`)
- folder reads normalized back to the canonical `{ name, parent, path }` (the store reads a nested `parent` by its id)
- file replace flag → `same_url` (instead of `maintain_url`)

Opt out with `camomilla: { mediaAdapter: false }` to keep the default REST adapter.

### How to: write a custom adapter

Create a Nuxt plugin in the consumer app that overrides methods on the adapter
uikit provides. Merge into the existing object rather than providing the key a
second time — since Nuxt 4.5 a provided key is a non-configurable property, and
providing it twice throws `Cannot redefine property` at boot:

```ts
// plugins/my-media-adapter.ts
export default defineNuxtPlugin((nuxtApp) => {
  Object.assign(nuxtApp.$mapoMediaAdapter, {
    buildListParams: (ctx) => ({
      page: ctx.page,
      per_page: ctx.pageSize, // backend uses `per_page` instead of `page_size`
      q: ctx.search, // backend uses `q` instead of `search`
      type: ctx.mime?.replace("/*", ""), // backend uses `type=image`
    }),
    parseRootResponse: (raw) => ({
      media: {
        items: raw.data,
        paginator: { page: raw.page, pages: raw.total_pages },
      },
      folders: raw.dirs,
      parent_folder: raw.current ?? null,
    }),
  });
});
```

Every method you omit keeps its default implementation. The uikit plugin runs at
`order: 5`, so an app plugin without an explicit order already runs after it.

---

## TypeScript types

```ts
import type {
  MediaItem,
  MediaFolder,
  SelectMode,
  MediaApiResponse,
  MediaAdapter,
} from "mapomodule/types";

interface MediaItem {
  id: number;
  file: string; // file URL
  thumbnail?: string | null; // small copy of an image, loaded by the previews
  mime_type: string;
  title: string;
  alt_text: string;
  description: string;
  size: number; // bytes
  created: string; // ISO date
  modified: string;
  folder?: number | null;
  links?: MediaLink[]; // model instances referencing this media (shown in the editor)
  translations?: Record<
    string,
    { title?: string; alt_text?: string; description?: string }
  >;
}

interface MediaLink {
  model: string; // e.g. "article"
  id: number;
  name: string;
}

interface MediaFolder {
  id: number;
  name: string;
  parent?: number | null;
  path?: string; // materialized path; breadcrumb dedups on it (falls back to id)
}

type SelectMode = "none" | "single" | "multi";
```

---

## `useMediaStore`

Auto-imported Pinia store available throughout the app.

### State

| Property          | Type                               | Description                                                                                    |
| ----------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| `medias`          | `MediaItem[]`                      | Media in the current folder/page                                                               |
| `folders`         | `MediaFolder[]`                    | Folders in the current directory                                                               |
| `folderChildren`  | `Record<string, MediaFolder[]>`    | Subfolders seen so far, by folder id (`root` on top): the tree                                 |
| `parentFolders`   | `MediaFolder[]`                    | Path from the root to the folder on screen, read from the folder cache                         |
| `page` / `pages`  | `number`                           | Pagination                                                                                     |
| `pageSize`        | `number`                           | Media per page, sent with every list request; back to `defaultPageSize` on `reset()`           |
| `defaultPageSize` | `number`                           | Read-only config: `mapo.uikit.media.pageSize` (default 20)                                     |
| `pageSizeOptions` | `number[]`                         | Read-only config: `mapo.uikit.media.pageSizeOptions` with the default, ascending               |
| `mimeType`        | `string \| null`                   | Active MIME filter                                                                             |
| `lockedMime`      | `string \| null`                   | MIME constraint imposed by a picker — `setMimeType` cannot widen past it                       |
| `loading`         | `boolean`                          | Fetch in progress                                                                              |
| `editMedia`       | `MediaItem \| null`                | Media open in the editor                                                                       |
| `selection`       | `MediaItem \| MediaItem[] \| null` | Current picker selection                                                                       |
| `editList`        | `number[]`                         | IDs flagged for bulk operations                                                                |
| `selectMode`      | `SelectMode`                       | Selection mode                                                                                 |
| `queuedUploads`   | `File[]`                           | Files handed to the uploader by the gallery, queued when it opens                              |
| `movingFolderId`  | `number \| null`                   | Folder `moveFolder` is moving; the tree disables its row actions meanwhile                     |
| `dragged`         | `MediaDrag \| null`                | What is being dragged in the manager: `{ kind: "media", ids }` or `{ kind: "folder", folder }` |

### Getters

| Getter            | Description                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `parentFolder`    | Last entry of `parentFolders`                                                                  |
| `editListSet`     | `editList` as a `Set` for O(1) lookup                                                          |
| `editListState`   | `{ value, indeterminate, outside }` for the select-all checkbox                                |
| `activeLanguages` | Languages of the metadata: the ones set with `setLanguages`, else the endpoint's (`lang_info`) |
| `initialLanguage` | Language the editor opens on and uploads write into; `""` when media are not translated        |

### Actions

```ts
const store = useMediaStore()

await store.getRoot({ page?, search?, mime?, all? })  // fetch current folder
await store.setPageSize(50)                           // 50 media per page, from page 1 of the same view
await store.navigateToFolder(folder | null)           // null = root; uses detail(folderId)
await store.loadFolderChildren(folderId | null)       // load a tree branch without navigating
await store.openEditor(media)                          // fetch detail + open drawer
store.closeEditor()
store.setLang('it')                                    // preferred language: detail metadata, editor, uploads
store.setLanguages(['it', 'en'])                       // impose the metadata languages; [] reads them from OPTIONS

await store.updateMedia(media, previous?)              // previous: the pre-edit copy, to send only the changes
await store.replaceFile(mediaId, file, maintainUrl?)
await store.moveMedia(ids, folderId | null)          // one PATCH each; toasts, refresh; returns the ids moved
await store.deleteMedia(media)

await store.updateOrCreateFolder({ id?, name, parent? })
await store.moveFolder(folder, parentId | null)      // PUT via buildFolderPayload; one at a time; toasts; reloads both branches and the screen; false if refused or failed
await store.deleteFolder(folder)

const item = await store.uploadMedia(payload, onProgress?)  // onProgress: (pct: number) => void; translated media get the metadata as the initialLanguage translation
store.queueUploads(files)       // hand files to the uploader (the gallery does it on drop and Upload here)
store.takeQueuedUploads()       // take them, emptying the hand-over (the uploader does it when it opens)

store.setSelectionMode('none' | 'single' | 'multi')
store.setSelection(value)
store.select(media)            // state machine driven by selectMode

store.editSelect(id | id[])    // toggle bulk selection
store.editSelectAll()
await store.deleteSelected()

store.setMimeType('image/*')   // narrows the filter; respects an active lock
store.lockMimeType('image/*')  // hard lock for picker fields — cannot be widened
store.reset()                  // called automatically on MapoMediaManager unmount
```

The editor gates **Edit** and **Delete** on the `change`/`delete` permission of the configured `permissionsModel` (see [Configuration](#configuration)), via `usePermissions()`. Superusers always pass.

---

## Components

### `<MapoMediaManager>`

Main shell. Mounts the store and calls `reset()` on `onUnmounted`.

| Prop               | Type                               | Default  | Description                                                    |
| ------------------ | ---------------------------------- | -------- | -------------------------------------------------------------- |
| `selectionMode`    | `SelectMode`                       | `'none'` | Selection mode                                                 |
| `mime`             | `string \| null`                   | `null`   | Initial MIME filter                                            |
| `noFolders`        | `boolean`                          | `false`  | Hide the folder sidebar                                        |
| `languages`        | `string[]`                         | —        | Metadata languages (default: the endpoint's `lang_info`)       |
| `defaultLang`      | `string`                           | —        | Language the editor opens on and uploads write into            |
| `initialSelection` | `MediaItem \| MediaItem[] \| null` | `null`   | Pre-seed the picker selection (e.g. the field's current value) |
| `syncUrl`          | `boolean`                          | `true`   | Keep the page size in the page URL (`?page_size=`)             |
| `thumbnails`       | `boolean`                          | —        | Previews from `thumbnail`, or `false` for the whole `file`     |

`thumbnails` goes to the gallery and the editor; without it they follow `mapo.uikit.media.thumbnails` ([Thumbnails](#thumbnails)).

Emits `update:selection` with `MediaItem | MediaItem[] | null` in picker mode. When `mime` is set it is treated as a **hard lock** (`lockMimeType`): the folders panel only offers the matching filter. When `defaultLang` is set, media detail fetches send it as `language_code`.

The page size picked in the gallery goes to the page URL as `?page_size=`, as `MapoList` does: written when it is not the default, dropped when it is, read back when the page loads, so a reload or the back button keep it. A size the library does not offer (`pageSizeOptions`) falls back to the default. Set `syncUrl` to `false` where the manager does not own the URL, such as a modal of your own: `MapoMediaManagerDialog` does, so a picker keeps the size only while it is open.

Slots: `actions` — custom buttons rendered in a footer bar below the content (v1 parity).

In `multi` mode the gallery shows a **selection strip** above the grid: click a thumbnail to deselect it, drag to reorder (the order is preserved in the emitted value).

### `<MapoMediaGallery>`

The grid of the folder on screen, with the selection strip (pickers), the bulk bar and pagination. Next to the pagination a select sets how many media a page shows (`store.setPageSize`), among `mapo.uikit.media.pageSizeOptions`; it stays while the folder has media, even when they fit in one page, and the library reloads from the first page. Its first row tells where uploads land, the folder on screen, and has **Upload here**, which opens the file picker; files dragged in from the computer can be dropped anywhere on the gallery. Either way the files wait in `store.queuedUploads` and the gallery emits `upload`. The manager then opens the Upload tab, which queues them for the folder on screen, with title, alt text and description to fill in before uploading.

A card dragged onto a folder of the tree, the root included, moves there through `store.moveMedia`, as **Move to…** does; a card of the bulk selection takes the whole selection with it, and the dragged cards are dimmed while the drag lasts. Cards drag under the same rule as **Move to…**: in the manager (not in a picker), with the `change` permission.

Prop: `thumbnails` (`boolean`), handed to the previews of the cards and of the selection strip; without it they follow `mapo.uikit.media.thumbnails`. Emits: `upload` (no payload).

### `<MapoMediaFolderPicker>`

Dialog to pick a folder, the root included, from the same tree as the sidebar: it shares the store's folder cache and loads the branches it opens. **Move to…** opens it from the gallery's bulk bar, for the selected media, and from the editor, for the media open; the editor closes once the media has moved out of the folder on screen. Moving goes through `store.moveMedia`, one PATCH per media built by the adapter's `buildMoveMediaPayload` (default `{ folder }`, which Camomilla takes as it is), with a toast for the media moved and one for those that were not. Both buttons need the `change` permission.

**Move to…** on a folder's row in the tree opens it for that folder, with `exclude` hiding the folder and its subfolders. The move goes through `store.moveFolder`: the adapter's `buildFolderPayload` with the new `parent` (Camomilla: `updir`), saved like a rename. The folder on screen follows the move, breadcrumbs included. The folder leaves every cached branch as soon as the backend accepts the move, and until the branches reload the row actions are disabled: a second move picked from a tree that still shows the old place could close a cycle.

| Prop           | Type       | Default          | Description                                                                     |
| -------------- | ---------- | ---------------- | ------------------------------------------------------------------------------- |
| `open`         | `boolean`  | —                | Whether the dialog is open (`v-model:open`)                                     |
| `title`        | `string`   | "Move to folder" | Dialog title                                                                    |
| `confirmLabel` | `string`   | "Move here"      | Label of the confirm button                                                     |
| `exclude`      | `number[]` | `[]`             | Folder ids hidden with everything under them (a folder cannot go inside itself) |

Emits `update:open` and `confirm` with the folder picked (`MediaFolder`, or `null` for the root). The dialog mounts when it opens, so it stacks above a drawer opened before it.

### `<MapoMediaFolders>`

The folder panel of the manager: the MIME filters, then the folders as a tree (Nuxt UI `UTree`) under a root node. A branch loads its subfolders when it opens (`store.loadFolderChildren`), through the same explorer endpoint as navigation; the folder on screen is selected and the path to it stays open. Clicking a folder opens it in the gallery; rename, move and delete sit on its row, and a new folder is created in the folder on screen. No props.

The tree is also where drags land. A folder dragged by its row and dropped on another moves there through `store.moveFolder`; gallery cards dropped on a row move into that folder. The row a drop would land on is highlighted, and a closed branch opens when a drag rests on it, to reach its subfolders. A folder is not taken by itself, its subfolders or the folder it is already in, and nothing is taken while a folder moves. **Move to…** stays the way to move from the keyboard. Drags inside the manager carry the `MEDIA_DRAG_TYPE` data type, and the dragged item sits in `store.dragged` until the drag ends, since a drag's data is not readable before the drop.

Deleting a folder asks for confirmation and warns that its subfolders and media go with it: Camomilla deletes them (`on_delete=CASCADE` on both relations), so the message does not promise otherwise. A backend that keeps them only makes the warning stricter than needed.

### `<MapoMediaManagerDialog>`

`UModal` wrapper for picker usage.

```vue
<MapoMediaManagerDialog
  v-model="open"
  selection-mode="single"   <!-- 'single' | 'multi' -->
  mime="image/*"
  @confirm="onConfirm"
>
  <template #activator="{ open }">
    <UButton @click="open()">Select media</UButton>
  </template>
</MapoMediaManagerDialog>
```

| Prop            | Type                               | Default    |
| --------------- | ---------------------------------- | ---------- |
| `modelValue`    | `boolean`                          | `false`    |
| `selectionMode` | `'single' \| 'multi'`              | `'single'` |
| `mime`          | `string \| null`                   | `null`     |
| `noFolders`     | `boolean`                          | `false`    |
| `selected`      | `MediaItem \| MediaItem[] \| null` | `null`     |
| `thumbnails`    | `boolean`                          | —          |

`selected` pre-seeds the picker with the host field's current value. `thumbnails` goes to the manager inside ([Thumbnails](#thumbnails)). Emits `update:modelValue` and `confirm` (`MediaItem | MediaItem[]`). Slot `activator` receives `{ open: () => void }`.

In `single` mode the first pick **confirms and closes immediately** (v1 parity) — the pre-seeded `selected` value does not trigger this. In `multi` mode the user confirms explicitly with the footer button.

### `<MapoDropArea>`

Standalone drag-and-drop area, reusable outside the media manager.

```vue
<MapoDropArea accept="image/*" :multiple="true" @files="onFiles">
  <template #default="{ triggerPick, isDragging }">
    <div @click="triggerPick">{{ isDragging ? 'Drop here' : 'Drag or click' }}</div>
  </template>
</MapoDropArea>
```

Props: `accept` (default `*/*`), `multiple` (default `true`), `disabled`. Emits `files` (`File[]`). Slot `default` receives `{ triggerPick, isDragging }`. It reacts only to files dragged in from the computer: an element dragged inside the page (a gallery card, a selection being reordered) shows no overlay and is not prevented. Chrome reports an image dragged from the page as `Files` too, so a drag the media manager starts, which carries its own data type, is ignored even then.

### `<MapoMediaPreview>`

MIME-aware renderer: `image` → `<img>`, `video` → `<video>`, otherwise a file icon.

```vue
<MapoMediaPreview
  :media="item"
  size="md"
  :contain="false"
  :show-filename="false"
/>
```

`size` is the side of the square box: `xs` 40 px, `sm` 64 px, `md` 96 px, `lg` 160 px.

An image loads the media's `thumbnail` ([Thumbnails](#thumbnails)), and `file` when it has none or the thumbnail does not load. A video or a sound loads `file`. The `thumbnails` prop set to `false` loads `file` for an image too; without the prop the preview follows `mapo.uikit.media.thumbnails`.

The thumbnail and the file load with `?v=<modified, else created>` appended, and so do the editor's links to the file: a file replaced with **Keep current URL** has the same URL, Camomilla makes its thumbnail again at the same URL too, and without the version the browser would keep showing the cached old one. A URL that already has a query string (a signed one) and `data:` or `blob:` URLs are left as they are, and the stored `file` never changes. Camomilla updates `created` on every save, a replacement included. Outside the backoffice, how long browsers keep the old file at that URL depends on the server's cache headers.

---

## Form fields

The three field types ship in `@mapomodule/form`'s default registry, like every other field type. No imports, no plugin. They need `@mapomodule/uikit` installed to render the picker (see [Architecture](#architecture)).

### `type: 'media'` — `MapoMediaField`

Single picker. Value: `MediaItem | null`.

```ts
{ key: 'cover_image', type: 'media', label: 'Cover Image', attrs: { mime: 'image/*' } }
```

### `type: 'media-m2m'` — `MapoMediaM2mField`

Multi picker. Value: `MediaItem[]`. Selected thumbnails can be **reordered by drag** (the order is preserved in the value, matching v1).

```ts
{ key: 'gallery', type: 'media-m2m', label: 'Gallery', attrs: { mime: 'image/*', maxItems: 10 } }
```

### `type: 'enhanced-media'` — `MapoEnhancedMediaField`

Single picker with inline `alt` and `caption` fields. Value: `{ media: MediaItem | null, alt: string, caption: string }`.

```ts
{ key: 'hero', type: 'enhanced-media', label: 'Hero Image', attrs: { mime: 'image/*' } }
```

All media fields accept `attrs.mime` to filter the gallery by MIME type. Their previews load the media's `thumbnail` ([Thumbnails](#thumbnails)); `attrs.thumbnails: false` loads the whole `file` instead, for that field.

---

## WYG Editor — image insertion

The Tiptap editor's "Insert image" toolbar button is enabled when `@mapomodule/uikit` is installed. It uses `resolveComponent('MapoMediaManagerDialog')` at runtime (no direct import — this breaks the form → uikit cycle). Clicking it opens an `image/*`-filtered picker; the selection is inserted as an `<img>` node pointing at the media's `file`, not its thumbnail: the text is what the site publishes.

---

## How to: open the picker from your own button

Use the `activator` slot — the dialog stays closed until `open()` is called:

```vue
<script setup lang="ts">
import type { MediaItem } from "mapomodule/types";

const cover = ref<MediaItem | null>(null);

function onConfirm(selection: MediaItem | MediaItem[]) {
  cover.value = Array.isArray(selection) ? (selection[0] ?? null) : selection;
}
</script>

<template>
  <MapoMediaManagerDialog selection-mode="single" @confirm="onConfirm">
    <template #activator="{ open }">
      <UButton icon="i-lucide-image-plus" @click="open()">
        {{ cover ? "Change media" : "Select media" }}
      </UButton>
    </template>
  </MapoMediaManagerDialog>
</template>
```

You can also control it programmatically with `v-model` instead of the slot:

```vue
<MapoMediaManagerDialog
  v-model="dialogOpen"
  selection-mode="multi"
  @confirm="onConfirm"
/>
```

In `single` mode the first pick confirms and closes immediately; in `multi` mode the user builds the selection (strip above the grid, drag to reorder) and confirms with the footer button.

## How to: preselect the current value

Pass the field's current value as `selected` — the picker opens with it highlighted, and the auto-confirm guard ignores it (so reopening doesn't immediately close):

```vue
<MapoMediaManagerDialog
  selection-mode="single"
  :selected="cover"
  @confirm="onConfirm"
/>
```

For multi mode pass the `MediaItem[]` array. The built-in form fields already do this.

## How to: restrict the picker to a MIME type

The `mime` prop is a hard lock: the gallery only shows matching files, the folders panel only offers that filter, and the user cannot widen it.

```vue
<MapoMediaManagerDialog
  selection-mode="single"
  mime="image/*"
  @confirm="onConfirm"
/>
```

Families (`image/*`, `video/*`, `audio/*`, `application/*`) and exact types (`application/pdf`) both work. In form fields the same constraint is `attrs: { mime: "image/*" }`.

## How to: handle multilingual media metadata

The manager reads the metadata languages from the media endpoint's OPTIONS (`lang_info`, as Camomilla publishes it), so most apps pass nothing. The app's [`mapo.uikit.contentLanguages`](/uikit/form/i18n#how-to-limit-the-content-languages) narrows them, here as in the detail pages. Pass a list to impose one:

```vue
<MapoMediaManager :languages="['it', 'en']" default-lang="it" />
```

With languages, the editor shows one tab per language (the switch appears from two languages up) and reads and writes `media.translations[lang]`. The tabs are `MapoDetailLangSwitch`, the same as `MapoDetail`: an app that replaces it with MapoOverride changes the media editor too. There is no tab for the untranslated fields: on a backend that translates media they are the active language's values under another name, and Camomilla ignores them on write.

The editor opens on `defaultLang` when it is among the languages, otherwise on the first one. The tabs never change the page's URL, but they follow a `?lang=` already in it: a media edited from a detail page open in English opens in English. Uploads put title, alt text and description in the translation of `defaultLang`, or of the first language. Without languages, the editor and the uploader use the plain fields.

Saving sends only what changed, `translations` included: the default adapter diffs against the copy taken when editing started. A failed save shows the backend's errors in an error toast, and the editor stays open with the edits.

`defaultLang` is also sent as `language_code` on detail fetches (the Camomilla adapter maps it).

## How to: gate editing with permissions

The editor's **Edit**, **Move to** and **Delete** buttons, and **Move to** in the gallery's bulk bar, check the `change` / `delete` Django permissions on the configured model (default `"media"`), via `usePermissions()`. Point it at your model if it differs:

```ts
// nuxt.config.ts
mapo: {
  uikit: {
    media: { permissionsModel: "camomilla.media" },
  },
},
```

Users without `change_<model>` see a read-only drawer; without `delete_<model>` the Delete button is hidden. Superusers always pass.

## How to: build a custom upload zone with MapoDropArea

`MapoDropArea` is standalone — combine it with `store.uploadMedia()` for a bespoke upload UI with progress:

```vue
<script setup lang="ts">
const store = useMediaStore();
const progress = ref(0);

async function onFiles(files: File[]) {
  for (const file of files) {
    await store.uploadMedia(
      { file, title: file.name, folder: store.parentFolder?.id ?? null },
      (pct) => (progress.value = pct),
    );
  }
  await store.getRoot({ page: 1 });
}
</script>

<template>
  <MapoDropArea accept="image/*" multiple @files="onFiles">
    <template #default="{ triggerPick, isDragging }">
      <UButton :variant="isDragging ? 'solid' : 'soft'" @click="triggerPick">
        Upload images
      </UButton>
    </template>
  </MapoDropArea>
  <UProgress v-if="progress > 0 && progress < 100" :model-value="progress" />
</template>
```

`accept` filters both the file picker and dropped files; rejected files are silently discarded.

## How to: point the manager at a different backend

Two knobs, independent of each other:

1. **Endpoints** (serializable config) — where requests go:

   ```ts
   mapo: { uikit: { media: { endpoints: { media: "/api/assets", folders: "/api/asset-dirs" } } } }
   ```

2. **Adapter** (Nuxt plugin) — how requests/responses are shaped. See [How to: write a custom adapter](#how-to-write-a-custom-adapter). If you use the Camomilla integration, both are already configured.

---

## Differences from v1

| Area               | v1                                          | v2                                                      |
| ------------------ | ------------------------------------------- | ------------------------------------------------------- |
| Store              | Vuex module `mapo/media` (global)           | Pinia `useMediaStore`, auto-reset on unmount            |
| Folder navigation  | `detail(folderId)` on `media-folders`       | Same contract preserved                                 |
| Endpoints          | Hard-coded `api/media`, `api/media-folders` | Configurable via `mapo.uikit.media.endpoints`           |
| Backend transforms | Inline in store (`fltr=mime_type=`)         | Pluggable `$mapoMediaAdapter` (Camomilla ships its own) |
| Gallery layout     | v-masonry (external dep)                    | CSS Grid `auto-fill` — zero deps                        |
| Image previews     | `file`, `thumbnail` as loading placeholder  | `thumbnail`, and `file` when there is none              |
| Editor             | Tab switch inside gallery                   | `USlideover` side drawer                                |
| Upload progress    | Two bars (buffer + process)                 | `XMLHttpRequest` upload progress, one bar per file      |
| Upload destination | Folder `v-select`                           | Folder `USelect` (current folder + subfolders)          |
| Form fields        | In `@mapomodule/form` (coupled)             | In `@mapomodule/uikit`, injected via plugin             |
| m2m reorder        | `vuedraggable`                              | Native HTML5 drag                                       |
| Editor permissions | `hasModelPermission` getter                 | `usePermissions()` on `permissionsModel`                |
| Upload limits      | Hard-coded (1 MB images)                    | `mapo.uikit.media.maxImageSize` etc.                    |
