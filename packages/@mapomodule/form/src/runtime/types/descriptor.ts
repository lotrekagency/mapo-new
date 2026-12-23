import type { Component } from "vue";
import type { MediaItem } from "./media.js";

/** Lookup table for decrementing depth at compile time. */
type Prev = [never, 0, 1, 2, 3, 4];

/**
 * Recursively builds all valid dotted-path keys of T up to depth D.
 * Arrays are not expanded — repeater items declare their own nested `fields`.
 * When T is the default `Record<string, unknown>`, this resolves to `string`
 * so untyped field arrays remain unconstrained.
 */
export type DeepKeyOf<T, D extends number = 4> = [D] extends [never]
  ? never
  : T extends object
    ? {
        [K in keyof T & string]:
          | K
          | (NonNullable<T[K]> extends unknown[]
              ? never
              : NonNullable<T[K]> extends object
                ? `${K}.${DeepKeyOf<NonNullable<T[K]>, Prev[D]>}`
                : never);
      }[keyof T & string]
    : never;

/**
 * All field types recognised by the default Mapo form registry.
 * Use {@link FieldType} when you need to accept custom (string) types too.
 */
export enum KnownFieldType {
  Text = "text",
  Textarea = "textarea",
  Email = "email",
  Url = "url",
  Number = "number",
  Boolean = "boolean",
  Switch = "switch",
  Slider = "slider",
  Color = "color",
  File = "file",
  Select = "select",
  Fks = "fks",
  M2m = "m2m",
  Date = "date",
  Time = "time",
  Datetime = "datetime",
  Editor = "editor",
  Seo = "seo",
  Map = "map",
  Repeater = "repeater",
  Media = "media",
  MediaM2m = "media-m2m",
  EnhancedMedia = "enhanced-media",
}

/**
 * Accepts any {@link KnownFieldType} value **or** an arbitrary string for custom types
 * registered by the consumer via `defineFormField()` or `nuxt.config`.
 */
export type FieldType = `${KnownFieldType}` | (string & {});

/**
 * Custom get/set accessor pair for a field.
 * Use this to redirect reads/writes to a different model path or to apply
 * a transformation (e.g. serialise a Date object to an ISO string).
 */
export interface FieldAccessor<TValue = unknown, TModel = unknown> {
  get?: (ctx: { model: TModel; val: TValue; lang?: string }) => TValue;
  set?: (ctx: { model: TModel; val: TValue; lang?: string }) => TValue;
}

/**
 * Common properties shared by every field descriptor.
 * All concrete descriptor types extend this interface.
 */
interface FieldBase<T> {
  /** Model key. Accepts a direct `keyof T` or a dotted path up to 4 levels deep (e.g. `"data.hero.title"`). */
  key: DeepKeyOf<T>;
  /** Human-readable label displayed above the field. */
  label?: string;
  /** Adds a required validation rule and marks the field visually. */
  required?: boolean;
  /** Renders the field in read-only mode (no user input allowed). */
  readonly?: boolean;
  /**
   * `v-if` predicate — when `false`, removes the field from the DOM. Its grid
   * cell in a form section, group, sub-tab or repeater item goes with it, so it
   * leaves no gap. Inside a repeater item, `model` is the item.
   */
  visible?: (ctx: { model: T }) => boolean;
  /**
   * `v-show` predicate — when `false`, hides the field and its grid cell in a
   * form section, group, sub-tab or repeater item; the field stays mounted and
   * keeps its state. Inside a repeater item, `model` is the item.
   */
  show?: (ctx: { model: T }) => boolean;
  /** Callback fired after the field value changes. */
  onChange?: (ctx: { model: T; val: unknown }) => void;
  /**
   * Synchronous client-side validation.
   * Return `null` if the value is valid, or an error message string otherwise.
   * The first argument is the current field value, typed as the union of all
   * model values (plus `null` / `undefined`) so TypeScript can contextually type
   * the callback parameter without falling back to implicit `any`.
   */
  validate?: (
    val: T[keyof T & string] | null | undefined,
    ctx: { model: T },
  ) => string | null;
  /**
   * Asynchronous validation (e.g. uniqueness check, server-side rule).
   * Runs debounced after every value change.
   * Return `null` if valid, or an error message string otherwise.
   */
  validateAsync?: (
    val: T[keyof T & string] | null | undefined,
    ctx: { model: T },
  ) => Promise<string | null>;
  /** Debounce delay in milliseconds for `validateAsync`. Default: `600`. */
  validateAsyncDebounce?: number;
  /** Custom get/set accessor. Overrides the registry-level accessor for this field. */
  accessor?: FieldAccessor;
  /** When `true`, reads/writes `model.translations[currentLang][key]` instead of `model[key]`. */
  translatable?: boolean;
  /** When `true`, propagates the value to all available language translations simultaneously. */
  synci18n?: boolean;
  /** Group name. Fields sharing the same group are rendered inside a collapsible group card. */
  group?: string;
  /**
   * Sub-tab name inside the group card. When set, the field is placed in a
   * tab bar rendered within its parent group card. Requires `group` to be set.
   *
   * @example
   * { group: 'seo', subtab: 'basic',    key: 'meta_title' }
   * { group: 'seo', subtab: 'advanced', key: 'og_image'   }
   * // → "seo" group card shows a "basic" / "advanced" tab bar inside
   */
  subtab?: string;
  /**
   * Tab name. Fields sharing the same tab are rendered under the same tab panel.
   *
   * Supports nested tabs via an array path or a `/`-separated string:
   * - `tab: 'settings'` — top-level tab (backward-compatible)
   * - `tab: ['settings', 'seo']` — nested: "seo" sub-tab inside "settings"
   * - `tab: 'settings/seo'` — equivalent slash-separated form
   */
  tab?: string | string[];
  /**
   * Column span (out of 12) for the field wrapper.
   * Accepts a plain number or a responsive breakpoint map `{ sm, md, lg }`.
   * Default: `12` (full width).
   */
  cols?: number | { sm?: number; md?: number; lg?: number };
  /** CSS class applied to the outer field wrapper element. */
  class?: string | string[] | Record<string, boolean>;
  /**
   * When `true`, the field renders an expand button that fills the group container.
   * The group becomes a full-screen overlay and all other fields are hidden.
   * Useful for large textarea, rich-text editors, maps, etc.
   */
  expandable?: boolean;
  /** Debounce delay in milliseconds for the `update:modelValue` emit. Default: `300`. Use `0` for immediate. */
  debounce?: number;
  /**
   * Extra props forwarded verbatim to the underlying input component via `v-bind`
   * (e.g. Nuxt UI props: `icon`, `variant`, `color`, `size`…).
   *
   * Use `attrs` for the field's own typed configuration; `passthrough` is the
   * escape hatch for anything the wrapped component accepts.
   */
  passthrough?: Record<string, unknown>;
  /** Direct component override. Takes priority over `registry.mapping[type]`. */
  is?: Component;
  /**
   * When `true`, this field's value is excluded from draft snapshots saved to localStorage.
   * Use for sensitive fields (passwords, API keys, tokens) that should never be persisted client-side.
   */
  noDraft?: boolean;
}

// ─── Discriminated union for each KnownFieldType ─────────────────────────────

/**
 * Descriptor for plain text input (`type: 'text'`), multi-line textarea
 * (`type: 'textarea'`), and native email / url inputs.
 */
export interface TextDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type:
    | `${KnownFieldType.Text}`
    | `${KnownFieldType.Textarea}`
    | `${KnownFieldType.Email}`
    | `${KnownFieldType.Url}`;
  attrs?: {
    placeholder?: string;
    maxLength?: number;
    minLength?: number;
    /** Visible rows for `type: 'textarea'`. */
    rows?: number;
  };
}

/** Descriptor for numeric input (`type: 'number'`) and range slider (`type: 'slider'`). */
export interface NumberDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Number}` | `${KnownFieldType.Slider}`;
  attrs?: { min?: number; max?: number; step?: number; placeholder?: string };
}

/** Descriptor for checkbox (`type: 'boolean'`) and toggle switch (`type: 'switch'`). */
export interface BooleanDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Boolean}` | `${KnownFieldType.Switch}`;
}

/**
 * Descriptor for a single-value or multi-value select menu.
 * Provide the choices via `attrs.items` (Nuxt UI shape) or the legacy
 * `attrs.options` (Mapo v1 shape).
 */
export interface SelectDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Select}`;
  attrs: {
    /** Choices in Nuxt UI shape (or plain strings) — forwarded to `USelectMenu`. */
    items?: ReadonlyArray<string | { label: string; value: unknown }>;
    /** Choices in Mapo v1 shape (`text`/`value`). Used when `items` is absent. */
    options?: ReadonlyArray<{ text: string; value: unknown }>;
    multiple?: boolean;
    placeholder?: string;
  };
}

/**
 * Descriptor for FK autocomplete (`type: 'fks'`) and many-to-many autocomplete (`type: 'm2m'`).
 * Requires `attrs.endpoint`.
 */
export interface FksDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Fks}` | `${KnownFieldType.M2m}`;
  attrs: {
    endpoint: string;
    itemText?: string;
    itemValue?: string;
    returnObject?: boolean;
    multiple?: boolean;
  };
}

/**
 * Descriptor for date (`type: 'date'`, stored as `YYYY-MM-DD`), time
 * (`type: 'time'`, stored as `HH:MM`) and datetime (`type: 'datetime'`, stored
 * as an ISO 8601 datetime) fields. `time` shows hours and minutes on a 24-hour
 * clock; `passthrough: { hourCycle: 12 }` shows 12 hours. `datetime` opens a
 * calendar with the same time input below it, always on 24 hours.
 */
export interface DateDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type:
    | `${KnownFieldType.Date}`
    | `${KnownFieldType.Time}`
    | `${KnownFieldType.Datetime}`;
  attrs?: {
    /**
     * The earliest value. `date`: a day (`YYYY-MM-DD`); earlier days cannot be
     * picked. `time`: `HH:MM` or `HH:MM:SS`; an earlier time is shown in red.
     * `datetime`: a day, or an ISO datetime that also bounds the time on its
     * day, read like the field's value (see `tz`).
     */
    min?: string;
    /**
     * The latest value, like `min`. On `datetime` a day alone leaves the whole
     * day: with `"2026-12-31"` any time that day is allowed.
     */
    max?: string;
    /**
     * The smallest unit of the time input of `time` and `datetime`: `"hour"`
     * (stored as `HH:00`), `"minute"` (default, `HH:MM`) or `"second"`
     * (`HH:MM:SS`). `datetime` stores the units it does not show as zero. Any
     * other value counts as `"minute"`.
     */
    granularity?: "hour" | "minute" | "second" | (string & {});
    /** Timezone strategy for datetime parsing/serialisation. Default: `"naive"`. */
    tz?: "naive" | "utc";
  };
}

/**
 * Descriptor for a color field: a hex input with a swatch that opens a color
 * picker, and a button that empties it. The value is `#rrggbb` in lower case,
 * or `null` when empty; `#rgb` and hex without the `#` are read too.
 */
export interface ColorDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Color}`;
}

/**
 * Descriptor for a file field: the current file (its name, and a thumbnail for
 * an image) with a button that removes it, and a file input. The value is the
 * `File` picked, the URL the backend sent, or `null`.
 */
export interface FileDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.File}`;
  attrs?: {
    /** File types the picker offers, forwarded to the `<input>` (e.g. `'image/*'`). */
    accept?: string;
    /** Accepted for compatibility, but the field does not read it: the size is neither checked nor shown. */
    maxSize?: number;
  };
}

/**
 * The Tiptap editor a toolbar button acts on, described by the members a button
 * needs so that the descriptor types do not depend on Tiptap. At runtime it is
 * the field's Tiptap `Editor`: cast it for the rest of its API. The command
 * builders are untyped because the commands available depend on the extensions
 * the field loads (`attrs.extensions`).
 */
export interface EditorToolbarEditor {
  /** Starts a command chain, as in `editor.chain().focus().toggleBold().run()`. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  chain(): any;
  /** Dry-runs commands: `editor.can().addRowAfter()` is `true` when the command would apply. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  can(): any;
  /** Runs one command, as in `editor.commands.setHorizontalRule()`. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly commands: any;
  /** Whether a mark or a node is active at the selection, as in `editor.isActive('table')`. */
  isActive(name: string, attributes?: Record<string, unknown>): boolean;
}

/**
 * A button that `attrs.toolbar` adds to an editor field, after the built-in
 * buttons. Methods, not function properties: a function typed with Tiptap's own
 * `Editor` fits them too.
 */
export interface EditorToolbarItem {
  /** Identifies the button among the custom ones; unique within the toolbar. */
  key: string;
  /** Tooltip and accessible name of the button; its text when it has no `icon`. */
  label: string;
  /** Icon name, as `UButton` takes it (e.g. `i-lucide-table`). */
  icon?: string;
  /** Runs on click, as in `(editor) => editor.chain().focus().insertTable().run()`. */
  action(editor: EditorToolbarEditor): void;
  /** Shows the button as active, like the built-in ones on bold text or a heading. */
  isActive?(editor: EditorToolbarEditor): boolean;
  /**
   * Disables the button, as in `(editor) => !editor.can().addRowAfter()`. The
   * button is also disabled when the field is read-only and in the source view.
   */
  isDisabled?(editor: EditorToolbarEditor): boolean;
}

/** Descriptor for a Tiptap rich-text editor. */
export interface EditorDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Editor}`;
  attrs?: {
    /** Tiptap v2 extensions loaded after the built-in ones (StarterKit, Link, Underline, Image). */
    extensions?: unknown[];
    /**
     * Adds an HTML source toggle at the end of the toolbar. The source view
     * edits the HTML in a textarea; what it saves goes through the editor, so it
     * is sanitized, and the tags and attributes no extension supports are
     * dropped. A read-only field shows the source without letting it change.
     * Default: the module option `editor.source` (`mapoForm.editor.source` in
     * `nuxt.config`), which is `true`; `false` hides the toggle on this field.
     */
    source?: boolean;
    /**
     * Adds left, centre and right alignment buttons for paragraphs and
     * headings, and loads Tiptap's TextAlign extension, which writes
     * `style="text-align: center"` (left writes no style). A field without it
     * drops the alignment of pasted text. Default: the module option
     * `editor.textAlign` (`mapoForm.editor.textAlign`), which is `false`.
     */
    textAlign?: boolean;
    /**
     * Buttons added after the built-in ones, past a separator: typically the
     * commands of the `extensions` the field loads. Each item is
     * `{ key, label, icon?, action(editor), isActive?(editor), isDisabled?(editor) }`.
     * Disabled when the field is read-only and in the source view.
     */
    toolbar?: EditorToolbarItem[];
  };
}

/** Descriptor for the SEO preview field (title + description + live SERP preview). */
export interface SeoDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Seo}`;
}

/** Descriptor for a Leaflet map field. Model value is `{ lat: number; lng: number }`. */
export interface MapDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Map}`;
  attrs?: {
    defaultLat?: number;
    defaultLng?: number;
    zoom?: number;
  };
}

/**
 * How a template's preview `image` fits its picker card: the CSS `object-fit` values.
 * `contain` shows the whole image, `cover` fills the card and crops the edges.
 */
export type RepeaterImageFit =
  | "contain"
  | "cover"
  | "fill"
  | "none"
  | "scale-down";

/**
 * A repeater block template with presentation metadata.
 * Use it instead of a bare field array to describe the block in the picker.
 */
export interface RepeaterTemplate {
  /** Field descriptors of the block. */
  fields: AnyFieldDescriptor[];
  /** Human-readable name. Defaults to the template key. */
  label?: string;
  /** Short explanation of what the block is for. */
  description?: string;
  /** Iconify name (e.g. `i-lucide-image`). Used as the preview fallback and in the item header. */
  icon?: string;
  /** Preview image URL, shown in the picker card. Takes precedence over `wireframe` and `icon`. */
  image?: string;
  /**
   * How `image` fits the picker card (CSS `object-fit`). Default: the repeater's
   * `attrs.templateImageFit`, else `contain`, which shows the whole image.
   */
  imageFit?: RepeaterImageFit;
  /** Draw a schematic preview generated from the template fields (used when there is no `image`). */
  wireframe?: boolean;
  /** Group name: the picker shows one filter chip per category. */
  category?: string;
}

/** A {@link RepeaterTemplate} normalized for display, with its key and defaults applied. @internal */
export interface NormalizedRepeaterTemplate extends Omit<
  RepeaterTemplate,
  "label" | "imageFit"
> {
  key: string;
  label: string;
  imageFit: RepeaterImageFit;
}

/** Descriptor for a drag-and-drop repeater with nested field descriptors. */
export interface RepeaterDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Repeater}`;
  /**
   * Field descriptors for each item inside the repeater.
   * Optional when `attrs.templates` provides per-template fields.
   */
  fields?: AnyFieldDescriptor[];
  attrs?: {
    /**
     * Multiple templates for heterogeneous items (`oneOf` discriminated union).
     * A value is either a bare field array or a {@link RepeaterTemplate} with label,
     * description, icon, preview image and category.
     */
    templates?: Record<string, AnyFieldDescriptor[] | RepeaterTemplate>;
    /**
     * How the user chooses a template when adding an item: `select` (dropdown),
     * `modal` (card gallery with search) or `auto`. Default: `auto`, which uses the
     * modal when there are more than 3 templates.
     */
    picker?: "auto" | "select" | "modal";
    /**
     * How the templates' preview images fit the picker cards (CSS `object-fit`).
     * A template's own `imageFit` wins. Default: `contain`.
     */
    templateImageFit?: RepeaterImageFit;
    /**
     * Label shown when an item is collapsed. Receives the item and its index.
     * It stays on one line: a label too long for the header is cut, and an
     * icon beside it shows it whole in a tooltip.
     */
    previewLabel?: (item: unknown, index: number) => string;
    confirmDelete?: boolean;
    allowDuplicate?: boolean;
    /** Show a numeric position input alongside the reorder buttons. */
    showPositionField?: boolean;
    defaultExpanded?: boolean;
    maxItems?: number;
    minItems?: number;
    /**
     * Renders a compact preview card for inactive items.
     * Activated when the number of items exceeds `compressThreshold`.
     * The title and the subtitle stay on one line each: a long one is cut,
     * and an icon beside them shows it whole in a tooltip.
     */
    miniCard?: (
      item: unknown,
      index: number,
    ) => {
      title: string;
      subtitle?: string;
      /**
       * Image of the card: a URL (a `data:` URL too), or a media, which shows
       * like in the media fields, from its `thumbnail` rather than its whole
       * `file`. A media needs `@mapomodule/uikit`, which draws its preview.
       */
      thumbnail?: string | MediaItem | null;
      statusColor?: "success" | "info" | "warning" | "error" | "neutral";
    };
    /** Minimum item count above which contextual scaling activates. Default: `3`. */
    compressThreshold?: number;
  };
}

/** Descriptor for a single-media picker field (`type: 'media'`). */
export interface MediaDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.Media}`;
  attrs?: {
    mime?: string;
    /**
     * Load the preview's image from the media's `thumbnail` (`true`) or its
     * whole `file` (`false`). Default: the app's `mapo.uikit.media.thumbnails`.
     */
    thumbnails?: boolean;
  };
}

/** Descriptor for a multi-media picker field (`type: 'media-m2m'`). */
export interface MediaM2mDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.MediaM2m}`;
  attrs?: {
    mime?: string;
    maxItems?: number;
    /**
     * Load the previews' images from the media's `thumbnail` (`true`) or their
     * whole `file` (`false`). Default: the app's `mapo.uikit.media.thumbnails`.
     */
    thumbnails?: boolean;
  };
}

/** Descriptor for a media picker with inline alt/caption metadata (`type: 'enhanced-media'`). */
export interface EnhancedMediaDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: `${KnownFieldType.EnhancedMedia}`;
  attrs?: {
    mime?: string;
    /**
     * Load the preview's image from the media's `thumbnail` (`true`) or its
     * whole `file` (`false`). Default: the app's `mapo.uikit.media.thumbnails`.
     */
    thumbnails?: boolean;
  };
}

/**
 * Escape-hatch descriptor for custom field types registered by the consumer.
 * `attrs` stays fully open here: the wrapped component is user-defined, so its
 * props cannot be known in advance.
 */
export interface CustomDescriptor<
  T = Record<string, unknown>,
> extends FieldBase<T> {
  type: string & {};
  attrs?: Record<string, unknown>;
}

/**
 * Union of the built-in (known) field descriptor types.
 * Use this as the type for a `fields` array passed to `<MapoForm>` or `useMapoForm()`.
 *
 * This union is **strict**: object literals get full excess-property checking
 * on `attrs` (typos and wrong-type keys are compile errors). If the form mixes
 * in custom field types registered via `defineFormField()` / the registry,
 * annotate the array with {@link AnyFieldDescriptor} instead.
 *
 * @example
 * const fields: FieldDescriptor<Article>[] = [
 *   { key: 'title', type: KnownFieldType.Text, label: 'Title', required: true },
 *   { key: 'body',  type: KnownFieldType.Editor, label: 'Body', translatable: true },
 * ]
 */
export type FieldDescriptor<T = Record<string, unknown>> =
  | TextDescriptor<T>
  | NumberDescriptor<T>
  | BooleanDescriptor<T>
  | SelectDescriptor<T>
  | FksDescriptor<T>
  | DateDescriptor<T>
  | ColorDescriptor<T>
  | FileDescriptor<T>
  | EditorDescriptor<T>
  | SeoDescriptor<T>
  | MapDescriptor<T>
  | RepeaterDescriptor<T>
  | MediaDescriptor<T>
  | MediaM2mDescriptor<T>
  | EnhancedMediaDescriptor<T>;

/**
 * {@link FieldDescriptor} plus the {@link CustomDescriptor} escape hatch.
 *
 * This is what the form engine accepts everywhere (MapoForm, useMapoForm,
 * MapoDetail / MapoList editFields…). Annotate your `fields` array with this
 * type when it contains custom field types — note that the open
 * `CustomDescriptor.attrs` disables excess-property checking on the union, so
 * prefer the strict {@link FieldDescriptor} when no custom types are used.
 */
export type AnyFieldDescriptor<T = Record<string, unknown>> =
  | FieldDescriptor<T>
  | CustomDescriptor<T>;
