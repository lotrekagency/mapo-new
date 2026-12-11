<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { ColorDescriptor } from "../../types/index.js";
import { isWholeHexColor, readHexColor } from "../../utils/colors.js";

/**
 * Color field: a hex input with a swatch that opens Nuxt UI's `UColorPicker`
 * in a popover, and a button that empties it. Stores `#rrggbb` in lower case,
 * or `null` when empty. A value the backend sent in another form (`#F00`,
 * `red`) shows as it is and is stored again only once edited.
 */
const props = defineProps<{
  modelValue: unknown;
  descriptor: ColorDescriptor;
  errors?: string[];
  readonly?: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [value: string | null] }>();

const { t } = useI18n();

// A format, written the same in every language.
const HEX_PLACEHOLDER = "#rrggbb";

// The stored value as the backend sent it.
function storedText(): string {
  const isText = typeof props.modelValue === "string";
  return isText ? (props.modelValue as string) : "";
}

// What the input shows: the operator's text while they type, the stored value
// otherwise. A change of the model while they type shows once they leave.
const text = ref(storedText());
const isTyping = ref(false);
watch(
  () => props.modelValue,
  () => {
    if (isTyping.value) return;
    text.value = storedText();
  },
);

const color = computed(() => readHexColor(props.modelValue));
const hasValue = computed(() => storedText() !== "");
const isLocked = computed(() => Boolean(props.readonly || props.disabled));
const canClear = computed(() => hasValue.value && !isLocked.value);
const hasErrors = computed(() => !!props.errors?.length);

// The swatch shows the stored color; one in another CSS form (`red`) shows as
// it is, and one the browser cannot read leaves the swatch blank.
const swatchStyle = computed(() => {
  const css = color.value ?? storedText();
  return css ? { backgroundColor: css } : undefined;
});

// The picker starts from the stored color, or from its own white.
const pickerValue = computed(() => color.value ?? undefined);

function onFocus() {
  isTyping.value = true;
}

// A whole color is stored while it is typed; an emptied input stores `null`.
function onType(value: unknown) {
  const typed = typeof value === "string" ? value : "";
  text.value = typed;
  const isEmpty = typed.trim() === "";
  if (isEmpty) {
    emit("update:modelValue", null);
    return;
  }
  const isWhole = isWholeHexColor(typed);
  if (!isWhole) return;
  emit("update:modelValue", readHexColor(typed));
}

// Leaving the input stores a three-digit color as six digits, and puts the
// stored value back over text that is not a color.
function onBlur() {
  isTyping.value = false;
  const isEmpty = text.value.trim() === "";
  if (isEmpty) return;
  const typed = readHexColor(text.value);
  const isColor = typed !== null;
  const isNew = isColor && typed !== color.value;
  if (!isNew) {
    text.value = storedText();
    return;
  }
  text.value = typed;
  emit("update:modelValue", typed);
}

// The picker writes `#RRGGBB`; the field stores it in lower case.
function onPick(value: unknown) {
  const picked = readHexColor(value);
  if (!picked) return;
  text.value = picked;
  emit("update:modelValue", picked);
}

function clear() {
  text.value = "";
  emit("update:modelValue", null);
}
</script>

<template>
  <UInput
    :model-value="text"
    :placeholder="HEX_PLACEHOLDER"
    :readonly="readonly"
    :disabled="disabled"
    :color="hasErrors ? 'error' : undefined"
    :highlight="hasErrors"
    :aria-invalid="hasErrors ? 'true' : undefined"
    autocomplete="off"
    spellcheck="false"
    @update:model-value="onType"
    @focus="onFocus"
    @blur="onBlur"
  >
    <template #leading>
      <UPopover :disabled="isLocked">
        <UButton
          color="neutral"
          variant="ghost"
          size="xs"
          square
          :disabled="isLocked"
          :aria-label="t('mapo.colorField.pick')"
        >
          <span
            class="block size-4 rounded-sm"
            :class="
              hasValue
                ? 'ring-1 ring-inset ring-default'
                : 'border border-dashed border-accented'
            "
            :style="swatchStyle"
          />
        </UButton>

        <template #content>
          <UColorPicker
            :model-value="pickerValue"
            class="p-2"
            @update:model-value="onPick"
          />
        </template>
      </UPopover>
    </template>

    <!-- The slot stays when the button goes: the input reads its slots once to
         keep room for them, so a slot added later would cover the text. -->
    <template #trailing>
      <UButton
        v-if="canClear"
        color="neutral"
        variant="link"
        size="sm"
        icon="i-lucide-x"
        :aria-label="t('mapo.clear')"
        @click="clear"
      />
    </template>
  </UInput>
</template>
