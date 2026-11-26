<script setup lang="ts" generic="T extends object">
import {
  ref,
  computed,
  toRaw,
  watch,
  useSlots,
  onMounted,
  onBeforeUnmount,
  provide,
  type Ref,
  type VNode,
  shallowRef,
  getCurrentScope,
  onScopeDispose,
} from "vue";
import { useRouter, onBeforeRouteLeave, useNuxtApp } from "#app";
import { useI18n } from "vue-i18n";
import {
  objectDiff,
  debounce,
  deepClone,
  metadataToJsonSchema,
} from "@mapomodule/utils";
import { useCrud } from "@mapomodule/core/runtime/api/crud";
import {
  getErrorData,
  getErrorDetail,
  getErrorStatus,
} from "@mapomodule/core/runtime/utils/fetchError";
import { useSnackStore } from "@mapomodule/store/runtime/stores/snack";
import { useConfirmStore } from "@mapomodule/store/runtime/stores/confirm";
import { useAuthStore } from "@mapomodule/store/runtime/stores/auth";
import type {
  AnyFieldDescriptor,
  FieldAnnotations,
  FieldRegistry,
  UseFormFromSchemaOptions,
} from "@mapomodule/form/types";
import { usePermissions } from "@mapomodule/store/runtime/composables/usePermissions";
import { languagesFromMetadata, restrictLanguages } from "../utils/langInfo";
import { useContentLanguages } from "../utils/contentLanguages";
import { holdsFormValue } from "../utils/formValues";
import { DETAIL_KEY } from "../composables/useMapoDetail";
import type { MapoDetailContext, MapoDetailDraftPart } from "../types/detail";
import { useFormFromSchema } from "@mapomodule/form/runtime/composables/useFormFromSchema";
import { modelForDraft } from "@mapomodule/form/runtime/utils/draft";
import type { JSONSchema } from "@mapomodule/utils";
import type { MultipartPolicy } from "@mapomodule/core";

// ─── Props ────────────────────────────────────────────────────────────────────

const props = withDefaults(
  defineProps<{
    /** REST endpoint passed to useCrud. */
    endpoint: string;
    /** Record id. Pass `'new'` to create. */
    id: string | number;
    /**
     * Fields for the main body form.
     *
     * Optional only so `experimentalFieldsFromSchema` can supply them; pass them
     * explicitly for any form you care about the layout of.
     */
    fields?: AnyFieldDescriptor<T>[];
    /**
     * EXPERIMENTAL. Build the body fields from the endpoint's OPTIONS response
     * when `fields` is not given.
     *
     * Off by default and deliberately opt-in: a derived form knows types,
     * labels, relations and what is read-only, but nothing editorial — no tabs,
     * no column widths, no rich-text vs textarea, no sidebar split, and no
     * opinion about field order beyond the serializer's. Treat it as a
     * scaffold to start from, not a finished panel.
     *
     * Reads the `schema` the endpoint publishes on OPTIONS (camomilla >= 6.6)
     * or, without one, Django REST Framework's standard metadata
     * (`actions.POST`, which DRF serves to users who can create).
     * `schemaFromMetadata` changes how.
     */
    experimentalFieldsFromSchema?: boolean;
    /**
     * Turns the OPTIONS response into the JSON Schema the body fields are
     * built from, with `experimentalFieldsFromSchema`. Default:
     * `metadataToJsonSchema` from `@mapomodule/utils`, which reads a published
     * `schema`, then DRF metadata. Call it with options, or return your own
     * schema; `undefined` derives no fields.
     */
    schemaFromMetadata?: (
      metadata: Record<string, unknown>,
    ) => JSONSchema | undefined;
    /** Passed straight to useFormFromSchema when deriving. */
    schemaFieldOptions?: UseFormFromSchemaOptions;
    /** Fields for the sidebar form (optional). */
    sidebarFields?: AnyFieldDescriptor<T>[];
    /** Translation language codes (e.g. ['it', 'en']). */
    languages?: string[];
    /**
     * Number of languages above which the language switcher adds a searchable
     * select next to its tabs. Default `8` (from MapoDetailLangSwitch); `0`
     * always shows it.
     */
    langThreshold?: number;
    /** Human readable model name shown in the page title. */
    modelName?: string | null;
    /** Sidebar column span (1–11 in a 12-col grid). */
    sidebarCols?: number;
    /** Keep sidebar sticky while scrolling. */
    sticky?: boolean;
    /** Send PATCH (diff only) on update instead of PUT. */
    usePatch?: boolean;
    /** Force read-only mode. */
    readonly?: boolean;
    /** Field registry. Falls back to $mapoFormRegistry if omitted. */
    registry?: FieldRegistry | null;
    /**
     * Enable automatic draft persistence to localStorage.
     * When `true`, the key is auto-generated as `${endpoint}:${id}`.
     * Provide `draftKey` to override with a custom key.
     * Drafts are kept per user, leave out the fields marked `noDraft`, and
     * expire after 24 h. A new record is saved as a draft once it holds a
     * value. The built-in banner handles restore/discard.
     */
    draft?: boolean;
    /**
     * Custom localStorage key for draft persistence; setting it also turns
     * drafts on. Key is prefixed with `mapo:draft:` and the signed-in
     * user's id (`anonymous` without one).
     * Example: `"article:42"` → `mapo:draft:1:article:42` for the user with id `1`.
     * Falls back to `${endpoint}:${id}` when omitted.
     */
    draftKey?: string;
    /**
     * Multipart upload policy passed to every CRUD mutation.
     * - `"auto"` (default): sends FormData only when File/Blob fields are present.
     * - `"force"`: always sends FormData.
     * - `"disable"`: always sends JSON.
     */
    multipart?: MultipartPolicy;
    /**
     * Django model name for permission gating (e.g. `"article"`).
     * When provided, Save/Create is hidden for users lacking `add`/`change`,
     * and Delete is hidden for users lacking `delete`.
     * Superusers are never restricted.
     */
    permissionModel?: string;
    /**
     * Field name on the model whose value is used as the preview URL.
     * When set, a "Preview" button appears in the sidebar that opens the URL in an iframe modal.
     */
    previewField?: string;
    /**
     * Override the language list regardless of what the backend declares
     * (`lang_info.languages`). Takes precedence over the `languages` prop, the
     * auto-derived list and the app's `mapo.uikit.contentLanguages`.
     */
    forceLanguages?: string[];
    /**
     * Marks shown next to the field labels and counted on the tabs, in the body
     * and in the sidebar forms, keyed by the path of the value (`title`,
     * `translations.it.title`, `blocks.0.title`). See `MapoForm`.
     */
    annotations?: FieldAnnotations;
    /**
     * Which extensions registered with `defineDetailExtension()` the page
     * shows: all (`true`), none (`false`) or the listed keys.
     */
    extensions?: boolean | string[];
  }>(),
  {
    fields: undefined,
    experimentalFieldsFromSchema: false,
    schemaFromMetadata: undefined,
    schemaFieldOptions: undefined,
    sidebarFields: () => [],
    languages: () => [],
    langThreshold: undefined,
    sidebarCols: 4,
    sticky: true,
    usePatch: true,
    readonly: false,
    modelName: null,
    registry: null,
    draft: false,
    draftKey: undefined,
    multipart: "auto",
    permissionModel: undefined,
    previewField: undefined,
    forceLanguages: undefined,
    annotations: undefined,
    extensions: true,
  },
);

const emit = defineEmits<{
  (e: "saved", model: T): void;
  (e: "deleted"): void;
  /**
   * Fired after fetching when a valid, non-expired draft is found in localStorage.
   * Call `restore()` to apply the draft to the model, or `discard()` to delete it.
   */
  (
    e: "draft-found",
    draft: T,
    savedAt: Date,
    restore: () => void,
    discard: () => void,
  ): void;
}>();

// ─── State ───────────────────────────────────────────────────────────────────

const { $mapoFormRegistry } = useNuxtApp() as unknown as {
  $mapoFormRegistry: FieldRegistry;
};
const registry = computed(() => props.registry ?? $mapoFormRegistry);

const { t } = useI18n();
const router = useRouter();
const snack = useSnackStore();
const confirm = useConfirmStore();
const auth = useAuthStore();
const crud = useCrud<T>(props.endpoint);

type ValidateClientFn = () => {
  valid: boolean;
  errors: Record<string, string>;
};
const formValidators: ValidateClientFn[] = [];

provide("mapoDetailRegisterValidator", (fn: ValidateClientFn) => {
  formValidators.push(fn);
  return () => {
    const idx = formValidators.indexOf(fn);
    if (idx >= 0) formValidators.splice(idx, 1);
  };
});

// Each form inside, the body's and the sidebar's, a slot's own included,
// brings its fields into view: `revealField()` asks them in turn.
type RevealFieldFn = (path: string) => Promise<boolean>;
const formRevealers: RevealFieldFn[] = [];

provide("mapoDetailRegisterReveal", (fn: RevealFieldFn) => {
  formRevealers.push(fn);
  return () => {
    const at = formRevealers.indexOf(fn);
    if (at >= 0) formRevealers.splice(at, 1);
  };
});

/**
 * Brings a field into view through the form that holds it: its tab, group
 * and repeater item open, and its control takes the focus. A form without
 * the field answers `false` at once, so the next one is asked.
 */
async function revealField(path: string): Promise<boolean> {
  for (const reveal of [...formRevealers]) {
    if (await reveal(path)) return true;
  }
  return false;
}

const isNew = computed(() => String(props.id) === "new");
// Cast keeps the generic exact: `ref<T>` would expose `UnwrapRef<T>`, which
// TS cannot prove to extend `object` when forwarding to MapoForm.
const model = ref({} as T) as Ref<T>;

// T is only constrained to `object`; the record id is read structurally.
function recordId(): string | number {
  return (model.value as { id?: string | number }).id as string | number;
}
const backup = ref<T | null>(null);
const errors = ref<Record<string, string[]>>({});
// Start in loading state for existing items so MapoForm is never mounted with
// empty data and then immediately unmounted when the spinner appears on mount.
const isLoading = ref(String(props.id) !== "new");

/**
 * The action under way, from the click until its work is done, navigation
 * included: one at a time, so a second click cannot save again or go back one
 * more step in the history. Named after the buttons.
 */
type DetailAction = "save" | "saveContinue" | "delete" | "back";
const pendingAction = ref<DetailAction | null>(null);
const isBusy = computed(() => pendingAction.value !== null);
const isSaving = computed(() => {
  const savingAndLeaving = pendingAction.value === "save";
  const savingAndStaying = pendingAction.value === "saveContinue";
  return savingAndLeaving || savingAndStaying;
});
const isDeleting = computed(() => pendingAction.value === "delete");
// Set by the `activeLangs` watcher below, to the first language actually
// offered: `languages[0]` can be one `mapo.uikit.contentLanguages` hides or
// puts later.
const currentLang = ref("");
const draftBanner = ref<{
  savedAt: Date;
  restore: () => void;
  discard: () => void;
} | null>(null);

/**
 * What a new record held when the page opened, as the page and the
 * components inside it set it up: none of it is the operator's change.
 */
const opened = ref<T | null>(null);

/**
 * The record differs from the one loaded or last saved. A new record has
 * none to differ from: it counts as changed once it holds a value it did
 * not hold when the page opened, so it gets a draft and the warnings on
 * leaving, as an existing record does.
 */
const isDirty = computed(() => {
  if (backup.value !== null) {
    return Object.keys(objectDiff(backup.value, model.value)).length > 0;
  }
  if (!isNew.value) return false;
  const start = opened.value ?? ({} as T);
  return holdsFormValue(objectDiff(start, model.value));
});
const mainCols = computed(() => 12 - props.sidebarCols);

// ─── Languages (auto-derive from lang_info) ──────────────────────────────────
// Camomilla describes the MODEL's language situation in the endpoint's OPTIONS
// metadata, so the host page doesn't hard-code a language list — and a model
// that is not registered for translation shows no switcher at all, rather than
// tabs whose extra values the backend would drop.
// forceLanguages > (props.languages > derived), narrowed to the app's
// `mapo.uikit.contentLanguages`.
const derivedLangs = ref<string[]>([]);
const contentLanguages = useContentLanguages();
const activeLangs = computed<string[]>(() => {
  if (props.forceLanguages?.length) return props.forceLanguages;
  const declared = props.languages.length
    ? props.languages
    : derivedLangs.value;
  return restrictLanguages(declared, contentLanguages);
});
// Start on the first language, and move there when the current one is not
// offered (any more): the first of `languages` can be one the app hides.
watch(
  activeLangs,
  (langs) => {
    const isOffered = langs.includes(currentLang.value);
    if (isOffered || !langs.length) return;
    currentLang.value = langs[0]!;
  },
  { immediate: true },
);

// ─── Permissions ─────────────────────────────────────────────────────────────
// When permissionModel is set, save/create buttons are hidden for users who
// lack the add (new) or change (existing) permission, and the delete button is
// hidden for users who lack the delete permission.
const { canAdd, canChange, canDelete: canDeletePerm } = usePermissions();
const effectiveReadonly = computed(() => {
  if (props.readonly) return true;
  if (!props.permissionModel) return false;
  return isNew.value
    ? !canAdd(props.permissionModel)
    : !canChange(props.permissionModel);
});
const canDeleteItem = computed(
  () => !props.permissionModel || canDeletePerm(props.permissionModel),
);

// ─── Preview ─────────────────────────────────────────────────────────────────
// When previewField is set, the value of that field on the model is used as the
// URL opened in an iframe modal via the Preview button in the sidebar.
const previewOpen = ref(false);
const previewUrl = computed<string | null>(() => {
  if (!props.previewField) return null;
  const url = (model.value as Record<string, unknown>)[props.previewField];
  return typeof url === "string" ? url : null;
});

// When all sidebarFields are flat (no group), we wrap them in a UCard for visual structure.
// When groups are present, MapoFormGroup already renders its own card-like container.
const sidebarHasGroups = computed(() =>
  (props.sidebarFields ?? []).some((f) => f.group != null),
);
const sidebarStyle = computed(() =>
  props.sticky
    ? {
        position: "sticky" as const,
        top: "var(--mapo-topbar-height, 64px)",
      }
    : {},
);

// Tailwind v4 requires static class strings — dynamic template literals are not scanned by the CSS scanner.
const MD_COL_SPAN: Record<number, string> = {
  1: "md:col-span-1",
  2: "md:col-span-2",
  3: "md:col-span-3",
  4: "md:col-span-4",
  5: "md:col-span-5",
  6: "md:col-span-6",
  7: "md:col-span-7",
  8: "md:col-span-8",
  9: "md:col-span-9",
  10: "md:col-span-10",
  11: "md:col-span-11",
  12: "md:col-span-12",
};
const mainColsClass = computed(
  () => `col-span-12 ${MD_COL_SPAN[mainCols.value] ?? "md:col-span-8"}`,
);
const sidebarColsClass = computed(
  () => `col-span-12 ${MD_COL_SPAN[props.sidebarCols] ?? "md:col-span-4"}`,
);

// ─── Draft persistence ────────────────────────────────────────────────────────

const DRAFT_TTL = 86_400_000; // 24h

/** The page's own key of the draft, without the prefix; `null` with drafts off. */
function draftName(): string | null {
  if (!props.draft && !props.draftKey) return null;
  return props.draftKey ?? `${props.endpoint}:${props.id}`;
}

/** Where the draft is kept: one per user, so accounts on a browser never share one. */
function draftStorageKey(): string | null {
  const name = draftName();
  if (name === null) return null;
  const userId = auth.info?.id ?? "anonymous";
  return `mapo:draft:${userId}:${name}`;
}

/**
 * Removes a draft kept before drafts were kept per user: nobody can say
 * whose it is, so it is never offered.
 */
function removeUnownedDraft(): void {
  const name = draftName();
  if (name === null) return;
  localStorage.removeItem(`mapo:draft:${name}`);
}

function clearDraft() {
  unclaimedParts.clear();
  unclaimedDiscards.clear();
  const key = draftStorageKey();
  if (key && typeof localStorage !== "undefined") localStorage.removeItem(key);
}

function checkDraft() {
  const key = draftStorageKey();
  if (!key || typeof localStorage === "undefined") return;
  try {
    removeUnownedDraft();
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const entry = JSON.parse(raw) as {
      model: T;
      savedAt: number;
      parts?: unknown;
    };
    if (Date.now() - entry.savedAt > DRAFT_TTL) {
      localStorage.removeItem(key);
      return;
    }
    const savedAt = new Date(entry.savedAt);
    const restore = () => {
      Object.assign(model.value, entry.model);
      restoreParts(entry.parts);
      draftBanner.value = null;
    };
    let isDiscarded = false;
    const discard = () => {
      localStorage.removeItem(key);
      draftBanner.value = null;
      // The parts are told once, however often the page calls it.
      if (isDiscarded) return;
      isDiscarded = true;
      discardParts(entry.parts);
    };
    draftBanner.value = { savedAt, restore, discard };
    emit("draft-found", entry.model, savedAt, restore, discard);
  } catch {
    /* corrupted entry — ignore */
  }
}

// ─── Draft parts ─────────────────────────────────────────────────────────────
// A component inside the detail keeps a state of its own in the draft, beside
// the record's values: the context's `draft`.

const draftParts = new Map<string, MapoDetailDraftPart>();
/** Data of a restored draft whose part was not there yet: it gets it when it comes. */
const unclaimedParts = new Map<string, unknown>();
/** Data of a discarded draft whose part was not there yet: it is told when it comes. */
const unclaimedDiscards = new Map<string, unknown>();

function addDraftPart(key: string, part: MapoDetailDraftPart): () => void {
  draftParts.set(key, part);
  if (unclaimedParts.has(key)) {
    const data = unclaimedParts.get(key);
    unclaimedParts.delete(key);
    restorePart(part, data);
  }
  if (unclaimedDiscards.has(key)) {
    const data = unclaimedDiscards.get(key);
    unclaimedDiscards.delete(key);
    discardPart(part, data);
  }
  const remove = () => {
    if (draftParts.get(key) === part) draftParts.delete(key);
  };
  if (getCurrentScope()) onScopeDispose(remove);
  return remove;
}

function restorePart(part: MapoDetailDraftPart, data: unknown): void {
  try {
    part.restore(data);
  } catch {
    // A component's failure leaves the record's values restored.
  }
}

/**
 * Puts back each part of a restored draft, as read from the storage: a
 * part the draft holds nothing for starts again from nothing.
 */
function restoreParts(parts: unknown): void {
  const isRecord =
    typeof parts === "object" && parts !== null && !Array.isArray(parts);
  const kept = new Map(isRecord ? Object.entries(parts) : []);
  for (const [key, part] of draftParts) {
    restorePart(part, kept.get(key));
    kept.delete(key);
  }
  for (const [key, data] of kept) unclaimedParts.set(key, data);
}

function discardPart(part: MapoDetailDraftPart, data: unknown): void {
  try {
    part.discard?.(data);
  } catch {
    // A component's failure leaves the draft discarded.
  }
}

/**
 * Tells each part of a discarded draft what the draft held for it, as read
 * from the storage: only a part it holds something for.
 */
function discardParts(parts: unknown): void {
  const isRecord =
    typeof parts === "object" && parts !== null && !Array.isArray(parts);
  for (const [key, data] of isRecord ? Object.entries(parts) : []) {
    const part = draftParts.get(key);
    if (part) discardPart(part, data);
    else unclaimedDiscards.set(key, data);
  }
}

/** What the parts keep, by key; `undefined` when none keeps anything. */
function keptParts(): Record<string, unknown> | undefined {
  const kept: Record<string, unknown> = {};
  for (const [key, part] of draftParts) {
    let data: unknown;
    try {
      data = part.save();
    } catch {
      continue;
    }
    if (data !== undefined) kept[key] = data;
  }
  return Object.keys(kept).length > 0 ? kept : undefined;
}

/** Saves the draft two seconds after the last change; nothing with drafts off. */
let saveDraftSoon: () => void = () => {};

// Auto-save draft debounced whenever model changes and form is dirty.
if (props.draft || props.draftKey) {
  /** This page wrote the draft: once nothing is left to keep, it goes. */
  let isWritten = false;
  const saveDraft = debounce(() => {
    const key = draftStorageKey();
    if (!key || typeof localStorage === "undefined") return;
    try {
      const parts = keptParts();
      // Back as loaded, and no part keeps anything: a draft written by an
      // earlier visit stays on offer, the one this page wrote goes.
      const hasParts = parts !== undefined;
      if (!isDirty.value && !hasParts) {
        if (isWritten) localStorage.removeItem(key);
        isWritten = false;
        return;
      }
      // The fields marked `noDraft` hold nothing in the draft, at any path.
      const fields = [...activeFields.value, ...(props.sidebarFields ?? [])];
      const values = modelForDraft(toRaw(model.value), fields);
      const entry = { model: values, savedAt: Date.now(), parts };
      localStorage.setItem(key, JSON.stringify(entry));
      isWritten = true;
    } catch {
      /* quota exceeded, or a value with no JSON form — ignore */
    }
  }, 2000);
  watch(model, saveDraft, { deep: true });
  saveDraftSoon = () => saveDraft();
}

// ─── Fetch ───────────────────────────────────────────────────────────────────

/**
 * Body fields derived from the OPTIONS schema; empty unless opted in.
 *
 * shallowRef, not ref: the array is replaced wholesale, never mutated in place,
 * and deep reactivity over descriptors (which carry functions) buys nothing.
 * It also keeps the generic intact — ref()'s UnwrapRef erases the T in
 * `key: DeepKeyOf<T>`.
 */
const derivedFields = shallowRef<AnyFieldDescriptor<T>[]>([]);

/**
 * The fields actually rendered. An explicit `fields` prop always wins — the
 * derived set is a scaffold, never an override of a hand-built form.
 */
const activeFields = computed<AnyFieldDescriptor<T>[]>(() =>
  props.fields?.length ? props.fields : derivedFields.value,
);

/**
 * Ask the endpoint to describe itself, ONCE, and take from that answer both the
 * languages and (when opted in) the fields.
 *
 * Runs for existing records as well as new ones: the metadata lives on OPTIONS
 * only, so reading the fetched record would leave an edit form with no tabs.
 */
async function describeEndpoint() {
  const wantsLangs = !props.languages.length && !props.forceLanguages?.length;
  const wantsFields =
    props.experimentalFieldsFromSchema && !props.fields?.length;
  if (!wantsLangs && !wantsFields) return;

  const metadata = await describe();
  // A backend without OPTIONS metadata is not an error worth surfacing: it
  // just means nothing is auto-derived.
  if (!metadata) return;

  if (wantsLangs) derivedLangs.value = languagesFromMetadata(metadata);
  if (wantsFields) {
    const toSchema = props.schemaFromMetadata ?? metadataToJsonSchema;
    const schema = toSchema(metadata);
    if (schema?.properties) {
      derivedFields.value = useFormFromSchema(
        schema,
        props.schemaFieldOptions,
      ) as AnyFieldDescriptor<T>[];
    }
  }
}

async function fetchModel() {
  if (isNew.value) {
    backup.value = null;
    // The components inside are set up by now: what they and the page put
    // in is where the record starts.
    opened.value = deepClone(model.value) as T;
    checkDraft();
    return;
  }
  isLoading.value = true;
  try {
    model.value = await crud.detail(props.id);
    backup.value = deepClone(model.value) as T;
    checkDraft();
  } catch (err: unknown) {
    snack.show(getErrorDetail(err) ?? t("mapo.loadItemError"), "error");
    if (getErrorStatus(err) === 404) router.back();
  } finally {
    isLoading.value = false;
  }
}

// ─── Saved ───────────────────────────────────────────────────────────────────
// The components inside hear of each save that succeeds before the page
// moves: a new record's page gives way to the record's own address.

const savedHandlers = new Set<(record: T) => void>();

function onSaved(handler: (record: T) => void): () => void {
  savedHandlers.add(handler);
  const remove = () => {
    savedHandlers.delete(handler);
  };
  if (getCurrentScope()) onScopeDispose(remove);
  return remove;
}

function notifySaved(record: T): void {
  for (const handler of [...savedHandlers]) {
    try {
      handler(record);
    } catch {
      // A component's failure leaves the save done.
    }
  }
}

// ─── Save ────────────────────────────────────────────────────────────────────

async function save(andBack = false) {
  // The built-in buttons are disabled meanwhile; a custom one bound to `save`
  // may not be.
  if (isBusy.value) return;

  const validationResults = formValidators.map((fn) => fn());
  const allValid = validationResults.every((r) => r.valid);
  if (!allValid) {
    const fieldErrors = validationResults.flatMap((r) =>
      Object.entries(r.errors),
    );
    const message = fieldErrors.length
      ? fieldErrors.map(([field, msg]) => `${field}: ${msg}`).join("\n")
      : t("mapo.fixErrors");
    snack.show(message, "error");
    return;
  }

  errors.value = {};
  pendingAction.value = andBack ? "save" : "saveContinue";
  let leaving = false;
  try {
    const multipartOpts = { multipart: props.multipart };
    let result: T;
    if (isNew.value) {
      result = await crud.create(model.value, undefined, multipartOpts);
    } else if (props.usePatch) {
      const patch = getPatch();
      result = await crud.partialUpdate(
        recordId(),
        patch,
        undefined,
        multipartOpts,
      );
    } else {
      result = await crud.update(
        recordId(),
        model.value,
        undefined,
        multipartOpts,
      );
    }
    Object.assign(model.value, result);
    backup.value = deepClone(model.value) as T;
    clearDraft();
    snack.show(
      isNew.value ? t("mapo.createSuccess") : t("mapo.saveSuccess"),
      "success",
    );
    emit("saved", model.value);
    notifySaved(model.value);
    if (isNew.value && result && "id" in result) {
      const id = (result as unknown as { id: string | number }).id;
      await router.replace({
        params: { id },
      });
    }
    if (andBack) leaving = leave();
  } catch (err: unknown) {
    const data = getErrorData(err);
    if (getErrorStatus(err) === 400 && data && typeof data === "object") {
      errors.value = data as Record<string, string[]>;
      // Field-level errors: the useMapoForm watcher shows the detailed toast.
      // Only surface a toast here if the response carries a top-level detail message.
      const detail = (data as { detail?: string }).detail;
      if (detail) snack.show(detail, "error");
    } else {
      const detail = (data as { detail?: string } | undefined)?.detail;
      snack.show(detail ?? t("mapo.saveError"), "error");
    }
  } finally {
    // Going back: still busy until the page is gone (see leave()).
    if (!leaving) pendingAction.value = null;
  }
}

function getPatch(): Partial<T> {
  if (!backup.value) return { ...model.value };
  return objectDiff(backup.value, model.value) as Partial<T>;
}

// ─── Delete ──────────────────────────────────────────────────────────────────

async function deleteItem() {
  if (isBusy.value) return;
  const ok = await confirm.ask({
    title: t("mapo.delete"),
    message: t("mapo.detail.deleteQuestion"),
    confirmText: t("mapo.delete"),
    dangerous: true,
  });
  if (!ok) return;
  pendingAction.value = "delete";
  let leaving = false;
  try {
    await crud.delete(recordId());
    backup.value = deepClone(model.value) as T; // clear dirty so guard doesn't fire
    snack.show(t("mapo.deleteSuccess"), "success");
    emit("deleted");
    leaving = leave();
  } catch (err: unknown) {
    snack.show(getErrorDetail(err) ?? t("mapo.deleteError"), "error");
  } finally {
    if (!leaving) pendingAction.value = null;
  }
}

// ─── Navigation guard ────────────────────────────────────────────────────────

function back() {
  if (isBusy.value) return;
  pendingAction.value = "back";
  const leaving = leave();
  if (!leaving) pendingAction.value = null;
}

/**
 * Goes back one step and tells whether that is a navigation inside the app.
 *
 * router.back() does not wait for the navigation, and this page stays on screen
 * until the previous route is ready. So the caller keeps its action pending
 * until the page is gone; if the navigation fails (a guard kept the page, such
 * as the unsaved-changes one), the action is released and the buttons work
 * again.
 */
function leave(): boolean {
  // Opened directly (a new tab, a bookmark): no page of the app to go back to,
  // router.back() leaves the app or does nothing, and nothing would release
  // the buttons.
  const hasPreviousPage = router.options.history.state.back != null;
  if (hasPreviousPage) {
    const stopWatching = router.afterEach((_to, _from, failure) => {
      stopWatching();
      if (failure) pendingAction.value = null;
    });
  }
  router.back();
  return hasPreviousPage;
}

async function guardUnsaved(): Promise<boolean> {
  if (!isDirty.value) return true;
  return confirm.ask({
    title: t("mapo.unsavedData"),
    message: t("mapo.confirmLeaveChanges"),
    confirmText: t("mapo.leave"),
    dangerous: true,
  });
}

onBeforeRouteLeave(
  (_to: unknown, _from: unknown, next: (ok: boolean) => void) => {
    guardUnsaved().then((ok) => next(ok));
  },
);

function preventWindowClose(e: Event) {
  if (isDirty.value && typeof globalThis !== "undefined") {
    e.preventDefault();
    if ("returnValue" in e) {
      (e as BeforeUnloadEvent).returnValue = "";
    }
  }
}

onMounted(() => {
  if (typeof globalThis !== "undefined" && "addEventListener" in globalThis) {
    (globalThis as typeof globalThis & EventTarget).addEventListener(
      "beforeunload",
      preventWindowClose,
    );
  }
  // Independent of the record fetch: languages come from OPTIONS either way,
  // and a new record has no fetch to piggyback on.
  describeEndpoint();
  fetchModel();
});

onBeforeUnmount(() => {
  if (
    typeof globalThis !== "undefined" &&
    "removeEventListener" in globalThis
  ) {
    (globalThis as typeof globalThis & EventTarget).removeEventListener(
      "beforeunload",
      preventWindowClose,
    );
  }
});

// ─── Context ─────────────────────────────────────────────────────────────────
// What the components inside the detail read with useMapoDetail(): its slots,
// its forms and the extensions registered with defineDetailExtension().

/** Marks set from inside the detail; the `annotations` prop wins on a path. */
const innerAnnotations = ref<FieldAnnotations>({});
const formAnnotations = computed<FieldAnnotations>(() => ({
  ...innerAnnotations.value,
  ...(props.annotations ?? {}),
}));

let metadataRequest: Promise<Record<string, unknown> | undefined> | undefined;

/** The endpoint's OPTIONS response, requested once and shared. */
function describe(): Promise<Record<string, unknown> | undefined> {
  metadataRequest ??= crud.options().then(
    (response) =>
      typeof response === "object" && response !== null
        ? (response as Record<string, unknown>)
        : undefined,
    () => undefined,
  );
  return metadataRequest;
}

const context: MapoDetailContext<T> = {
  endpoint: computed(() => props.endpoint),
  id: computed(() => props.id),
  isNew,
  modelName: computed(() => props.modelName ?? null),
  permissionModel: computed(() => props.permissionModel),
  model,
  fields: activeFields,
  sidebarFields: computed(() => props.sidebarFields ?? []),
  languages: activeLangs,
  currentLang,
  registry,
  errors,
  readonly: effectiveReadonly,
  isLoading,
  isSaving,
  isBusy,
  isDirty,
  annotations: innerAnnotations,
  extensions: computed(() => props.extensions),
  save,
  back,
  metadata: describe,
  schemaFromMetadata: computed(() => props.schemaFromMetadata),
  onSaved,
  draft: { part: addDraftPart, touch: () => saveDraftSoon() },
  revealField,
};
provide(DETAIL_KEY, context as unknown as MapoDetailContext);

// ─── Slot bindings ───────────────────────────────────────────────────────────

// Forward field-level (`field.*`), group-level (`group.*`) and tab-level (`tab.*`,
// `tab-bar-end`) slots to MapoForm. Host-level slots (title, body, side-buttons, etc.)
// must not be injected into MapoForm to prevent duplicate or recursive rendering.
const slots = useSlots();
const formSlotNames = computed(() =>
  Object.keys(slots).filter(
    (name) =>
      name.startsWith("field.") ||
      name.startsWith("group.") ||
      name.startsWith("tab.") ||
      name === "tab-bar-end",
  ),
);

const slotBindings = computed(() => ({
  model: model.value,
  fields: activeFields.value,
  sidebarFields: props.sidebarFields ?? [],
  errors: errors.value,
  currentLang: currentLang.value,
  isNew: isNew.value,
  isLoading: isLoading.value,
  isSaving: isSaving.value,
  isDeleting: isDeleting.value,
  isDirty: isDirty.value,
  draftBanner: draftBanner.value,
  readonly: effectiveReadonly.value,
  canDelete: canDeleteItem.value,
  save,
  deleteItem,
  back,
}));

type DraftBannerState = {
  savedAt: Date;
  restore: () => void;
  discard: () => void;
} | null;

type SlotBindings = {
  model: T;
  /** The body fields rendered: the `fields` prop, or the ones derived from the schema. */
  fields: AnyFieldDescriptor<T>[];
  /** The sidebar fields rendered. */
  sidebarFields: AnyFieldDescriptor<T>[];
  errors: Record<string, string[]>;
  currentLang: string;
  isNew: boolean;
  isLoading: boolean;
  /** From the click until the save is done; after `save(true)`, until the page has gone back. */
  isSaving: boolean;
  /** From the confirmation until the delete is done and the page has gone back. */
  isDeleting: boolean;
  isDirty: boolean;
  draftBanner: DraftBannerState;
  readonly: boolean;
  canDelete: boolean;
  /** Ignored while a save, a delete or a navigation back is under way. */
  save: (andBack?: boolean) => Promise<void>;
  /** Ignored while a save, a delete or a navigation back is under way. */
  deleteItem: () => Promise<void>;
  /** Ignored while a save, a delete or a navigation back is under way. */
  back: () => void;
};

defineSlots<{
  /** Page title area. Receives full slot bindings. */
  title(props: SlotBindings): VNode[];
  /** Replaces the language switcher in the main column. */
  "body-lang"(props: SlotBindings): VNode[];
  /**
   * Draft restore banner shown when a localStorage draft is found.
   * Receives `draftBanner` (with `savedAt`, `restore`, `discard`) plus the full slot bindings.
   * Override to render a completely custom banner. To hide it, render an
   * element of your own, such as `<span hidden />`: a slot that gives no
   * element, an empty one included, renders the built-in banner.
   */
  "draft-banner"(props: SlotBindings): VNode[];
  /** Extra content above the main form. */
  "body-top"(props: SlotBindings): VNode[];
  /** Replaces the entire main form. */
  body(props: SlotBindings): VNode[];
  /** Extra content below the main form. */
  "body-bottom"(props: SlotBindings): VNode[];
  /** Replaces the entire sidebar action card (save/delete/back buttons). */
  "side-buttons"(props: SlotBindings): VNode[];
  /** Override just the Save button. */
  "button-save"(props: SlotBindings): VNode[];
  /** Override just the Save & continue button. */
  "button-savecontinue"(props: SlotBindings): VNode[];
  /** Override just the Back button. */
  "button-back"(props: SlotBindings): VNode[];
  /** Override just the Delete button. */
  "button-delete"(props: SlotBindings): VNode[];
  /** Extra content at the top of the sidebar (below action buttons). */
  "side-top"(props: SlotBindings): VNode[];
  /** Extra content at the bottom of the sidebar, above the danger zone. */
  "side-bottom"(props: SlotBindings): VNode[];
  /**
   * Danger-zone card at the very bottom of the sidebar (delete action).
   * Rendered only for existing records (`!isNew`). Override to replace it;
   * to hide it, render an element of your own, such as `<span hidden />`: a
   * slot that gives no element, an empty one included, renders the built-in card.
   */
  "side-danger"(props: SlotBindings): VNode[];
  /** Per-field slot. Slot name: `field.{key}`, `field.{key}.before`, `field.{key}.after`. */
  [K: `field.${string}`]: (props: {
    field: AnyFieldDescriptor<T>;
    model: T;
    currentLang: string;
  }) => VNode[];
  /** Per-group slot. Slot name: `group.{name}.before`, `group.{name}.after`. */
  [K: `group.${string}`]: (props: Record<string, never>) => VNode[];
  /** Catch-all for slots forwarded dynamically to the inner MapoForm. */
  [K: string]: (...args: any[]) => any;
}>();
</script>

<template>
  <!-- Loading state -->
  <div v-if="isLoading" class="flex items-center justify-center py-24">
    <UIcon
      name="i-lucide-loader-2"
      class="w-8 h-8 animate-spin text-gray-400"
    />
  </div>

  <div v-else>
    <!-- Draft banner -->
    <slot name="draft-banner" v-bind="slotBindings">
      <Transition name="slide-down">
        <UAlert
          v-if="draftBanner"
          icon="i-lucide-history"
          color="warning"
          variant="subtle"
          class="mb-3"
          :title="
            t('mapo.detail.draftSavedAt', {
              date: draftBanner.savedAt.toLocaleString(),
            })
          "
          :description="t('mapo.detail.draftFound')"
        >
          <template #actions>
            <UButton size="xs" color="warning" @click="draftBanner?.restore()">
              {{ t("mapo.restore") }}
            </UButton>
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              @click="draftBanner?.discard()"
            >
              {{ t("mapo.discard") }}
            </UButton>
          </template>
        </UAlert>
      </Transition>
    </slot>

    <!-- Title -->
    <slot name="title" v-bind="slotBindings">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-6">
        {{ isNew ? t("mapo.new") : t("mapo.edit") }}
        <span v-if="modelName"> {{ modelName }}</span>
      </h1>
    </slot>

    <div class="grid grid-cols-12 gap-6 items-start">
      <!-- Main column -->
      <div :class="[mainColsClass, 'space-y-4']">
        <!-- Lang switch -->
        <slot name="body-lang" v-bind="slotBindings">
          <MapoDetailLangSwitch
            v-if="activeLangs.length > 1"
            v-model="currentLang"
            :langs="activeLangs"
            :errors="errors"
            :lang-threshold="langThreshold"
          />
        </slot>

        <MapoDetailExtensions placement="body-top" />

        <slot name="body-top" v-bind="slotBindings" />

        <!-- Main form -->
        <slot name="body" v-bind="slotBindings">
          <MapoForm
            v-model="model"
            :fields="activeFields"
            :errors="errors"
            :languages="activeLangs"
            :current-lang="currentLang"
            :registry="registry"
            :readonly="effectiveReadonly"
            :annotations="formAnnotations"
          >
            <template
              v-for="slotName in formSlotNames"
              :key="slotName"
              #[slotName]="slotProps"
            >
              <slot :name="slotName" v-bind="slotProps ?? {}" />
            </template>
          </MapoForm>
        </slot>

        <slot name="body-bottom" v-bind="slotBindings" />
      </div>

      <!-- Sidebar column -->
      <div :class="sidebarColsClass">
        <div :style="sidebarStyle" class="space-y-4">
          <!-- Action buttons (Save / Save&continue / Back — no delete here).
               While one works, it spins and all of them are disabled. -->
          <slot name="side-buttons" v-bind="slotBindings">
            <UCard>
              <div class="flex flex-col gap-2">
                <MapoDetailExtensions placement="actions" />

                <slot name="button-save" v-bind="slotBindings">
                  <UButton
                    v-if="!effectiveReadonly"
                    block
                    :loading="pendingAction === 'save'"
                    :disabled="isBusy"
                    icon="i-lucide-save"
                    @click="save(true)"
                  >
                    {{ isNew ? t("mapo.create") : t("mapo.save") }}
                  </UButton>
                </slot>

                <slot name="button-savecontinue" v-bind="slotBindings">
                  <UButton
                    v-if="!effectiveReadonly"
                    block
                    variant="soft"
                    :loading="pendingAction === 'saveContinue'"
                    :disabled="isBusy"
                    icon="i-lucide-save"
                    @click="save(false)"
                  >
                    {{
                      isNew ? t("mapo.createContinue") : t("mapo.saveContinue")
                    }}
                  </UButton>
                </slot>

                <slot name="button-back" v-bind="slotBindings">
                  <UButton
                    block
                    variant="ghost"
                    icon="i-lucide-arrow-left"
                    :loading="pendingAction === 'back'"
                    :disabled="isBusy"
                    @click="back"
                  >
                    {{ t("mapo.back") }}
                  </UButton>
                </slot>
              </div>
            </UCard>
          </slot>

          <slot name="side-top" v-bind="slotBindings" />

          <!-- Sidebar fields form.
               Flat fields (no group) get a UCard wrapper for visual structure.
               Grouped fields render their own group cards, so no outer wrapper. -->
          <template v-if="sidebarFields && sidebarFields.length">
            <UCard v-if="!sidebarHasGroups">
              <MapoForm
                v-model="model"
                :fields="sidebarFields"
                :errors="errors"
                :languages="activeLangs"
                :current-lang="currentLang"
                :registry="registry"
                :readonly="effectiveReadonly"
                :annotations="formAnnotations"
                :notify-errors="false"
              >
                <template
                  v-for="slotName in formSlotNames"
                  :key="slotName"
                  #[slotName]="slotProps"
                >
                  <slot :name="slotName" v-bind="slotProps ?? {}" />
                </template>
              </MapoForm>
            </UCard>
            <MapoForm
              v-else
              v-model="model"
              :fields="sidebarFields"
              :errors="errors"
              :languages="activeLangs"
              :current-lang="currentLang"
              :registry="registry"
              :readonly="effectiveReadonly"
              :annotations="formAnnotations"
              :notify-errors="false"
            >
              <template
                v-for="slotName in formSlotNames"
                :key="slotName"
                #[slotName]="slotProps"
              >
                <slot :name="slotName" v-bind="slotProps ?? {}" />
              </template>
            </MapoForm>
          </template>

          <slot name="side-bottom" v-bind="slotBindings" />

          <!-- Preview button — shown when previewField resolves to a URL -->
          <UButton
            v-if="previewUrl"
            block
            variant="outline"
            color="neutral"
            icon="i-lucide-eye"
            @click="previewOpen = true"
          >
            {{ t("mapo.preview") }}
          </UButton>

          <!-- Danger zone: delete action, visually separated from save actions -->
          <slot name="side-danger" v-bind="slotBindings">
            <UCard v-if="!isNew && canDeleteItem">
              <slot name="button-delete" v-bind="slotBindings">
                <UButton
                  block
                  color="error"
                  variant="soft"
                  :loading="isDeleting"
                  :disabled="isBusy"
                  icon="i-lucide-trash-2"
                  @click="deleteItem"
                >
                  {{ t("mapo.delete") }}
                </UButton>
              </slot>
            </UCard>
          </slot>
        </div>
      </div>
    </div>

    <!-- Preview iframe modal -->
    <UModal
      v-if="previewField"
      v-model:open="previewOpen"
      :ui="{ content: 'max-w-5xl' }"
    >
      <template #content>
        <div class="flex flex-col" style="height: 80vh">
          <div
            class="flex items-center justify-between px-4 py-2 border-b border-default"
          >
            <span class="text-sm font-medium truncate">{{ previewUrl }}</span>
            <UButton
              size="xs"
              variant="ghost"
              color="neutral"
              icon="i-lucide-x"
              @click="previewOpen = false"
            />
          </div>
          <iframe
            :src="previewUrl ?? ''"
            class="flex-1 w-full border-0"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
