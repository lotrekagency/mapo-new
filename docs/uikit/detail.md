# MapoDetail

`<MapoDetail>` is the admin record-edit shell. It owns the full CRUD lifecycle — fetch, save (PATCH or PUT), delete, validation, language tabs, unsaved-changes guard — and exposes a two-column layout (main + sticky sidebar) driven by `FieldDescriptor[]`.

## TL;DR

```vue
<script setup lang="ts">
import type { FieldDescriptor } from "mapomodule/types";

interface Article {
  id: number;
  slug: string;
  is_active: boolean;
  translations: Record<string, { title: string; body: string }>;
}

const route = useRoute();

const mainFields: FieldDescriptor<Article>[] = [
  { key: "title", type: "text", translatable: true, required: true },
  { key: "body", type: "editor", translatable: true },
];

const sidebarFields: FieldDescriptor<Article>[] = [
  { key: "slug", type: "text", required: true },
  { key: "is_active", type: "switch", label: "Active" },
];
</script>

<template>
  <MapoDetail
    endpoint="/api/articles"
    :id="route.params.id"
    :fields="mainFields"
    :sidebar-fields="sidebarFields"
    :languages="['it', 'en']"
    model-name="Article"
  />
</template>
```

The page now supports:

- Loading the record (or a blank model when `id === 'new'`)
- Saving via PATCH (diff only) or PUT (full body), depending on `usePatch`
- Saving + continuing on the same record
- Going back without losing unsaved edits (confirmation prompt)
- Deleting with confirmation
- Switching languages with a per-language error badge
- Surfacing 400 validation errors under the right field

---

## Props

| Prop                           | Type                             | Default       | Description                                                                                                                                                                                           |
| ------------------------------ | -------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `endpoint`                     | `string`                         | —             | REST endpoint for `useCrud`                                                                                                                                                                           |
| `id`                           | `string \| number`               | —             | Record id; pass `'new'` for create mode                                                                                                                                                               |
| `fields`                       | `FieldDescriptor<T>[]`           | —             | Body form fields. Optional only when `experimentalFieldsFromSchema` supplies them.                                                                                                                    |
| `experimentalFieldsFromSchema` | `boolean`                        | `false`       | Derive the body fields from the endpoint's OPTIONS response (a published `schema`, otherwise DRF metadata) when `fields` is not given.                                                                |
| `schemaFromMetadata`           | `(metadata) => JSONSchema`       | —             | Replaces how the OPTIONS response becomes the schema of the derived fields. Default: `metadataToJsonSchema`.                                                                                          |
| `schemaFieldOptions`           | `UseFormFromSchemaOptions`       | —             | Passed straight to `useFormFromSchema` when deriving.                                                                                                                                                 |
| `sidebarFields`                | `FieldDescriptor<T>[]`           | `[]`          | Sidebar form fields                                                                                                                                                                                   |
| `languages`                    | `string[]`                       | `[]`          | Translation language codes (e.g. `['it', 'en']`)                                                                                                                                                      |
| `modelName`                    | `string`                         | —             | Human-readable name for the page title                                                                                                                                                                |
| `sidebarCols`                  | `number`                         | `4`           | Sidebar column span on a 12-col grid                                                                                                                                                                  |
| `sticky`                       | `boolean`                        | `true`        | Keep the sidebar sticky while scrolling                                                                                                                                                               |
| `usePatch`                     | `boolean`                        | `true`        | Send PATCH (diff only) on update; otherwise PUT                                                                                                                                                       |
| `readonly`                     | `boolean`                        | `false`       | Force read-only mode                                                                                                                                                                                  |
| `registry`                     | `FieldRegistry`                  | auto-injected | Optional registry override                                                                                                                                                                            |
| `draft`                        | `boolean`                        | `false`       | Enable auto-save draft to localStorage, kept per user. Key is auto-generated as `${endpoint}:${id}`. Fields marked `noDraft` are left out; a new record is saved once it holds a value.               |
| `draftKey`                     | `string`                         | —             | Custom localStorage key for draft persistence; setting it also turns drafts on. Prefix: `mapo:draft:<user id>:`.                                                                                      |
| `multipart`                    | `"auto" \| "force" \| "disable"` | `"auto"`      | Controls multipart/form-data upload behaviour. `"auto"` uses multipart only when the model contains a `File` or `Blob`; `"force"` always uses it; `"disable"` never does.                             |
| `permissionModel`              | `string`                         | —             | Django model label (e.g. `"news.article"`). When set, save buttons are hidden if the user lacks `add_*` / `change_*`, and the delete card is hidden without `delete_*`. Superusers are never blocked. |
| `previewField`                 | `string`                         | —             | Model field that holds a public URL. When set a **Preview** button appears in the sidebar; clicking it opens a sandboxed iframe modal.                                                                |
| `forceLanguages`               | `string[]`                       | —             | Override the language list regardless of the `languages` prop, the endpoint's `lang_info` and `mapo.uikit.contentLanguages`. Useful for per-model language subsets.                                   |
| `annotations`                  | `FieldAnnotations`               | —             | Marks on the fields of the body and the sidebar forms, keyed by the path of the value. See [Field annotations](./form/annotations).                                                                   |
| `extensions`                   | `boolean \| string[]`            | `true`        | Which extensions registered with `defineDetailExtension()` the page shows: all, none (`false`) or the listed keys. See [Detail extensions](#how-to-add-an-action-to-every-detail-page).               |

The `registry` prop is optional — `<MapoDetail>` resolves `$mapoFormRegistry` automatically.

## Emits

| Event         | Payload                              | When                                                                                                                                |
| ------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `saved`       | the saved model                      | After a successful save                                                                                                             |
| `deleted`     | —                                    | After a successful delete                                                                                                           |
| `draft-found` | `(draft, savedAt, restore, discard)` | After fetch when a valid draft exists. The built-in banner handles this automatically; listen only for side-effects (e.g. a toast). |

---

## How to: create vs edit

The component decides based on the `id` value:

```vue
<!-- Edit -->
<MapoDetail :id="route.params.id" … />

<!-- Create -->
<MapoDetail id="new" … />
```

When `id === 'new'`, `<MapoDetail>` skips the initial fetch, starts with an empty model, and submits a POST to the endpoint on save. After creation it routes to the edit URL of the new record.

## How to: split fields between main and sidebar

```ts
const mainFields: FieldDescriptor<Article>[] = [
  { key: "title", type: "text", translatable: true, required: true },
  { key: "body", type: "editor", translatable: true },
];

const sidebarFields: FieldDescriptor<Article>[] = [
  { key: "is_active", type: "switch" },
  { key: "published_at", type: "datetime" },
  { key: "category", type: "fks", attrs: { endpoint: "/api/categories/" } },
];
```

```vue
<MapoDetail
  :fields="mainFields"
  :sidebar-fields="sidebarFields"
  :sidebar-cols="3"
  …
/>
```

The split is purely visual; both groups share the same model. `getPatch()` diffs across both.

## How to: derive the fields from the backend schema (experimental)

```vue
<MapoDetail
  endpoint="/api/articles/"
  :id="route.params.id"
  :experimental-fields-from-schema="true"
/>
```

With `experimentalFieldsFromSchema` on and no `fields` prop, `<MapoDetail>` builds the body form from the endpoint's `OPTIONS` response: the `schema` it publishes (camomilla >= 6.6), otherwise Django REST Framework's standard metadata (`actions.POST`). `schemaFieldOptions` is forwarded to `useFormFromSchema` untouched.

A derived form knows types, labels, relations and what is read-only — but nothing editorial: no tabs, no column widths, no rich-text vs textarea, no sidebar split, and no opinion about field order beyond the serializer's. Treat it as a scaffold to start from, not a finished panel.

- Works with a backend that publishes `schema` on OPTIONS, or with DRF's default metadata. DRF lists `actions.POST` only to users who can create: for the others the form has no derived fields.
- DRF calls relations `"type": "field"`, without an endpoint: they arrive as placeholder fields, edited as JSON, until you describe them ([Placeholders](/uikit/form/schema-to-form#placeholders)).
- An explicit `fields` prop always wins — the derived set never overrides a hand-built form.

To change how the response is read, pass `schemaFromMetadata`. Here a relation DRF does not describe becomes a picker:

```vue
<script setup lang="ts">
import { metadataToJsonSchema } from "@mapomodule/utils/jsonSchema";

const schemaFromMetadata = (metadata: Record<string, unknown>) =>
  metadataToJsonSchema(metadata, {
    property: (schema, _field, key) =>
      key === "category"
        ? {
            title: schema.title,
            type: "relation",
            endpoint: "/api/categories/",
          }
        : schema,
  });
</script>

<template>
  <MapoDetail
    endpoint="/api/articles/"
    :id="route.params.id"
    experimental-fields-from-schema
    :schema-from-metadata="schemaFromMetadata"
  />
</template>
```

The options of the normalizers are in [From DRF metadata and OpenAPI](/uikit/form/schema-to-form#from-drf-metadata-and-openapi).

## How to: handle multilingual content

```vue
<MapoDetail :languages="['it', 'en']" :fields="mainFields" … />
```

`<MapoDetailLangSwitch>` renders above the body. Each tab shows a red error badge when at least one field inside `translations.<lang>.*` has an error. The `?lang=` query param is kept in sync — language deep-links work out of the box.

**Many languages** — when the number of languages exceeds `langThreshold` (default `8`), a searchable `USelectMenu` appears next to the tab bar for quick navigation; the tabs stay. Up to the threshold, the tab bar is the only switcher. The threshold is configurable:

```vue
<!-- Add the select from 5 languages up -->
<MapoDetail :languages="langs" :lang-threshold="4" … />
```

Pass `:lang-threshold="0"` to always show the select, or `:lang-threshold="Infinity"` to never show it.

## How to: customize the sidebar buttons

The sidebar renders two separate areas:

1. **Action card** (`#side-buttons`) — Save, Save & continue, Back.
2. **Danger card** (`#side-danger`) — Delete, shown only for existing records, visually separated at the bottom of the sidebar.

**One action at a time.** From the click until its work is done, the button clicked shows a spinner and the others are disabled. Save and Delete then go back one step, and their work ends only when the previous page has replaced this one: until then `isSaving` and `isDeleting` stay `true`. If that navigation is cancelled, for example by the unsaved-changes guard, the buttons work again. Meanwhile the `save`, `deleteItem` and `back` bindings ignore further calls, so a custom button bound to them cannot save twice or go back two steps.

Override individual buttons with the matching slot:

```vue
<MapoDetail :id="id" :fields="fields">
  <template #button-save="{ save, isSaving, isDirty }">
    <UButton :loading="isSaving" :disabled="!isDirty" color="primary" @click="save">
      Save changes
    </UButton>
  </template>

  <!-- Override just the delete button inside the danger card -->
  <template #button-delete="{ deleteItem }">
    <UButton variant="ghost" color="error" @click="deleteItem">
      Move to trash
    </UButton>
  </template>
</MapoDetail>
```

Replace the whole action card (Save/Back) or the danger card entirely:

```vue
<!-- Replace Save/Back card -->
<template #side-buttons="{ save, back, isDirty, isSaving }">
  <UCard>
    <UButton :loading="isSaving" :disabled="!isDirty" block @click="save"
      >Publish</UButton
    >
    <UButton variant="ghost" block @click="back">Back</UButton>
  </UCard>
</template>

<!-- Hide the delete card: an element of your own (an empty slot keeps the built-in card) -->
<template #side-danger><span hidden /></template>
```

## How to: add custom sidebar / body sections

```vue
<MapoDetail :id="id" :fields="fields">
  <!-- Above body fields -->
  <template #body-top="{ model }">
    <UAlert v-if="model.is_outdated" color="warning" title="This article is outdated" />
  </template>

  <!-- Below body fields -->
  <template #body-bottom>
    <RelatedArticles :id="id" />
  </template>

  <!-- Sidebar header (above sidebar form) -->
  <template #side-top="{ model }">
    <UCard>
      <p class="text-sm">Author: <strong>{{ model.author_name }}</strong></p>
    </UCard>
  </template>

  <!-- Sidebar footer (below sidebar form) -->
  <template #side-bottom>
    <RevisionHistory :endpoint="`/api/articles/${id}/revisions/`" />
  </template>
</MapoDetail>
```

## How to: read the detail from a component inside it

A component rendered inside `<MapoDetail>`, in a slot, as a field or as an [extension](#how-to-add-an-action-to-every-detail-page), reads the detail with the auto-imported `useMapoDetail()` instead of receiving the same values again as props:

```ts
const detail = useMapoDetail<Article>(); // undefined outside a MapoDetail
```

| Member                                                   | Type                                                  | What it is                                                                       |
| -------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| `endpoint`, `id`, `isNew`                                | `ComputedRef`                                         | The record and where it lives                                                    |
| `modelName`, `permissionModel`                           | `ComputedRef<string \| null>`, `ComputedRef<string>`  | The props: the model's name for people, the model of the permissions             |
| `model`                                                  | `Ref<T>`                                              | The record being edited: write to it to change the values of the form            |
| `fields`, `sidebarFields`                                | `ComputedRef<AnyFieldDescriptor<T>[]>`                | The fields rendered: the props, or the ones derived from the schema              |
| `languages`, `currentLang`                               | `ComputedRef<string[]>`, `Ref<string>`                | The languages of the record, and the one being edited: write to it to switch     |
| `registry`                                               | `ComputedRef<FieldRegistry>`                          | The field registry the forms use                                                 |
| `errors`                                                 | read-only `Ref<Record<string, string[]>>`             | The server errors of the last save                                               |
| `readonly`, `isLoading`, `isSaving`, `isBusy`, `isDirty` | read-only refs                                        | The state, as the buttons see it                                                 |
| `annotations`                                            | `Ref<FieldAnnotations>`                               | Marks set from inside the detail (below)                                         |
| `extensions`                                             | `ComputedRef<boolean \| readonly string[]>`           | The extensions the page allows                                                   |
| `save(andBack?)`, `back()`                               | functions                                             | What the buttons do; ignored while a save, a delete or a navigation is under way |
| `metadata()`                                             | `() => Promise<Record<string, unknown> \| undefined>` | The endpoint's `OPTIONS` response, requested once per page (below)               |
| `schemaFromMetadata`                                     | `ComputedRef`                                         | The prop: how the page reads a schema from `OPTIONS`, when it has its own        |
| `onSaved(handler)`                                       | `(handler) => () => void`                             | Calls `handler(record)` after each save that succeeds, before the page moves     |
| `draft`                                                  | `{ part(key, part), touch() }`                        | The page's draft: a component keeps a state of its own in it (below)             |
| `revealField(path)`                                      | `(path) => Promise<boolean>`                          | Takes the operator to a field: opens its tab, group and item, and focuses it     |

**Know when the record is saved.** `onSaved(handler)` calls `handler` with the record the backend returned after each save that succeeds, before the page moves to a new record's address or goes back. It returns the function that removes it, and one registered in a component's setup goes with the component; a handler that throws leaves the save done. A component that writes into the form can end its work there, as [Magic Fill](/modules/ai#magic-fill) does with its marks.

**Keep a state of your own in the draft.** On a page with drafts (`draft` or `draftKey`), `draft.part(key, { save, restore })` keeps what a component knows beside the record's values: `save()` returns what to keep, as data `JSON.stringify()` can write, or `undefined` for nothing, and `restore(data)` puts it back when the operator restores the draft, after the values. The part's data follows the draft: it expires with it, goes when it is discarded or the record saved, and a part the draft holds nothing for gets `undefined`, to start again. When the state stands for something outside the draft that should go with it, such as files uploaded meanwhile, add `discard(data)`: it gets what the draft held for the part when the operator discards the draft instead of restoring it, once, and only when the draft holds something for the part; a draft that expires goes without it. A part registered after the draft was restored or discarded gets its data then, until the record is saved. A change of the record's values saves the draft by itself; after a change of the component's own state, call `draft.touch()`. A part saves the draft even when the record is unchanged, and leaving the page asks for confirmation only for the record's values. `data` comes back from the browser's storage, so read it as outside data. One key per detail: registering it again replaces the part, and the function `part()` returns removes it; one registered in a component's setup goes with the component. [Magic Fill](/modules/ai#magic-fill) keeps its session this way.

**Write the record and mark what you wrote.** A component can fill the form and show where its values come from, as an importer or an assistant does:

```ts
const detail = useMapoDetail<Article>()!;
detail.model.value.title = "Chi siamo";
detail.annotations.value = {
  ...detail.annotations.value,
  title: {
    label: "Imported from the old site",
    icon: "i-lucide-download",
    color: "info",
  },
};
```

These marks show with those of the `annotations` prop; on the same path the prop wins. Replace the map to change them, as with the prop. → [Field annotations](./form/annotations)

**Take the operator to a field.** `revealField(path)` asks the form that holds the field, the body's or the sidebar's, to open its tab, its group or sub-tab and its repeater item, then scrolls the field into view and puts the focus on its control, as a review's "next to check" does. The path is the one of the field's mark: `title`, `translations.it.title`, `blocks.0.title`. It resolves whether the control took the focus, and `false` for a field no form has or shows. → [Bring a field into view](./form/annotations#bring-a-field-into-view)

`useMapoAiFill()` of `@mapomodule/ai` (experimental) does this with the values a language model reads from a source: → [Fill a detail form](/modules/ai#fill-a-detail-form)

**One `OPTIONS` request per page.** `metadata()` returns the endpoint's `OPTIONS` response, requested once and shared: the detail asks for it to read the languages and, with `experimentalFieldsFromSchema`, the fields, and a component asking again gets the same answer without a new request. It is `undefined` when the endpoint has no `OPTIONS` metadata.

## How to: add an action to every detail page

`defineDetailExtension()`, called from a plugin, adds a component to every `<MapoDetail>` of the app without touching the pages: in `actions`, the sidebar card above Save, or in `body-top`, above the body form. The component reads the detail with `useMapoDetail()`.

```ts
// app/plugins/detail-actions.ts
export default defineNuxtPlugin(() => {
  defineDetailExtension({
    key: "duplicate",
    placement: "actions",
    component: () => import("~/components/DuplicateButton.vue"),
    visible: (detail) => !detail.isNew.value,
  });
});
```

| Option            | What it does                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------- |
| `key`             | Names the extension: registering a key again replaces it, and a page picks extensions by key |
| `placement`       | `"actions"` or `"body-top"`                                                                  |
| `component`       | The component, or a function that imports it                                                 |
| `visible(detail)` | Whether a page shows it; it receives the context. Default: always                            |
| `order`           | Order among the extensions of the same place, lower first. Default: `0`                      |

A page chooses the extensions it shows with the `extensions` prop:

```vue
<MapoDetail … :extensions="false" />
<!-- none -->
<MapoDetail … :extensions="['duplicate']" />
<!-- only these -->
```

- `defineDetailExtension()` returns a function that removes the extension: a page can register one while it is open and remove it in `onUnmounted`.
- The `side-buttons` slot replaces the card the `actions` extensions render in. To keep them in your own card, place `<MapoDetailExtensions placement="actions" />` in it.
- An extension is a plain component: it gets no props, and everything it needs comes from `useMapoDetail()`.
- With `mapo.ai`, [Magic Fill](/modules/ai#magic-fill) registers two extensions, `mapo-ai-magic-fill` in `actions` and `mapo-ai-magic-fill-summary` in `body-top`. A page that lists keys in `extensions` does not show them unless it lists them; `definePageMeta({ magicFill: false })` hides them on a page, and `definePageMeta({ magicFill: { evidence: false } })` asks the AI for no quotes there ([Ask for no quotes](/howto/magic-fill#ask-for-no-quotes)).

## How to: pass field-level slots through

`<MapoDetail>` forwards `field.<key>.*` and `group.<name>.*` slots to the inner `<MapoForm>` instances.

**Per-field sub-slots** — injected within the field's grid cell:

```vue
<!-- Append a button inside the slug field -->
<template #field.slug.append="{ model }">
  <UButton size="xs" @click="model.slug = slugify(model.title)">Auto</UButton>
</template>

<!-- Inject content before a field (within its column) -->
<template #field.excerpt.before>
  <p class="text-xs text-muted mb-1">Keep under 160 characters for SEO.</p>
</template>

<!-- Inject content after a field (within its column) -->
<template #field.excerpt.after>
  <UBadge>{{ model.excerpt?.length ?? 0 }}/160</UBadge>
</template>
```

**Per-group slots** — wrap an entire group card:

```vue
<!-- Banner above a named group -->
<template #group.seo.before>
  <UAlert
    color="info"
    title="SEO fields"
    description="Filled automatically if left blank."
  />
</template>

<!-- Content below a group card -->
<template #group.seo.after>
  <p class="text-xs text-muted">Changes apply on next publish.</p>
</template>
```

See [Form slots](./form/slots) for the complete list.

## How to: react to save / delete

```vue
<MapoDetail
  :id="id"
  :fields="fields"
  endpoint="/api/articles/"
  @saved="onSaved"
  @deleted="onDeleted"
/>

<script setup lang="ts">
function onSaved(article: Article) {
  // e.g. invalidate a cache, push analytics
  $analytics.track("article_saved", { id: article.id });
}
function onDeleted() {
  navigateTo("/articles");
}
</script>
```

## How to: enable draft auto-save

Pass `:draft="true"` to activate automatic draft persistence. The component debounces saves to localStorage every 2 s while the form is dirty and shows a built-in restore banner on the next load.

- **Per user.** The draft is stored under `mapo:draft:<user id>:`, with the id of the signed-in user (`anonymous` without one), so two accounts on one browser never see each other's drafts. A draft stored before drafts were kept per user cannot be told apart by account: it is removed when found, never offered. So give `useFormDraft()` keys of its own: one without `userId` under a detail's key would go too.
- **Without `noDraft` fields.** A field marked `noDraft`, in the body or in the sidebar, holds nothing in the draft wherever its value is: at its key, in every language of a translatable or `synci18n` field, in each item of a repeater that declares it. Nor does a value JSON cannot carry back as it was, such as a file not uploaded yet or a date: a restore never writes it back changed.
- **New records too.** A new record counts as edited once it holds a value it did not hold when the page opened: it is saved as a draft, and leaving it asks for confirmation. What the page, or a component inside it, sets up before is where the record starts. A blank text, an empty list or an empty object is no value; `false` and `0` are.

```vue
<MapoDetail
  :id="route.params.id"
  endpoint="/api/articles"
  :draft="true"
  :fields="fields"
/>
```

On the next page load a `UAlert` banner appears automatically offering **Restore** / **Discard**. No extra code needed.

**Custom key** — by default the key is `${endpoint}:${id}` (e.g. `/api/articles:42`). Override it when the default key is not unique enough; `draft-key` alone also turns drafts on:

```vue
<MapoDetail :draft="true" draft-key="article:42" … />
```

**Custom banner UI** — override the `draft-banner` slot to replace the default `UAlert`:

```vue
<MapoDetail :draft="true" …>
  <template #draft-banner="{ draftBanner }">
    <div v-if="draftBanner" class="my-banner">
      Draft from {{ draftBanner.savedAt.toLocaleString() }}
      <button @click="draftBanner.restore()">Restore</button>
      <button @click="draftBanner.discard()">Discard</button>
    </div>
  </template>
</MapoDetail>
```

**Hide the banner** — render an element of your own in the slot. An empty `<template #draft-banner />` does not hide it: Vue renders a slot's built-in content when the slot gives no element, and the comment a `v-if` leaves counts as none.

```vue
<template #draft-banner><span hidden /></template>
```

The draft is still saved and found, and `draft-found` still fires: a page without the banner restores the draft from there.

Drafts expire automatically after 24 h and are cleared from localStorage on successful save. A draft the page wrote also goes once the record is back as it was loaded; one from an earlier visit stays on offer until it is restored or discarded.

## How to: choose PATCH vs PUT

`usePatch` is `true` by default. `<MapoDetail>` sends only the diff between the loaded model and the current one (`getPatch()` from `useMapoForm`).

Disable when the backend cannot accept partial updates:

```vue
<MapoDetail :id="id" :fields="fields" :use-patch="false" />
```

---

## Slots reference

Every slot receives the same `slotBindings` object:

```ts
interface DetailSlotProps<T> {
  model: T;
  fields: AnyFieldDescriptor<T>[]; // the body fields rendered: the prop, or the ones derived from the schema
  sidebarFields: AnyFieldDescriptor<T>[];
  errors: Record<string, string[]>;
  currentLang: string;
  isNew: boolean;
  isLoading: boolean;
  isSaving: boolean; // from the click until the save is done; after save(true), until the page has gone back
  isDeleting: boolean; // from the confirmation until the delete is done and the page has gone back
  isDirty: boolean;
  readonly: boolean; // true when the form is read-only (forced or permission-denied)
  canDelete: boolean; // false when permissionModel is set and the user lacks delete_*
  draftBanner: {
    savedAt: Date;
    restore: () => void;
    discard: () => void;
  } | null;
  // The three actions ignore calls while a save, a delete or a navigation back is under way.
  save: (andBack?: boolean) => Promise<void>;
  deleteItem: () => Promise<void>;
  back: () => void;
}
```

| Slot                                                     | Replaces / adds                                                                                                                                            |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#draft-banner`                                          | The draft restore banner, when a draft is found. Replace it for a custom UI; to hide it, render your own element: an empty slot keeps the built-in banner. |
| `#title`                                                 | The page title                                                                                                                                             |
| `#body`                                                  | The entire body form (advanced — usually not needed)                                                                                                       |
| `#body-lang`                                             | The language switch above the body                                                                                                                         |
| `#body-top`                                              | Section above the body fields                                                                                                                              |
| `#body-bottom`                                           | Section below the body fields                                                                                                                              |
| `#side-buttons`                                          | The Save / Save & continue / Back action card                                                                                                              |
| `#button-save` / `#button-savecontinue` / `#button-back` | Single buttons inside the action card                                                                                                                      |
| `#side-top`                                              | Section above the sidebar form fields                                                                                                                      |
| `#side-bottom`                                           | Section below the sidebar form fields, above the danger card                                                                                               |
| `#side-danger`                                           | The danger card at the bottom (Delete button), for existing records only. To hide it, render your own element: an empty slot keeps the built-in card.      |
| `#button-delete`                                         | The Delete button inside `#side-danger`                                                                                                                    |
| `#field.<key>`                                           | Replace the entire field cell; the field's `visible` and `show` still apply to the cell                                                                    |
| `#field.<key>.before` / `#field.<key>.after`             | Content injected before / after the field widget within its grid column                                                                                    |
| `#field.<key>.label` / `.hint` / `.append` / `.prepend`  | UFormField sub-slots forwarded to `<MapoForm>`                                                                                                             |
| `#field.<key>.annotation`                                | Body of the popover of the field's [annotation](./form/annotations), forwarded to `<MapoForm>`                                                             |
| `#group.<name>.before` / `#group.<name>.after`           | Content injected before / after a named group card                                                                                                         |

## How to: gate with permissions

Pass the Django app-model label to automatically hide the save buttons and delete card for users who lack the necessary permissions:

```vue
<MapoDetail
  endpoint="/api/articles/"
  :id="route.params.id"
  :fields="fields"
  permission-model="news.article"
/>
```

Behaviour:

- **Create mode** (`id === 'new'`) — save buttons are hidden if the user lacks `add_article`.
- **Edit mode** — save buttons are hidden if the user lacks `change_article`.
- **Delete card** — hidden if the user lacks `delete_article`.
- Superusers bypass all permission checks.

The `readonly` and `canDelete` bindings are also exposed on every slot so you can conditionally render extra UI based on the effective permission:

```vue
<MapoDetail permission-model="news.article" …>
  <template #body-top="{ readonly }">
    <UAlert v-if="readonly" color="warning" title="Read-only — you don't have edit permission." />
  </template>
</MapoDetail>
```

---

## How to: preview the published page

Pass the model field that contains the public URL and a **Preview** button appears in the sidebar. Clicking it opens a sandboxed iframe so the editor can see the live page without leaving the admin:

```vue
<MapoDetail
  endpoint="/api/articles/"
  :id="route.params.id"
  :fields="fields"
  preview-field="absolute_url"
/>
```

The URL is read reactively from `model[previewField]`. If the value is `null`, empty, or not a string the button is not shown.

---

## How to: auto-derive languages from the backend

`<MapoDetail>` asks the endpoint to describe itself with a single `OPTIONS` call on mount — independently of the record fetch, so a create form gets its tabs too — and reads the language list from the `lang_info` of that response:

```vue
<!-- No :languages prop needed — derived from lang_info on OPTIONS -->
<MapoDetail endpoint="/api/articles/" :id="route.params.id" :fields="fields" />
```

Language priority chain:

1. `forceLanguages` prop (always wins)
2. `languages` prop (non-empty array)
3. `lang_info.languages` from the endpoint's OPTIONS response

The app's [`mapo.uikit.contentLanguages`](/uikit/form/i18n#how-to-limit-the-content-languages) then narrows the list from 2 or 3 and sets its order, so the detail opens on its first language; `forceLanguages` bypasses it.

`lang_info.languages` describes the **model**, not the site. `lang_info.site_languages` is context only and is **never** used: a model whose `lang_info.translatable` is `false`, or which has no `lang_info` at all, renders no language switcher. A multilingual site can still expose models nobody registered for translation, and tabs on those invite the editor to type values the backend drops on save.

**Behaviour change** — pages that relied on site-wide tabs appearing for every model must now pass `languages` or `forceLanguages` explicitly.

Use `forceLanguages` when you need to restrict the editor to a subset of the site languages for a specific model:

```vue
<!-- Only English and Italian, regardless of the backend language list -->
<MapoDetail :force-languages="['en', 'it']" … />
```

---

## How to: control multipart uploads

`multipart` defaults to `"auto"` — the component detects `File` / `Blob` values in the model and switches to `multipart/form-data` automatically. Override when needed:

```vue
<!-- Always use multipart (e.g. model has a file field not detectable as File) -->
<MapoDetail multipart="force" … />

<!-- Never use multipart (e.g. backend only accepts JSON) -->
<MapoDetail multipart="disable" … />
```

---

## Pitfalls

- **`id` prop expects `'new'`, not `0` or `null`** — for create mode, pass the literal string. Nuxt's route param will already be `'new'` if you wire the URL as `/articles/new`.
- **PATCH semantics** — the diff is computed against the snapshot taken at fetch time. If something else mutates `model` outside `<MapoDetail>` (e.g. a parent component), the diff may include unintended changes.
- **Leaving with unsaved edits** — the guard hooks both `onBeforeRouteLeave` and `window.beforeunload`, on new records too once they hold a value. Avoid replacing `<MapoDetail>` in tests with a stub that does not propagate the `isDirty` state, or you will lose the warning.
- **Sidebar errors** — sidebar fields share the same error map as the body. A 400 on a sidebar field renders inside the sidebar form, not the body — keep the descriptor `key` consistent with the API payload so the matcher finds it.
