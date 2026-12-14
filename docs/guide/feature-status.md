# Feature Status

Current implementation status of all Mapo v2 features relative to the legacy v1 feature set.

## Implemented ✅

### Core & Auth

| Feature                                      | Notes                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useMapoAuth()` — login / logout / fetchUser | HttpOnly cookie session, no client-stored token                                                                                                                                                                                                                                                                                       |
| SSR session hydration                        | Server plugin reads session cookie, hydrates `useAuthStore` before first render                                                                                                                                                                                                                                                       |
| `auth` middleware                            | Redirects to `loginUrl` if not authenticated; appends `?redirect=`                                                                                                                                                                                                                                                                    |
| `permissions` middleware                     | Supports `{ model }` (derives CRUD actions, populates `pagePermissions`) and `string[]` (explicit codenames)                                                                                                                                                                                                                          |
| `roles` middleware                           | Checks `meta.roles` against `useAuthStore.role`                                                                                                                                                                                                                                                                                       |
| 401 auto-logout                              | `$mapoFetch` interceptor calls `auth.reset()` and redirects on 401                                                                                                                                                                                                                                                                    |
| `useCrud<T>()` — full CRUD repository        | `list`, `detail`, `create`, `update`, `partialUpdate`, `delete`, `options`, `updateOrCreate`, `updateOrder`                                                                                                                                                                                                                           |
| `useMapoFetch()` — auth-aware `$fetch`       | Returns the `$mapoFetch` instance (401/403 interceptors). Auto-imported.                                                                                                                                                                                                                                                              |
| Multipart upload with policy                 | `auto` \| `force` \| `disable` — transforms payload when files are detected                                                                                                                                                                                                                                                           |
| `@mapomodule/utils` — base helpers           | `deepMerge`, `deepClone`, `objectDiff`, `getNestedValue`, `setNestedValue`, `formatDate`, `debounce`, `normalizeEndpoint`, `slotNamespace`, `buildRouteTree`, `calcMaxMenuNestDepth`, `isFile`, `isBlob`, `isFileOrBlob`, `findPropPaths`, `filesInObject`, `filterObj`, `userPermissions`, `permissionCodenames`, `modelPermissions` |

### State (Pinia)

| Store             | Key features                                                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useAuthStore`    | `isAuthenticated`, `username`, `role`, `modelPermissions`, `pagePermissions` (populated by `permissions` middleware when using `{ model }` format) |
| `useSnackStore`   | `show(message, type, duration)`, `dismiss()`                                                                                                       |
| `useConfirmStore` | `ask(options): Promise<boolean>`                                                                                                                   |
| `useSidebarStore` | `drawer`, `mini` — both persisted to cookies, SSR-hydrated                                                                                         |
| `usePermissions`  | `userCan(model, action)` helper                                                                                                                    |

### UIKit Shell

| Component / Feature        | Notes                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `mapo-default` layout      | Sidebar + Topbar + content + global feedback                                                                                         |
| `MapoSidebar`              | Drawer + mini mode, cookie-persisted state, full slot API                                                                            |
| Auto-generated sidebar nav | Built from `route.meta.label` — no manual config needed                                                                              |
| Nested menu                | `meta.parent` creates hierarchical groups                                                                                            |
| Sidebar ordering           | Finite `meta.sidebarOrder` values sort siblings ascending before unordered routes; applies recursively                               |
| Footer items               | `meta.sidebarFooter: true` moves item to sidebar footer                                                                              |
| `MapoTopbar`               | Drawer toggle + left / center / right slots                                                                                          |
| `MapoLogin`                | Split-panel form, field-level error mapping (backend 400 `{username,password}`), redirect-aware, slots: `brand` / `panel` / `footer` |
| `MapoSnackBar`             | Bridges `useSnackStore` to Nuxt UI toast notifications                                                                               |
| `MapoConfirmDialog`        | Bridges `useConfirmStore` to non-dismissible `<UModal>`                                                                              |
| `MapoRootComponents`       | Mounts SnackBar + ConfirmDialog globally                                                                                             |
| `MapoThemeToggle`          | Dark/light toggle via `useColorMode()` — drop-in for any slot                                                                        |
| `MapoLogoutButton`         | Standalone logout button — props: `variant`, `color`, `size`, `iconOnly`; slot for custom label                                      |
| `MapoSidebarProfile`       | User profile row for the sidebar footer — reads from `useAuthStore`, calls `useMapoAuth().logout()`; supports `mini` prop            |
| Theming via CSS            | Custom CSS file injected after base via `uikit.css` option                                                                           |
| Nuxt UI defaults override  | Component config via `uikit.ui` option                                                                                               |
| Component override system  | Place `MapoXxx.vue` in `app/mapooverride/` to swap any component at build time                                                       |

### Integrations

| Feature                                   | Notes                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `@mapomodule/mapo-integrations-camomilla` | Nitro proxy, path rewriting, cookie sync (`sessionid` ↔ `__mapo_session`), CSRF forwarding |
| Custom backend integration                | Pattern documented in [Writing your own](/modules/integrations-howto)                      |

### List Engine (`@mapomodule/uikit`)

| Feature                                    | Notes                                                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `<MapoList>` shell                         | Composes `<MapoListHead>`, `<MapoListFilters>`, `<MapoListActions>`, `<MapoListTabs>`, `<MapoListTable>`, `<MapoListQuickEdit>` |
| Server-side pagination / search / ordering | Default mode: filters, tabs, and pagination all pass as `list()` params — never baked into the endpoint string                  |
| Sortable column headers                    | `sortable: true` makes the header a button: ascending → descending → unsorted                                                   |
| Columns of related objects                 | Dotted keys (`category.name`) for cells, search, filters and sort; ordering sent as `category__name`                            |
| "All rows" page size                       | `"all"` in `pageSizeOptions` requests the list without pagination params and hides the pager                                    |
| Offline mode (`v-model:items`)             | No backend: search / filter / tab / sort / paginate / drag-reorder / delete / quick-edit all run in memory on the parent array  |
| Hybrid mode (`client-side` prop)           | Single fetch on mount; filters / sort / paginate run client-side. Mutations (delete, drag, quick-edit) hit BE then refetch      |
| Multi-column sort (offline / hybrid)       | Sorting columns applied in order, each as a tiebreaker for the previous one (matches TanStack default)                          |
| Filters + sorting work simultaneously      | Active filters are preserved when sorting; sorting is preserved when filters change (B1 fix)                                    |
| `endpoint` with static query params        | Params in the endpoint URL (e.g. `?ordering=-date`) are passed to `list()` calls; CRUD ops use the clean path (B2 fix)          |
| Selection keyed by `lookup`                | Paging or sorting does not move selections                                                                                      |
| Drag reorder via `crud.updateOrder`        | Single server call — no parallel `PATCH` storm                                                                                  |
| Quick-edit modal                           | Driven by the same `FieldDescriptor[]` used by `<MapoDetail>` — no bespoke dialog code                                          |
| Column slots                               | `#cell.<key>` receives `{ item, value }`, `#dtable.toolbar`, `#dtable.empty`, `#dtable.loading`, `#qedit.extra`                 |

### Detail / Form Engine (`@mapomodule/form` + `@mapomodule/uikit`)

| Feature                                                                 | Notes                                                                                                                                                                    |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `FieldDescriptor<T>` typed discriminated union                          | `KnownFieldType` enum + escape hatch for custom string types (`CustomDescriptor`)                                                                                        |
| `FieldRegistry` (`mapping` / `attrs` / `accessor`)                      | Configurable via `nuxt.config.mapoForm`; global `$mapoFormRegistry` provided by the module plugin                                                                        |
| `defineFormField(type, entry, opts)` plugin API                         | Typed helper for registering or overriding field components — collision warning unless `{ override: true }`                                                              |
| `<MapoForm>` / `<MapoDetail>` auto-inject the global registry           | The `:registry` prop is optional — pass it only to scope a swap                                                                                                          |
| `useMapoForm()` headless composable                                     | Dirty tracking (incremental), diff/patch, touched/submitted gate, per-field debounce, i18n (`translatable` + `synci18n` + auto `initLang`), readonly toggle              |
| `<MapoForm>` / `<MapoFormField>` / `<MapoFormGroup>` / `<MapoFormTabs>` | Tab navigation with per-tab error badge; collapsible groups; `<MapoUnknownField>` fail-soft fallback                                                                     |
| Full slot system                                                        | `field.<key>`, `field.<key>.label`, `.append`, `.prepend`, `.hint`, `.before`, `.after`, `.annotation`                                                                   |
| Field annotations                                                       | `annotations` on `<MapoForm>`, `<MapoDetail>`, `useMapoForm()`: a mark with a popover, badges on tabs and repeater items                                                 |
| `MapoFocusPortal` + `useFocusMode()`                                    | Focus / expand mode for repeater items, editors, maps                                                                                                                    |
| `useFormDraft()` / `useUnsavedChangesGuard()`                           | Local-storage draft autosave (per user and without `noDraft` fields in `MapoDetail` and `useMapoForm()`) + `beforeunload` + `onBeforeRouteLeave` guard                   |
| Progressive disclosure (`when`, `matchesField`, …)                      | `visible()` / `show()` predicates; a hidden field leaves no gap, and a group card, sub-tab, tab or repeater item body with no field to show leaves the layout            |
| `useFormFromSchema(schema, options)`                                    | JSON Schema → `FieldDescriptor[]` (Pydantic / DRF), `if/then/else` → `visible()`, `readOnly` → `readonly`, choice labels, item templates, `overrides`, cycle-safe `$ref` |
| `fieldsToJsonSchema(fields, options)`                                   | `FieldDescriptor[]` → JSON Schema that `useFormFromSchema` reads back into the same descriptors; `property` option per field                                             |
| `drfMetadataToJsonSchema` / `openApiToJsonSchema`                       | DRF `OPTIONS` metadata and OpenAPI components → the same JSON Schema; relations without an endpoint become `field:<key>` placeholders                                    |
| `MapoDetail` schema mode on DRF metadata                                | `experimentalFieldsFromSchema` also reads DRF's `actions.POST`; `schemaFromMetadata` replaces the reading                                                                |
| `useMapoDetail()` detail context                                        | Record, fields rendered, languages, state, `save()`, an annotations channel, a part in the draft and one shared `OPTIONS` request, for what is inside                    |
| `defineDetailExtension()`                                               | Adds an action above Save or a section above the form to every `MapoDetail`; pages pick them with `extensions`                                                           |
| `FieldExtensions`                                                       | Typed descriptor properties of your own, declared with module augmentation; the engine ignores them                                                                      |
| Devtools panel                                                          | `/_mapo/devtools/forms` inside Nuxt DevTools — registry inventory & live form inspector                                                                                  |
| `<MapoDetail>` shell                                                    | Two-column layout, `useCrud` lifecycle, differential PATCH, unsaved-changes guard, 400 → field errors, integrated snack/confirm                                          |
| `<MapoDetailLangSwitch>`                                                | Language tabs with per-language error badge — syncs the `?lang=` query param                                                                                             |
| `mapo.uikit.contentLanguages`                                           | App-wide content languages: narrows and orders the languages of detail, quick edit, menu and media editor; one left hides the tabs                                       |

### Form fields library (`@mapomodule/form`)

| Field                                                        | Status | Notes                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------ | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| text / textarea / number / boolean / switch / color / slider | ✅     | NUI direct mapping via thin wrappers (`NuiInput`, `NuiTextarea`, `NuiCheckbox`, `NuiSwitch`, `NuiSlider`)                                                                                                                                                                                                                                          |
| file                                                         | ✅     | `MapoFileField` with current-file preview, image thumbnail, and remove button                                                                                                                                                                                                                                                                      |
| select                                                       | ✅     | `USelectMenu` with `value-key` / `label-key` via registry                                                                                                                                                                                                                                                                                          |
| `MapoDateField` / `MapoTimeField` / `MapoDateTimeField`      | ✅     | ISO ↔ `@internationalized/date`; `datetime` accepts `tz: 'naive' \| 'utc'`                                                                                                                                                                                                                                                                         |
| `MapoFksField` (fks / m2m)                                   | ✅     | `USelectMenu` + debounced remote fetch, removable M2M chips                                                                                                                                                                                                                                                                                        |
| `MapoRepeater`                                               | ✅     | Drag-and-drop (`vue-draggable-plus`), stable item UIDs, undo stack, templates with metadata (label, icon, preview, category) and a modal block picker (`attrs.picker`), contextual mini-card collapse, focus mode                                                                                                                                  |
| `MapoSeoPreview`                                             | ✅     | 60 / 155 char counters, live SERP preview                                                                                                                                                                                                                                                                                                          |
| `MapoWygEditor`                                              | ✅     | Tiptap v2, safe `Link` validator + HTML sanitizer, extensions via `attrs.extensions`, link bar, content styles without a typography plugin, opt-in text alignment (`attrs.textAlign`, module option `editor.textAlign`), HTML source view (on by default: `attrs.source`, module option `editor.source`), custom toolbar buttons (`attrs.toolbar`) |
| `MapoMapField`                                               | ✅     | Leaflet SSR-safe via `ClientOnly` + dynamic import (`MapoMapFieldClient`)                                                                                                                                                                                                                                                                          |
| `media` / `media-m2m` / `enhanced-media`                     | ✅     | `MapoMediaField` (single), `MapoMediaM2mField` (multi, drag-reorder), `MapoEnhancedMediaField` (single + alt/caption); in the default registry, need `@mapomodule/uikit` for the picker                                                                                                                                                            |

### Media Manager (`@mapomodule/uikit`)

File upload, gallery browsing, folder management, and a picker dialog. Full port of the v1 MediaManager. See [Media Manager](/uikit/media).

| Feature                                               | Status | Notes                                                                                                               |
| ----------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------- |
| `useMediaStore`                                       | ✅     | Pinia store: gallery items, folders, breadcrumb, pagination, selection, bulk edit, MIME lock                        |
| `MapoMediaManager` / `MapoMediaManagerDialog`         | ✅     | Orchestrator shell + `UModal` picker (single/multi), pre-seedable selection                                         |
| Gallery (`MapoMediaGallery`)                          | ✅     | CSS-grid, picker selection, bulk select-all/delete, pagination, Upload here + file drop, cards dragged to the tree  |
| Folders (`MapoMediaFolders` / `MapoMediaBreadcrumbs`) | ✅     | Folder tree loaded branch by branch, MIME filters, inline create/rename/delete, move and drag and drop, breadcrumbs |
| Editor (`MapoMediaEditor`)                            | ✅     | Slideover: info, linked models, open-in-new-tab, i18n metadata, file replace, permission gating                     |
| Uploader (`MapoMediaUploader`)                        | ✅     | Drop area + queue, per-file progress (XHR), inline metadata, destination folder                                     |
| Move (`MapoMediaFolderPicker`)                        | ✅     | Move to… for media (bulk bar, editor) and folders (tree row), folder tree dialog, adapter payloads                  |
| `MapoDropArea`                                        | ✅     | Generic drop zone for files from the computer (reusable outside media)                                              |
| Backend adapter (`$mapoMediaAdapter`)                 | ✅     | Pluggable request/response/payload transforms; Camomilla ships its own                                              |
| WYG image insertion                                   | ✅     | Tiptap toolbar "Insert image" via the media picker                                                                  |

---

### Menu Manager (`@mapomodule/uikit`)

Split-pane editor for hierarchical navigation menus. Full port of the v1 MenuManager. See [Menu Manager](/uikit/menu-manager).

| Feature                 | Status | Notes                                                                                         |
| ----------------------- | ------ | --------------------------------------------------------------------------------------------- |
| `MapoMenuManager`       | ✅     | Shell: load/save, per-language trees, permission gating, backend error mapping                |
| `MapoMenuTreeview`      | ✅     | Drag & drop tree (`vue-draggable-plus`), depth-validated drops with revert, add/delete nodes  |
| `MapoMenuTreeviewNode`  | ✅     | Recursive node, cross-parent nesting, inline rename on double-click, per-node error marker    |
| `MapoMenuNodeEditor`    | ✅     | `MapoForm`-based node editor, breadcrumbs, relational page picker via `<endpoint>/page_types` |
| Custom node fields      | ✅     | `additionalFields` / `coreFields`, plus `editor-form*` slots                                  |
| Multilingual node trees | ✅     | One tree per language under `translations`, language switch with error flags                  |
| Camomilla integration   | ✅     | `/api/menus/*` → `/api/camomilla/menus/*` path rewrite                                        |

### i18n (`@mapomodule/i18n`)

UI translations for every Mapo component, extensible by the consuming app. See [i18n](/modules/i18n).

| Feature                     | Status | Notes                                                                                        |
| --------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| `@nuxtjs/i18n` wiring       | ✅     | Installed with admin defaults (`no_prefix`, browser detection, cookie); app config wins      |
| Built-in catalogs           | ✅     | `en` + `it` under the `mapo.*` namespace, registered via `i18n:registerModule`               |
| Consumer overrides          | ✅     | App locale files deep-merge on top, key by key; extra languages fall back to `defaultLocale` |
| `MapoLangSwitcher`          | ✅     | Locale selector with flag emoji, cookie-persisted                                            |
| `useMapoT()`                | ✅     | Translator for stores/composables where `useI18n()` is unavailable                           |
| Fully translated components | ✅     | List, Detail, Form fields, Media Manager, Menu Manager, login, feedback                      |

### AI-assisted entry (`@mapomodule/ai`, experimental)

New in v2, opt-in with `mapo.ai`, and published on the [`experimental` channel](/guide/getting-started#the-experimental-channel) only. See [AI-assisted entry](/modules/ai).

| Feature                     | Status | Notes                                                                                                                                                                                                                                                                                             |
| --------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opt-in installation         | ✅     | The meta-module installs the package only when the app sets `mapo.ai`                                                                                                                                                                                                                             |
| Gateway status route        | ✅     | `GET /_mapo/ai/status` tells a signed-in user if they may use and administer the AI, the providers, models, limits and readers they get; admins also get the storage's state                                                                                                                      |
| Gateway authentication      | ✅     | The backend session, through `userInfoApi`; `mapo.ai.admin`, `mapo.ai.users` and the `mapo-ai:user` hook                                                                                                                                                                                          |
| Gateway run route           | ✅     | `POST /_mapo/ai/run` fills a record or extracts the records of a source, answering one outcome per field; prompt in layers, limits per user, audit of every call                                                                                                                                  |
| Gateway read route          | ✅     | `POST /_mapo/ai/read` reads a file into the text `run` takes: text, Markdown, JSON, HTML, CSV, XLSX, PDF; `useMapoAiRead()` sends a file from a page                                                                                                                                              |
| Readers the app replaces    | ✅     | `registerMapoAiReader()` replaces one of Mapo's readers or adds one; the `mapo-ai:read` hook touches up what is read; `mapo.ai.readers` turns one off                                                                                                                                             |
| Gateway link route          | ✅     | `POST /_mapo/ai/read/link` fetches the page of a link, refusing the server's own and private networks, and reads it as a file; on by default; `readLink()`                                                                                                                                        |
| Gateway search route        | ✅     | `POST /_mapo/ai/search`, off by default (`mapo.ai.search`): the model of a provider that searches proposes a record's pages, each one its search returned; audited with its searches                                                                                                              |
| Writing a record's texts    | ✅     | `run` with `task: "write"`, off by default (`mapo.ai.write`): the texts the operator asks for, each fact with its source (the material, a page of the search, the model's knowledge), checked and flagged, never applied silently; Magic Fill's Write tab, each text in the banner with its facts |
| A source's media            | ✅     | `read` and `read/link` give the media a source refers to, each with a ticket; `POST /_mapo/ai/media` fetches one, `media/check` takes the operator's file: checked by their bytes, images cleaned                                                                                                 |
| Media in Magic Fill         | ✅     | The AI picks a source's media for the record's media fields and keeps their places in rich text; each waits for the operator, who uploads it to the media library or reuses the one from the same address; for Write, the media the library has for the AI's words, one picked by the operator    |
| Reading PDFs                | ✅     | A PDF's text page by page, each page marked, a header's line once, its links; a scan, a password and too many pages said as such                                                                                                                                                                  |
| Reading images and scans    | 🔲     | No reader: an app registers its own; a transcription by a model is a proposal                                                                                                                                                                                                                     |
| Providers                   | ✅     | The `mock`; `openai` and `anthropic`, for the clouds' models; `ollama` and `openai-compatible`, on the app's own servers; and those an app registers                                                                                                                                              |
| Encrypted state storage     | ✅     | Mount `mapo-ai`, sealed with `NUXT_MAPO_AI_SECRET`; `run` writes its audit there                                                                                                                                                                                                                  |
| Cloud model providers       | ✅     | `openai` (Responses API) and `anthropic` (Messages API): strict structured outputs, an effort, an optional prompt cache, Anthropic's fallbacks                                                                                                                                                    |
| Keys on three levels        | ✅     | The user's own token where an admin allows it, the admins' keys for a user, a group or everyone, the project's; admins narrow the models                                                                                                                                                          |
| AI settings page            | ✅     | `/ai-settings` and `MapoAiSettings`: each user's provider, model, key, own token and check; the admins' keys and how the AI works                                                                                                                                                                 |
| AI usage                    | ✅     | On the AI settings page: calls, tokens and costs by user, model and day; the changes of keys and settings                                                                                                                                                                                         |
| Filling forms from a source | ✅     | `useMapoAiFill()` sends a detail's fields and backend schema to `run`, finds the related records, writes each verified value into an empty field, marks the others with their quotes; one session across answers                                                                                  |
| Magic Fill                  | ✅     | On every detail page: a panel (Extract and Write, text, files, links, Find on the web where the app turns it on, instructions, what is sent, the model); a banner with the call, summary, Undo all, Next to check and a preview; a list's items one by one; related records                       |
| Importing several entities  | 🔲     | Planned: one source split into records of several entities, reviewed in bulk                                                                                                                                                                                                                      |

---

## Not yet implemented 🔲

These features existed in Mapo v1 and are planned for v2 but have not been built yet.

### Standalone UIKit components

| Component            | Status | Description                                                          |
| -------------------- | ------ | -------------------------------------------------------------------- |
| `MapoLogoutButton`   | ✅     | Reusable logout button wrapping `useMapoAuth().logout()`             |
| `MapoSidebarProfile` | ✅     | User profile row (avatar + username + logout) for the sidebar footer |
| `MapoDropArea`       | ✅     | Generic drag-and-drop zone — shared by Form fields and Media Manager |
| `MapoLangSwitcher`   | ✅     | UI language selector — see [i18n](/modules/i18n)                     |
| `MapoPagePreview` 🔲 | 🔲     | Page/template preview panel                                          |

---

## Removed from v2 (intentional)

| v1 feature                                | Reason removed                                                                                                              |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `@mapomodule/routemeta` package           | `definePageMeta()` in Nuxt 4 natively supports arbitrary meta fields. No parser needed.                                     |
| `@mapomodule/integrations` adapter loader | In Nuxt 4, each integration is a standalone Nuxt module. A central loader is unnecessary abstraction.                       |
| `$mapo` global facade                     | Replaced by individual composables (`useMapoAuth`, `useCrud`, `useSnackStore`, etc.) — tree-shakable and TypeScript-native. |
| Axios                                     | Replaced by Nuxt's native `$fetch` / `ofetch`.                                                                              |
| Vuex                                      | Replaced by Pinia.                                                                                                          |
| `setToken` / client-stored JWT            | Sessions are HttpOnly cookies. No token ever reaches client JS.                                                             |
