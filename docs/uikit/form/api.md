# Form Engine — Component API Reference

Complete props, emits, slots, and exposed methods for all Form Engine components and field types.

---

## MapoForm

The main form renderer. Takes a descriptor array and a model, then renders the appropriate field components.

Descriptor typing guidance:

- Use `FieldDescriptor<T>[]` when the form uses only built-in field types. This keeps strict compile-time checks on `attrs` and catches typos early.
- Use `AnyFieldDescriptor<T>[]` only when the form includes custom field types.
- `AnyFieldDescriptor` does **not** prove that a field type is present in the registry. Registry resolution is runtime behavior; unresolved types render `MapoUnknownField` instead of crashing.

### Props

| Prop           | Type                       | Default        | Description                                                                                                      |
| -------------- | -------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------- |
| `modelValue`   | `T`                        | — **required** | The form data object (v-model).                                                                                  |
| `fields`       | `AnyFieldDescriptor<T>[]`  | — **required** | Array of field descriptors defining the form layout.                                                             |
| `errors`       | `Record<string, string[]>` | `{}`           | Server-side validation errors keyed by field path.                                                               |
| `languages`    | `string[]`                 | `[]`           | Available language codes for translated fields.                                                                  |
| `currentLang`  | `string`                   | `''`           | Active language code. Controlled externally (by `MapoDetail`).                                                   |
| `readonly`     | `boolean`                  | `false`        | Make all fields read-only.                                                                                       |
| `immediate`    | `boolean`                  | `false`        | Run client validators immediately without waiting for the first submit.                                          |
| `notifyErrors` | `boolean`                  | `true`         | Show a toast for server-side field errors. Set to `false` on a secondary form that shares another form's errors. |
| `registry`     | `FieldRegistry`            | —              | Field component registry. Auto-injected from `$mapoFormRegistry` if omitted.                                     |

### Emits

| Event               | Payload | Description                                                                                    |
| ------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| `update:modelValue` | `T`     | Emitted whenever a field changes, with `modelValue` itself: the fields write into it in place. |

### Slots

| Slot          | Description                                                                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `field.{key}` | Override the rendering of a specific field. Receives `{ field: FieldDescriptor, model: T \| undefined, currentLang: string }`. The field's `visible` and `show` still apply to the grid cell the slot fills. |

### Exposed Methods

| Method           | Signature                                                                        | Description                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `submit`         | `(handler: (payload, isNew) => Promise<void>, isNew?: boolean) => Promise<void>` | Run all validators; on success call `handler` with the full model (`isNew=true`) or the diff patch (`isNew=false`). |
| `validateClient` | `() => { valid: boolean; errors: Record<string, string> }`                       | Run all synchronous client validators. Returns `valid` and a map of field errors.                                   |
| `resetDirty`     | `() => void`                                                                     | Reset the dirty-tracking baseline (call after a successful save).                                                   |
| `getPatch`       | `() => Partial<T>`                                                               | Return only the fields changed since the last `resetDirty`.                                                         |
| `isDirty`        | `Ref<boolean>`                                                                   | Reactive flag — `true` when any field has changed since the last baseline.                                          |
| `isLoading`      | `Ref<boolean>`                                                                   | Reactive flag — `true` while the `submit` handler is executing.                                                     |

---

## MapoFormField

Low-level wrapper that resolves a `FieldDescriptor` to its registered component, handles label, hints, errors, and slot injection.

### Props

| Prop         | Type                 | Default        | Description                     |
| ------------ | -------------------- | -------------- | ------------------------------- |
| `descriptor` | `AnyFieldDescriptor` | — **required** | The field configuration object. |

### Slots

| Slot                  | Description                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `field.{key}.label`   | Override the field label. Receives `{ descriptor, label, model, currentLang }`.            |
| `field.{key}.before`  | Content rendered before the field wrapper. Receives `{ descriptor, model, currentLang }`.  |
| `field.{key}.prepend` | Content prepended inside the field control. Receives `{ descriptor, model, currentLang }`. |
| `field.{key}.append`  | Content appended inside the field control. Receives `{ descriptor, model, currentLang }`.  |
| `field.{key}.hint`    | Override the hint text. Receives `{ descriptor, model, currentLang }`.                     |
| `field.{key}.after`   | Content rendered after the field wrapper. Receives `{ descriptor, model, currentLang }`.   |

---

## MapoFormGroup

Collapsible card that groups related fields under a heading, with an optional sub-tab bar. The card shows only while one of its fields does (→ [Tab and group layout](./index.md#tab-and-group-layout)).

### Props

| Prop              | Type                                | Default                  | Description                                                                                                                                           |
| ----------------- | ----------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`            | `string`                            | — **required**           | Group identifier.                                                                                                                                     |
| `label`           | `string`                            | —                        | Group heading label.                                                                                                                                  |
| `fields`          | `AnyFieldDescriptor[]`              | — **required**           | Fields of the group outside any sub-tab, in a 12-column grid above the sub-tab bar.                                                                   |
| `subtabs`         | `Map<string, AnyFieldDescriptor[]>` | —                        | Sub-tab name → its fields, shown as a tab bar inside the card (`MapoForm` builds it from `subtab`). A sub-tab with no field to show leaves the bar.   |
| `initialExpanded` | `boolean`                           | module `groups.expanded` | Whether the group starts expanded. When omitted, the module option [`groups.expanded`](./index.md#tab-and-group-layout) decides (defaults to `true`). |

---

## MapoFormFlatSection

Flat grid layout for fields that belong to no group. Renders fields in a 12-column grid and provides the same field-expand overlay as `MapoFormGroup` — without a collapsible heading. A field hidden by `visible` or `show` takes its grid cell with it; with no field to show, the grid goes too.

Used internally by `MapoForm` and `MapoFormTabs` for the fields that have no `group`, one grid per tab.

### Props

| Prop     | Type                   | Default        | Description                   |
| -------- | ---------------------- | -------------- | ----------------------------- |
| `fields` | `AnyFieldDescriptor[]` | — **required** | Fields to render in the grid. |

### Slots

Forwards all `field.*` slot names to each `MapoFormField` child (same forwarding contract as `MapoFormGroup`).

---

## MapoFormTabs

Tab-based layout for organizing fields into named sections.

### Props

| Prop   | Type         | Default        | Description                                          |
| ------ | ------------ | -------------- | ---------------------------------------------------- |
| `tabs` | `TabEntry[]` | — **required** | Tab definitions. Each entry has `{ label, fields }`. |

---

## MapoFocusPortal

Full-screen overlay for editing a Repeater item in focus mode. Mount once inside your default layout.

### Props / Emits / Slots

None — it shows the item that `useFocusMode().enter()` opened; each repeater item calls it from its maximize button.

---

## MapoUnknownField

Fallback field rendered when no matching component is found in the registry.

### Props

| Prop         | Type              | Default        | Description                |
| ------------ | ----------------- | -------------- | -------------------------- |
| `modelValue` | `unknown`         | — **required** | Current value.             |
| `descriptor` | `FieldDescriptor` | — **required** | Field descriptor.          |
| `errors`     | `string[]`        | —              | Validation error messages. |
| `readonly`   | `boolean`         | —              | Read-only mode.            |
| `disabled`   | `boolean`         | —              | Disabled mode.             |

### Emits

| Event               | Payload   | Description              |
| ------------------- | --------- | ------------------------ |
| `update:modelValue` | `unknown` | Emitted on value change. |

---

## Field Components

All field components share the same base interface:

```ts
Props: { modelValue, descriptor, errors?, readonly?, disabled? }
Emits: { 'update:modelValue': value }
```

### MapoDateField

Date-only picker. Serializes as `YYYY-MM-DD`. Its button writes the date the way the active language does: `04/12/2026` in Italian, `12/04/2026` in English. Days before `attrs.min` or after `attrs.max` cannot be picked; a bound may also be an ISO datetime, whose day counts.

| Prop         | Type             | Description                |
| ------------ | ---------------- | -------------------------- |
| `modelValue` | `unknown`        | ISO date string or `null`. |
| `descriptor` | `DateDescriptor` | Field configuration.       |

### MapoTimeField

Time-only input (`UInputTime`) on a 24-hour clock: hours and minutes by default, stored as `HH:MM`, or `null` once the input is emptied. It reads `HH:MM`, `HH:MM:SS` and `HH:MM:SS.ffffff` (the way Django REST Framework returns a `TimeField`), and the time part of an ISO datetime. The units the input does not show are not kept: by the minute, an edit drops the seconds. `passthrough: { hourCycle: 12 }` shows a 12-hour clock; the stored value stays on 24 hours.

| Prop         | Type             | Description            |
| ------------ | ---------------- | ---------------------- |
| `modelValue` | `unknown`        | Time string or `null`. |
| `descriptor` | `DateDescriptor` | Field configuration.   |

#### `descriptor.attrs`

| Key           | Type                             | Default    | Description                                                        |
| ------------- | -------------------------------- | ---------- | ------------------------------------------------------------------ |
| `min`         | `string`                         | —          | Earliest time, `HH:MM` or `HH:MM:SS`: an earlier one shows in red. |
| `max`         | `string`                         | —          | Latest time, like `min`.                                           |
| `granularity` | `'hour' \| 'minute' \| 'second'` | `'minute'` | Units of the input, stored as `HH:00`, `HH:MM` or `HH:MM:SS`.      |

### MapoDateTimeField

Combined date + time picker with optional timezone handling (`naive` / `utc`): a calendar with a time input below it (`UInputTime` on a 24-hour clock, hours and minutes by default, like the label of the trigger). The trigger writes the date the way the active language does, then the time: `04/12/2026 14:30` in Italian, `12/04/2026 14:30` in English. Changing the date keeps the time and changing the time keeps the date; a time set before any date goes on today's date. While the time input has an empty segment the stored value does not change; the clear button empties the field. The units the time input does not show are stored as zero: by the minute, an edit drops the seconds.

| Prop         | Type             | Description                                             |
| ------------ | ---------------- | ------------------------------------------------------- |
| `modelValue` | `unknown`        | ISO datetime string or `null`.                          |
| `descriptor` | `DateDescriptor` | Field configuration. `attrs.tz` controls timezone mode. |

#### `descriptor.attrs`

| Key           | Type                             | Default    | Description                                                                                                                                      |
| ------------- | -------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tz`          | `'naive' \| 'utc'`               | `'naive'`  | Timezone handling mode.                                                                                                                          |
| `min`         | `string`                         | —          | Earliest value: a day, whose earlier days cannot be picked, or an ISO datetime that also bounds the time on its day. Read like the value (`tz`). |
| `max`         | `string`                         | —          | Latest value, like `min`; a day alone leaves that whole day.                                                                                     |
| `granularity` | `'hour' \| 'minute' \| 'second'` | `'minute'` | Units of the time input; the others are stored as zero.                                                                                          |

### MapoColorField

Hex input (`UInput`) with a swatch in front that opens `UColorPicker` in a popover, and a clear button at the end. Stores `#rrggbb` in lower case, or `null` once emptied. Typing stores a color once its six digits are there; three digits become six, and text that is not a color gives way to the stored value, when the input is left. A value in another form (`#00DC82`, `red`) shows as it is and is stored again only once edited.

| Prop         | Type              | Description                 |
| ------------ | ----------------- | --------------------------- |
| `modelValue` | `unknown`         | Hex color string or `null`. |
| `descriptor` | `ColorDescriptor` | Field configuration.        |

---

### MapoSeoPreview

SEO metadata editor with live SERP preview.

| Prop         | Type            | Description                            |
| ------------ | --------------- | -------------------------------------- |
| `modelValue` | `unknown`       | `{ title?, description?, permalink? }` |
| `descriptor` | `SeoDescriptor` | Field configuration.                   |

---

### MapoFileField

File upload field with current-file preview, remove button, and optional image thumbnail. Replaces the plain `<input type="file">` used for the `'file'` registry type.

| Prop         | Type             | Description                               |
| ------------ | ---------------- | ----------------------------------------- |
| `modelValue` | `unknown`        | A `File` object, a URL string, or `null`. |
| `descriptor` | `FileDescriptor` | Field configuration.                      |

#### `descriptor.attrs`

| Key       | Type     | Default | Description                                                                                  |
| --------- | -------- | ------- | -------------------------------------------------------------------------------------------- |
| `accept`  | `string` | —       | MIME type filter forwarded to the `<input>` (e.g. `'image/*'`).                              |
| `maxSize` | `number` | —       | Accepted by the type, but the field does not read it: the size is neither checked nor shown. |

When `modelValue` is a URL string ending in an image extension (`.jpg`, `.png`, `.webp`, etc.) a thumbnail is shown alongside the filename.

---

### MapoWygEditor

WYSIWYG rich-text editor powered by Tiptap v2. Its value is the editor's HTML; the HTML it receives is sanitized before the editor loads it.

| Prop         | Type               | Description          |
| ------------ | ------------------ | -------------------- |
| `modelValue` | `unknown`          | HTML string.         |
| `descriptor` | `EditorDescriptor` | Field configuration. |

The **Insert image** button opens `MapoMediaManagerDialog` when `@mapomodule/uikit` is installed, and is disabled otherwise. A read-only or disabled field disables the toolbar and the editing; the source toggle stays active.

#### `descriptor.attrs`

| Key          | Type                  | Default | Description                                                                                                                                                                                                                       |
| ------------ | --------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extensions` | `unknown[]`           | `[]`    | Tiptap v2 extensions loaded after the built-in ones (StarterKit, Link, Underline, Image).                                                                                                                                         |
| `source`     | `boolean`             | `true`  | Adds an HTML source toggle at the end of the toolbar; what the source view saves is sanitized and normalized. The default comes from the module option `editor.source`. See [HTML source view](./add-fields.md#html-source-view). |
| `textAlign`  | `boolean`             | `false` | Adds left, centre and right alignment buttons and loads Tiptap's TextAlign. The default comes from the module option `editor.textAlign`. See [Text alignment](./add-fields.md#text-alignment).                                    |
| `toolbar`    | `EditorToolbarItem[]` | `[]`    | Buttons after the built-in ones, past a separator. See [Custom toolbar buttons](./add-fields.md#custom-toolbar-buttons).                                                                                                          |

---

### MapoMapField

Geographic coordinate picker with a Leaflet map and manual lat/lng inputs.

| Prop         | Type            | Description                            |
| ------------ | --------------- | -------------------------------------- |
| `modelValue` | `unknown`       | `{ lat: number, lng: number } \| null` |
| `descriptor` | `MapDescriptor` | Field configuration.                   |

#### `descriptor.attrs`

| Key          | Type     | Default | Description                                 |
| ------------ | -------- | ------- | ------------------------------------------- |
| `defaultLat` | `number` | `41.9`  | Initial map latitude when no value is set.  |
| `defaultLng` | `number` | `12.5`  | Initial map longitude when no value is set. |
| `zoom`       | `number` | `6`     | Initial map zoom level.                     |

---

### MapoFksField

Foreign key selector with remote search. Supports single and multi-select.

| Prop         | Type            | Description                                     |
| ------------ | --------------- | ----------------------------------------------- |
| `modelValue` | `unknown`       | Selected item object, array of items, or ID(s). |
| `descriptor` | `FksDescriptor` | Field configuration.                            |

#### `descriptor.attrs`

| Key            | Type      | Default        | Description                                                                                                     |
| -------------- | --------- | -------------- | --------------------------------------------------------------------------------------------------------------- |
| `endpoint`     | `string`  | — **required** | API endpoint for option search. Relative paths (no leading `/`) are automatically normalized by prepending `/`. |
| `itemText`     | `string`  | `'name'`       | Model field to display as label.                                                                                |
| `itemValue`    | `string`  | `'id'`         | Model field to use as value.                                                                                    |
| `multiple`     | `boolean` | `false`        | Allow multi-selection.                                                                                          |
| `returnObject` | `boolean` | `true`         | Emit the full object instead of only the ID.                                                                    |

---

### MapoRepeater

Dynamic list field with drag-and-drop reordering, bulk selection, duplication, and focus mode.

Each item's header holds its template's name and its `previewLabel` on one line, and so do the mini-card's title and subtitle. A text too long for the line is cut with an ellipsis, and an info icon beside it shows it whole in a tooltip.

The mini-card's `thumbnail` is an image URL (a `data:` URL too) or a media (`MediaItem`). A media shows as in the media fields, through `MapoMediaPreview` from `@mapomodule/uikit`: an image loads its `thumbnail`, and its `file` when it has none ([Thumbnails](../media.md#thumbnails)). Without `@mapomodule/uikit` a media shows no image.

| Prop         | Type                 | Description            |
| ------------ | -------------------- | ---------------------- |
| `modelValue` | `unknown`            | Array of item objects. |
| `descriptor` | `RepeaterDescriptor` | Field configuration.   |

#### `descriptor.attrs`

| Key                 | Type                                                         | Default     | Description                                                                                                                    |
| ------------------- | ------------------------------------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `templates`         | `Record<string, FieldDescriptor[] \| RepeaterTemplate>`      | —           | Named templates (one per item type). A value is a bare field array or a [`RepeaterTemplate`](#repeatertemplate).               |
| `picker`            | `'auto' \| 'select' \| 'modal'`                              | `'auto'`    | How the user chooses a template on add: dropdown, block gallery modal, or `auto` (modal when there are more than 3 templates). |
| `templateImageFit`  | `RepeaterImageFit`                                           | `'contain'` | How the templates' preview images fit the picker cards (CSS `object-fit`). A template's own `imageFit` wins.                   |
| `previewLabel`      | `(item, index) => string`                                    | —           | Callback to generate an item's collapsed preview label.                                                                        |
| `defaultExpanded`   | `boolean`                                                    | `false`     | Start all items expanded.                                                                                                      |
| `allowDuplicate`    | `boolean`                                                    | `true`      | Show the Duplicate action on each item.                                                                                        |
| `showPositionField` | `boolean`                                                    | `false`     | Show a numeric position input in each item's header for explicit reordering.                                                   |
| `minItems`          | `number`                                                     | —           | Minimum number of items (validated on submit).                                                                                 |
| `maxItems`          | `number`                                                     | —           | Maximum number of items (Add button hidden when reached).                                                                      |
| `confirmDelete`     | `boolean`                                                    | `true`      | Show a confirmation dialog before deleting an item.                                                                            |
| `miniCard`          | `(item, idx) => { title, subtitle, thumbnail, statusColor }` | —           | Config for the compressed mini-card view. `thumbnail` is an image URL, or a media shown like in the media fields.              |
| `compressThreshold` | `number`                                                     | `3`         | Number of items above which the list switches to mini-card view.                                                               |

#### `RepeaterTemplate`

Exported from `@mapomodule/form/types`. Presentation metadata for a template, used by the select and the block picker.

| Key           | Type                | Default                                             | Description                                                                                                                                                             |
| ------------- | ------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fields`      | `FieldDescriptor[]` | — **required**                                      | Field descriptors of the block.                                                                                                                                         |
| `label`       | `string`            | template key                                        | Human-readable name.                                                                                                                                                    |
| `description` | `string`            | —                                                   | Short explanation of what the block is for.                                                                                                                             |
| `icon`        | `string`            | —                                                   | Iconify name (e.g. `i-lucide-image`). Preview fallback and icon in the item header badge.                                                                               |
| `image`       | `string`            | —                                                   | Preview image URL for the picker card. Takes precedence over `wireframe` and `icon`.                                                                                    |
| `imageFit`    | `RepeaterImageFit`  | the repeater's `templateImageFit`, else `'contain'` | How `image` fits the card: `'contain'` shows the whole image, `'cover'` fills the card and crops the edges; also `'fill'`, `'none'`, `'scale-down'` (CSS `object-fit`). |
| `wireframe`   | `boolean`           | —                                                   | Draw a schematic preview from the template fields (used when there is no `image`).                                                                                      |
| `category`    | `string`            | —                                                   | Group name: the picker shows one filter chip per category.                                                                                                              |

---

## MapoRepeaterBlockPicker

Modal gallery used by `MapoRepeater` to choose a template when adding an item. It has a search box, category chips and one card per template; the card preview is `image` (fitted with `imageFit`, `contain` by default), else `wireframe`, else `icon`. Internal to the repeater: you configure it through `attrs.picker` and `RepeaterTemplate`.

### Props

| Prop        | Type               | Default        | Description                                                                            |
| ----------- | ------------------ | -------------- | -------------------------------------------------------------------------------------- |
| `templates` | `PickerTemplate[]` | — **required** | Normalized templates (`key`, `label`, `fields`, plus the `RepeaterTemplate` metadata). |
| `disabled`  | `boolean`          | —              | Disable the cards (e.g. `maxItems` reached).                                           |
| `open`      | `boolean`          | `false`        | `v-model:open` — modal visibility.                                                     |

### Emits

| Event    | Payload                          | Description                                                                                  |
| -------- | -------------------------------- | -------------------------------------------------------------------------------------------- |
| `select` | `key: string, keepOpen: boolean` | A card was chosen. `keepOpen` is `true` when Shift was held, to add several blocks in a row. |

---

## MapoRepeaterItem

Single item inside a `MapoRepeater`. Handles both full-form and mini-card views. A field hidden by `visible` or `show` takes its grid cell with it; with no field to show, the item keeps only its header.

### Props

| Prop                 | Type                       | Default        | Description                                        |
| -------------------- | -------------------------- | -------------- | -------------------------------------------------- |
| `item`               | `Record<string, unknown>`  | — **required** | Item data.                                         |
| `fields`             | `FieldDescriptor[]`        | — **required** | Item form fields.                                  |
| `index`              | `number`                   | — **required** | Item index in the parent array.                    |
| `errorPrefix`        | `string`                   | — **required** | Error key prefix (e.g. `'items.0'`).               |
| `parentErrors`       | `Record<string, string[]>` | — **required** | Errors from the parent form.                       |
| `languages`          | `string[]`                 | — **required** | Language codes.                                    |
| `currentLang`        | `string`                   | — **required** | Active language.                                   |
| `readonly`           | `boolean`                  | — **required** | Read-only mode.                                    |
| `registry`           | `FieldRegistry`            | — **required** | Field registry.                                    |
| `previewLabel`       | `(item, index) => string`  | —              | Callback to generate the collapsed preview label.  |
| `defaultExpanded`    | `boolean`                  | — **required** | Initial expanded state.                            |
| `allowDuplicate`     | `boolean`                  | —              | Show Duplicate action.                             |
| `repeaterDescriptor` | `RepeaterDescriptor`       | —              | Parent repeater descriptor (for mini-card config). |
| `totalItems`         | `number`                   | —              | Total number of items in the parent repeater.      |
| `selected`           | `boolean`                  | —              | Whether this item is bulk-selected.                |
| `selectionMode`      | `boolean`                  | —              | Whether bulk selection mode is active.             |
| `templateLabel`      | `string`                   | —              | Template name, shown as a badge in the header.     |
| `templateIcon`       | `string`                   | —              | Iconify name shown in the template badge.          |

### Emits

| Event           | Payload                   | Description                         |
| --------------- | ------------------------- | ----------------------------------- |
| `update:item`   | `Record<string, unknown>` | Item data changed.                  |
| `delete`        | —                         | Delete this item.                   |
| `duplicate`     | —                         | Duplicate this item.                |
| `move-up`       | —                         | Move this item one position up.     |
| `move-down`     | —                         | Move this item one position down.   |
| `move-to`       | `index: number`           | Move this item to a specific index. |
| `toggle-select` | —                         | Toggle bulk-selection of this item. |

### Slots

| Slot      | Description                                |
| --------- | ------------------------------------------ |
| `actions` | Custom action buttons in the item toolbar. |

---

## NUI Wrapper Fields

Thin wrappers around Nuxt UI primitives that integrate with the form registry system. They inherit all attributes and props from the underlying Nuxt UI component.

| Component       | Wraps         | Registry keys                            | Notes                                                                                                                       |
| --------------- | ------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `NuiInput`      | `UInput`      | `'text'`, `'email'`, `'url'`, `'number'` | `number`/`email`/`url` set the native `type` via registry `attrs`.                                                          |
| `NuiTextarea`   | `UTextarea`   | `'textarea'`                             |                                                                                                                             |
| `NuiSlider`     | `USlider`     | `'slider'`                               |                                                                                                                             |
| `NuiCheckbox`   | `UCheckbox`   | `'boolean'`                              |                                                                                                                             |
| `NuiSwitch`     | `USwitch`     | `'switch'`                               |                                                                                                                             |
| `NuiSelectMenu` | `USelectMenu` | `'select'`                               | Accepts `items` (`{ label, value }` or strings) and legacy `options` (`{ text, value }`); shapes are normalised internally. |
