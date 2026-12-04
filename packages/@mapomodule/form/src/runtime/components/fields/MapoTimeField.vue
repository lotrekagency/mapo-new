<script setup lang="ts">
import { computed } from "vue";
import { parseTime, Time } from "@internationalized/date";
import type { DateDescriptor } from "../../types/index.js";

/**
 * Time-only field backed by `UInputTime`: hours and minutes on a 24-hour
 * clock, stored as `HH:MM`. `passthrough: { hourCycle: 12 }` shows a 12-hour
 * clock; the stored value stays on 24 hours.
 */
const props = defineProps<{
  modelValue: unknown;
  descriptor: DateDescriptor;
  errors?: string[];
  readonly?: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [value: string | null] }>();

// 24 hours unless the descriptor asks for 12. `passthrough` would also reach
// UInputTime as a fallthrough attribute; reading it here keeps the choice
// explicit and independent of how Vue orders the two.
const hourCycle = computed<12 | 24>(() => {
  const asksForTwelveHours = props.descriptor.passthrough?.hourCycle === 12;
  return asksForTwelveHours ? 12 : 24;
});

// The model holds `HH:MM` as this field writes it, `HH:MM:SS` or
// `HH:MM:SS.ffffff` as Django REST Framework returns a TimeField, or an ISO
// datetime: its time part is read, without a `Z` or a UTC offset.
const timeValue = computed<Time | undefined>(() => {
  const raw = props.modelValue;
  if (typeof raw !== "string") return undefined;
  if (raw === "") return undefined;
  // Everything after the `T`, or the whole string when there is none.
  const timePart = raw.slice(raw.indexOf("T") + 1);
  const wallTime = timePart.replace(/(?:Z|[+-]\d{2}:?\d{2})$/, "");
  try {
    return parseTime(wallTime);
  } catch {
    return undefined;
  }
});

const pad = (value: number) => String(value).padStart(2, "0");

// UInputTime writes its model once hours and minutes are both filled, and
// `undefined` once a segment is emptied. Seconds are not shown, so not kept.
function onUpdate(value: unknown) {
  const time = value as { hour?: unknown; minute?: unknown } | null | undefined;
  const hour = time?.hour;
  const minute = time?.minute;
  const hasHour = typeof hour === "number";
  const hasMinute = typeof minute === "number";
  if (!hasHour || !hasMinute) {
    emit("update:modelValue", null);
    return;
  }
  emit("update:modelValue", `${pad(hour)}:${pad(minute)}`);
}
</script>

<template>
  <UInputTime
    :model-value="timeValue"
    :hour-cycle="hourCycle"
    :readonly="readonly"
    :disabled="disabled"
    :highlight="!!errors?.length"
    @update:model-value="onUpdate"
  />
</template>
