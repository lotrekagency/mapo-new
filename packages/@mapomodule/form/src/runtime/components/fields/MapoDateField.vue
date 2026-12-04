<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { parseDate, CalendarDate } from "@internationalized/date";
import type { DateDescriptor } from "../../types/index.js";
import { formatDateLabel } from "../../utils/dates.js";

/**
 * Date-only field backed by `UCalendar` and serialised as `YYYY-MM-DD`. Its
 * button writes the date the way the active language does (`04/12/2026` in
 * Italian, `12/04/2026` in English).
 */
const props = defineProps<{
  modelValue: unknown;
  descriptor: DateDescriptor;
  errors?: string[];
  readonly?: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [value: string | null] }>();

const { t, locale } = useI18n();
const open = ref(false);

/** Parsed calendar value derived from the current ISO-like model string. */
const calendarValue = computed<CalendarDate | undefined>(() => {
  const v = props.modelValue as string | null | undefined;
  if (!v) return undefined;
  try {
    // split() always returns at least one element.
    return parseDate(String(v).split("T")[0]!);
  } catch {
    return undefined;
  }
});

const displayLabel = computed(() => {
  const v = calendarValue.value;
  if (!v) return t("mapo.dateField.selectDate");
  return formatDateLabel(v, locale.value);
});

const attrs = computed(() => props.descriptor.attrs ?? {});

function onDateSelect(date: unknown) {
  const d = date as CalendarDate | null;
  open.value = false;
  emit("update:modelValue", d ? d.toString() : null);
}

function clear() {
  emit("update:modelValue", null);
  open.value = false;
}
</script>

<template>
  <UPopover v-model:open="open" :disabled="readonly || disabled">
    <UButton
      variant="outline"
      color="neutral"
      icon="i-lucide-calendar"
      trailing
      class="w-full justify-between font-normal"
      :class="{
        'opacity-50 cursor-not-allowed': readonly || disabled,
        'ring-2 ring-error': errors?.length,
      }"
      :disabled="readonly || disabled"
    >
      <span :class="calendarValue ? 'text-highlighted' : 'text-dimmed'">
        {{ displayLabel }}
      </span>
    </UButton>

    <template #content>
      <div class="p-3 space-y-2">
        <UCalendar
          :model-value="calendarValue"
          :min-value="attrs.min ? parseDate(attrs.min) : undefined"
          :max-value="attrs.max ? parseDate(attrs.max) : undefined"
          @update:model-value="onDateSelect"
        />
        <div class="flex justify-end border-t border-default pt-2">
          <UButton
            variant="ghost"
            color="neutral"
            size="xs"
            icon="i-lucide-x"
            @click="clear"
          >
            {{ t("mapo.clear") }}
          </UButton>
        </div>
      </div>
    </template>
  </UPopover>
</template>
