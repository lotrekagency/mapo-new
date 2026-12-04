<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { CalendarDate } from "@internationalized/date";
import type { DateDescriptor } from "../../types/index.js";
import { formatDateLabel, readDate } from "../../utils/dates.js";

/**
 * Date-only field backed by `UCalendar` and serialised as `YYYY-MM-DD`. Its
 * button writes the date the way the active language does (`04/12/2026` in
 * Italian, `12/04/2026` in English). Days before `attrs.min` or after
 * `attrs.max` cannot be picked.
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

// The day of the model: `YYYY-MM-DD`, or the date part of an ISO datetime.
const calendarValue = computed(() => readDate(props.modelValue));

const displayLabel = computed(() => {
  const v = calendarValue.value;
  if (!v) return t("mapo.dateField.selectDate");
  return formatDateLabel(v, locale.value);
});

// Read like the model, so a datetime bound works and an unreadable one is
// ignored instead of breaking the field.
const minValue = computed(() => readDate(props.descriptor.attrs?.min));
const maxValue = computed(() => readDate(props.descriptor.attrs?.max));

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
          :min-value="minValue"
          :max-value="maxValue"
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
