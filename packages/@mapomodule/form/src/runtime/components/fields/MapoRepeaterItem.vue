<script setup lang="ts">
import {
  ref,
  computed,
  inject,
  resolveComponent,
  watch,
  watchEffect,
} from "vue";
import { useI18n } from "vue-i18n";
import type {
  AnyFieldDescriptor,
  FieldRegistry,
  RepeaterDescriptor,
} from "../../types/index.js";
import { useMapoForm, injectMapoForm } from "../../composables/useMapoForm.js";
import { useFocusMode } from "../../composables/useFocusMode.js";
import { isFieldRemoved, isFieldShown } from "../../utils/tabVisibility.js";
import { useTruncatedTexts } from "../../utils/textOverflow.js";
import MapoFormField from "../MapoFormField.vue";
import MapoTruncatedHint from "../MapoTruncatedHint.vue";

const { t } = useI18n();

const props = defineProps<{
  /** Stable identity-based UID assigned by the parent repeater. */
  uid?: string;
  item: Record<string, unknown>;
  fields: AnyFieldDescriptor[];
  index: number;
  errorPrefix: string;
  parentErrors: Record<string, string[]>;
  languages: string[];
  currentLang: string;
  readonly: boolean;
  registry: FieldRegistry;
  previewLabel?: (item: unknown, index: number) => string;
  defaultExpanded: boolean;
  allowDuplicate?: boolean;
  /** Descriptor of the parent repeater (for miniCard and other attrs). */
  repeaterDescriptor?: RepeaterDescriptor;
  /** Total number of items in the repeater (used to compute contextual scaling). */
  totalItems?: number;
  /** true = this item is selected in bulk mode. */
  selected?: boolean;
  /** true = bulk selection mode is active in the parent repeater. */
  selectionMode?: boolean;
  /** Display name of the item's template (repeaters with `attrs.templates`). */
  templateLabel?: string;
  /** Icon of the item's template. */
  templateIcon?: string;
}>();

const emit = defineEmits<{
  "update:item": [value: Record<string, unknown>];
  delete: [];
  duplicate: [];
  "move-up": [];
  "move-down": [];
  "move-to": [index: number];
  /** Emits `true` when the user held Shift to request a range selection. */
  "toggle-select": [withShift: boolean];
}>();

/** Toggle selection from a click event, propagating the shift modifier. */
function toggleSelectFromEvent(e: MouseEvent) {
  emit("toggle-select", e.shiftKey === true);
}

// ─── Local state ─────────────────────────────────────────────────────────────

const expanded = ref(props.defaultExpanded);

const localModel = ref<Record<string, unknown>>({ ...props.item });

// Re-sync the local model when the parent replaces the item object
// (reorder, undo, external splice). Without this watcher, after a reorder the
// reused instance would keep the previous model, causing ghost data on the wrong item.
watch(
  () => props.item,
  (next) => {
    if (next === localModel.value) return;
    localModel.value = { ...next };
  },
);

// MapoFormField mutates model.value in-place (setNestedValueMutating) rather than
// calling emit. Without this watcher the parent repeater never sees those mutations,
// so its items array stays stale — causing data loss when the key changes on
// collapse/expand (remount) or when addItem reads the stale array.
watch(
  localModel,
  (val) => {
    emit("update:item", val);
  },
  { deep: true },
);

// Filter parent errors down to this item: "blocks.0.title" → "title".
const itemErrors = computed<Record<string, string[]>>(() => {
  const result: Record<string, string[]> = {};
  const prefix = `${props.errorPrefix}.`;
  for (const [k, v] of Object.entries(props.parentErrors)) {
    if (k.startsWith(prefix)) result[k.slice(prefix.length)] = v;
  }
  return result;
});

const hasErrors = computed(() => Object.keys(itemErrors.value).length > 0);

// ─── Sub-form context for child fields ───────────────────────────────────────
// Reuse the full form engine (useMapoForm) instead of a hand-rolled context, so the
// item's fields get correct nested-path / translatable / synci18n / accessor / onChange
// handling and real client-side validation — not a stripped-down reimplementation.

const currentLangRef = computed(() => props.currentLang);
const readonly = computed(() => props.readonly);

// Capture the parent context BEFORE useMapoForm provides a new one for this subtree.
const parentCtx = injectMapoForm<Record<string, unknown>>();

// `notifyErrors: false` so each item does not duplicate the root form's error toast.
const form = useMapoForm<Record<string, unknown>>({
  model: localModel,
  fields: computed(() => props.fields),
  errors: itemErrors,
  languages: props.languages,
  currentLang: currentLangRef,
  immediate: parentCtx?.immediate ?? false,
  debounce: parentCtx?.debounce ?? 300,
  notifyErrors: false,
  registry: props.registry,
});

// Inherit readonly + submitted from the root form so its submit() reveals item-level
// validation errors (mirrors MapoForm's nested-form behavior).
watchEffect(() => {
  form.readonly.value = props.readonly;
  if (parentCtx) form.ctx.submitted.value = parentCtx.submitted.value;
});

// ─── Visibility ──────────────────────────────────────────────────────────────

// Each field of the item sits in a grid cell, and the cell follows the field as
// it does in a form section: `visible` removes it with the field, so it leaves
// no gap in its row; `show` hides it and keeps the field mounted, with its
// state. The predicates read the item's model, like the fields inside.
const keptFields = computed(() =>
  props.fields.filter((field) => !isFieldRemoved(field, localModel.value)),
);

function isShown(field: AnyFieldDescriptor): boolean {
  return isFieldShown(field, localModel.value);
}

// With no field to show, the item body goes as well: empty, its padding would
// still open a blank strip under the header.
const hasKeptFields = computed(() => keptFields.value.length > 0);
const hasShownFields = computed(() => keptFields.value.some(isShown));

// ─── Preview label ────────────────────────────────────────────────────────────

const label = computed(
  () =>
    props.previewLabel?.(localModel.value, props.index) ??
    `Item ${props.index + 1}`,
);

// ─── Contextual Scaling (miniCard) ───────────────────────────────────────────

const miniCardAttrs = computed(() => props.repeaterDescriptor?.attrs);

const isCompressed = computed(() => {
  if (expanded.value) return false;
  const threshold = miniCardAttrs.value?.compressThreshold ?? 3;
  const hasMiniCard = !!miniCardAttrs.value?.miniCard;
  return hasMiniCard && (props.totalItems ?? 0) >= threshold;
});

// The item body renders while the item is open, not shrunk to its mini-card,
// and `visible` keeps one of its fields.
const isOpen = computed(() => expanded.value && !isCompressed.value);
const rendersBody = computed(() => isOpen.value && hasKeptFields.value);

const miniCard = computed(() =>
  miniCardAttrs.value?.miniCard?.(localModel.value, props.index),
);

// A media given as the thumbnail shows as in the media fields: through
// MapoMediaPreview, which @mapomodule/uikit registers globally and which loads
// the media's thumbnail rather than its whole file. Only a repeater with a
// mini-card looks it up, so a form without uikit warns nowhere else.
// resolveComponent() returns the name unchanged when nothing is registered.
// The lookup runs once, in setup: a descriptor that gains `miniCard` later is
// a new descriptor object, which remounts the field (MapoFormField).
const MediaPreview = miniCardAttrs.value?.miniCard
  ? resolveComponent("MapoMediaPreview")
  : "MapoMediaPreview";
const hasMediaPreview = typeof MediaPreview !== "string";

const miniCardThumbnail = computed(() => miniCard.value?.thumbnail ?? null);
const miniCardImageUrl = computed(() =>
  typeof miniCardThumbnail.value === "string" ? miniCardThumbnail.value : null,
);
const miniCardMedia = computed(() =>
  typeof miniCardThumbnail.value === "object" ? miniCardThumbnail.value : null,
);

// ─── Long texts ──────────────────────────────────────────────────────────────

// The header's texts (template name, title) and the mini-card's (title,
// subtitle) stay on one line and are cut; an icon then shows the cut ones
// whole. Only the header or the mini-card is on screen: the other's refs are
// null.
const templateText = ref<HTMLElement | null>(null);
const titleText = ref<HTMLElement | null>(null);
const miniTitleText = ref<HTMLElement | null>(null);
const miniSubtitleText = ref<HTMLElement | null>(null);
const truncatedTexts = useTruncatedTexts(
  () => [
    templateText.value,
    titleText.value,
    miniTitleText.value,
    miniSubtitleText.value,
  ],
  () => [
    props.templateLabel,
    label.value,
    miniCard.value?.title,
    miniCard.value?.subtitle,
  ],
);

const statusColorClass = computed(
  () =>
    ({
      success: "bg-success",
      info: "bg-info",
      warning: "bg-warning",
      error: "bg-error",
      neutral: "bg-(--ui-text-dimmed)",
    })[miniCard.value?.statusColor ?? "neutral"],
);

// ─── Focus Mode ──────────────────────────────────────────────────────────────

const focusMode = useFocusMode();
// An item shown in focus mode gets no focus mode button (see MapoFocusPortal).
const inFocusMode = inject("mapoInFocusMode", false);

function enterFocusMode() {
  // What focus mode got, then what it last handed back. It hands back its
  // whole copy, so only the keys it changed since are applied: a value the
  // item got meanwhile (an inline write still in its debounce when focus mode
  // opened) stays. The watcher on `localModel` emits the change.
  let handed = { ...localModel.value };
  focusMode.enter({
    descriptor: props.repeaterDescriptor as AnyFieldDescriptor,
    fields: props.fields,
    model: handed,
    errors: itemErrors,
    onUpdate: (val) => {
      for (const key of Object.keys(val)) {
        if (val[key] !== handed[key]) localModel.value[key] = val[key];
      }
      handed = { ...val };
    },
    registry: props.registry,
    languages: props.languages,
    currentLang: props.currentLang,
    breadcrumb: [
      props.repeaterDescriptor?.label ?? t("mapo.repeater.repeater"),
      label.value,
    ],
  });
}
</script>

<template>
  <div
    class="mapo-repeater-item rounded border transition-all"
    :class="[
      hasErrors ? 'border-error' : 'border-default',
      selected && selectionMode
        ? 'ring-2 ring-primary ring-offset-1 ring-offset-bg'
        : '',
    ]"
  >
    <!-- ── Mini-card (contextual scaling) ──────────────────────────────────── -->
    <div
      v-if="isCompressed && miniCard"
      class="flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-elevated/50"
      @click="selectionMode ? toggleSelectFromEvent($event) : (expanded = true)"
    >
      <!-- Bulk selection checkbox -->
      <UCheckbox
        v-if="selectionMode"
        :model-value="selected"
        @update:model-value="emit('toggle-select', false)"
        @click.stop
      />

      <!-- Optional thumbnail: a media, shown from its thumbnail, or a URL,
           both in a 40 px box so the rows keep one height -->
      <component
        :is="MediaPreview"
        v-if="hasMediaPreview && miniCardMedia"
        :media="miniCardMedia"
        size="xs"
        class="shrink-0"
      />
      <img
        v-else-if="miniCardImageUrl"
        :src="miniCardImageUrl"
        class="size-10 shrink-0 rounded object-cover"
        alt=""
      />

      <!-- Status dot -->
      <span
        v-if="miniCard.statusColor"
        class="h-2 w-2 shrink-0 rounded-full"
        :class="statusColorClass"
      />

      <!-- Drag handle (mousedown.stop prevents the parent click handler from firing on drag start) -->
      <UIcon
        name="i-lucide-grip-vertical"
        class="drag-handle h-4 w-4 shrink-0 cursor-grab text-dimmed active:cursor-grabbing"
        @mousedown.stop
        @click.stop
      />

      <!-- Contenuto testuale -->
      <div class="min-w-0 flex-1">
        <p
          ref="miniTitleText"
          class="truncate text-sm font-medium text-default"
        >
          {{ miniCard.title }}
        </p>
        <p
          v-if="miniCard.subtitle"
          ref="miniSubtitleText"
          class="truncate text-xs text-dimmed"
        >
          {{ miniCard.subtitle }}
        </p>
      </div>
      <MapoTruncatedHint v-if="truncatedTexts.length" :texts="truncatedTexts" />

      <!-- Error badge -->
      <UBadge v-if="hasErrors" color="error" variant="soft" size="xs">
        {{ t("mapo.repeater.itemErrors") }}
      </UBadge>

      <!-- Quick actions (delete only in mini mode) -->
      <div class="flex items-center gap-1">
        <UButton
          size="xs"
          variant="ghost"
          color="error"
          icon="i-lucide-trash-2"
          :disabled="readonly"
          :title="t('mapo.delete')"
          @click.stop="$emit('delete')"
        />
        <UIcon name="i-lucide-chevron-down" class="h-4 w-4 text-dimmed" />
      </div>
    </div>

    <!-- ── Item header (expanded mode) ─────────────────────────────────────── -->
    <div
      v-else
      class="flex items-center gap-2 bg-elevated/50 px-3 py-2"
      :class="selectionMode ? 'cursor-pointer hover:bg-elevated' : ''"
      @click="selectionMode && toggleSelectFromEvent($event)"
    >
      <!-- Bulk selection checkbox -->
      <UCheckbox
        v-if="selectionMode"
        :model-value="selected"
        @update:model-value="emit('toggle-select', false)"
        @click.stop
      />

      <!-- Drag handle (mousedown.stop avoids triggering row-click selection on drag start) -->
      <UIcon
        name="i-lucide-grip-vertical"
        class="drag-handle h-4 w-4 cursor-grab text-dimmed active:cursor-grabbing"
        @mousedown.stop
        @click.stop
      />

      <!-- Collapsed label / error badge. In selection mode the row click handles selection,
           so this button only toggles expansion when not selecting.
           `min-w-0` lets the button shrink below its text, so a long title or
           template name is cut instead of pushing the actions out of the item.
           The badge's own label element is replaced by a `truncate` span: with
           text in its default slot, UBadge renders no label element of its own. -->
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium text-default"
        @click.stop="
          selectionMode ? toggleSelectFromEvent($event) : (expanded = !expanded)
        "
      >
        <UBadge
          v-if="templateLabel"
          color="neutral"
          variant="subtle"
          size="xs"
          :icon="templateIcon"
          class="min-w-0"
        >
          <span ref="templateText" class="truncate">{{ templateLabel }}</span>
        </UBadge>
        <span ref="titleText" class="truncate">{{ label }}</span>
        <MapoTruncatedHint
          v-if="truncatedTexts.length"
          :texts="truncatedTexts"
        />
        <UBadge
          v-if="hasErrors"
          color="error"
          variant="soft"
          size="xs"
          class="shrink-0"
        >
          {{ t("mapo.repeater.itemErrors") }}
        </UBadge>
      </button>

      <!-- Action buttons. All buttons stop propagation so the row-click selection handler
           does not also toggle selection when the user clicks an action. -->
      <div class="flex items-center gap-1" @click.stop>
        <slot name="actions" />

        <!-- Numeric position field (enabled via repeaterDescriptor.attrs.showPositionField) -->
        <template
          v-if="repeaterDescriptor?.attrs?.showPositionField && !readonly"
        >
          <UInput
            :model-value="index + 1"
            type="number"
            :min="1"
            :max="totalItems"
            size="xs"
            class="w-14 text-center"
            :title="t('mapo.repeater.position')"
            @change="
              $emit(
                'move-to',
                Math.max(
                  0,
                  Math.min(
                    totalItems! - 1,
                    Number(($event.target as HTMLInputElement).value) - 1,
                  ),
                ),
              )
            "
          />
        </template>

        <!-- Focus mode -->
        <UButton
          v-if="!inFocusMode"
          size="xs"
          variant="ghost"
          color="neutral"
          icon="i-lucide-maximize-2"
          :title="t('mapo.repeater.editFullScreen')"
          @click="enterFocusMode"
        />

        <UButton
          size="xs"
          variant="ghost"
          color="neutral"
          icon="i-lucide-chevron-up"
          :disabled="readonly"
          :title="t('mapo.repeater.moveUp')"
          @click="$emit('move-up')"
        />
        <UButton
          size="xs"
          variant="ghost"
          color="neutral"
          icon="i-lucide-chevron-down"
          :disabled="readonly"
          :title="t('mapo.repeater.moveDown')"
          @click="$emit('move-down')"
        />

        <UButton
          v-if="allowDuplicate"
          size="xs"
          variant="ghost"
          color="neutral"
          icon="i-lucide-copy"
          :disabled="readonly"
          :title="t('mapo.duplicate')"
          @click="$emit('duplicate')"
        />

        <UButton
          size="xs"
          variant="ghost"
          color="error"
          icon="i-lucide-trash-2"
          :disabled="readonly"
          :title="t('mapo.delete')"
          @click="$emit('delete')"
        />

        <UIcon
          :name="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
          class="h-4 w-4 text-dimmed"
          @click="expanded = !expanded"
        />
      </div>
    </div>

    <!-- ── Item body (fields) ──────────────────────────────────────────────── -->
    <!-- COL_SPAN: Tailwind v4 requires static classes — do not use dynamic template literals. -->
    <div
      v-if="rendersBody"
      v-show="hasShownFields"
      class="grid grid-cols-12 gap-5 p-4"
    >
      <div
        v-for="field in keptFields"
        v-show="isShown(field)"
        :key="field.key as string"
        :class="{
          'col-span-1': field.cols === 1,
          'col-span-2': field.cols === 2,
          'col-span-3': field.cols === 3,
          'col-span-4': field.cols === 4,
          'col-span-5': field.cols === 5,
          'col-span-6': field.cols === 6,
          'col-span-7': field.cols === 7,
          'col-span-8': field.cols === 8,
          'col-span-9': field.cols === 9,
          'col-span-10': field.cols === 10,
          'col-span-11': field.cols === 11,
          'col-span-12': !field.cols || field.cols === 12,
        }"
      >
        <MapoFormField :descriptor="field" />
      </div>
    </div>
  </div>
</template>
