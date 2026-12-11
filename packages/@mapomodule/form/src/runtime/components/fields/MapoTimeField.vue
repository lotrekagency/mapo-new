<script setup lang="ts">
import { computed, useAttrs } from "vue";
import type { DateDescriptor } from "../../types/index.js";
import {
  atGranularity,
  formatTime,
  readTime,
  timeGranularity,
  timeInputLocale,
} from "../../utils/dates.js";

// The attributes reach UInputTime through `inputAttrs` below.
defineOptions({ inheritAttrs: false });

/**
 * Time-only field backed by `UInputTime`, on a 24-hour clock. `attrs.granularity`
 * picks the units: `"minute"` (default, stored as `HH:MM`), `"hour"` (`HH:00`)
 * or `"second"` (`HH:MM:SS`). A time before `attrs.min` or after `attrs.max`
 * is shown in red. `passthrough: { hourCycle: 12 }` shows a 12-hour clock; the
 * stored value stays on 24 hours.
 */
const props = defineProps<{
  modelValue: unknown;
  descriptor: DateDescriptor;
  errors?: string[];
  readonly?: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [value: string | null] }>();

// MapoFormField binds the descriptor's attrs onto the field as well, and Vue
// would hand them to UInputTime over the props below. The ones this field
// reads are left out: `min` and `max` would land on its element as HTML
// attributes, and an unknown `granularity` would show units it does not store.
// The rest, `passthrough` included, still comes last and wins, as before.
const attrs = useAttrs();
const inputAttrs = computed(() => {
  const { min: _min, max: _max, granularity: _granularity, ...rest } = attrs;
  return rest;
});

// 24 hours unless the descriptor asks for 12. `passthrough` also reaches
// UInputTime with the attributes above; reading it here keeps the choice
// explicit.
const hourCycle = computed<12 | 24>(() => {
  const asksForTwelveHours = props.descriptor.passthrough?.hourCycle === 12;
  return asksForTwelveHours ? 12 : 24;
});

// `passthrough` wins over `attrs`, as everywhere in the form.
const granularity = computed(() =>
  timeGranularity(
    props.descriptor.passthrough?.granularity ??
      props.descriptor.attrs?.granularity,
  ),
);
const locale = computed(() => timeInputLocale(granularity.value));
const minValue = computed(() => readTime(props.descriptor.attrs?.min));
const maxValue = computed(() => readTime(props.descriptor.attrs?.max));

// The model holds `HH:MM` as this field writes it, `HH:MM:SS` or
// `HH:MM:SS.ffffff` as Django REST Framework returns a TimeField, or an ISO
// datetime: its time part is read, without a `Z` or a UTC offset.
const timeValue = computed(() => readTime(props.modelValue));

// UInputTime writes its model once the units it shows are all filled, and
// `undefined` once one is emptied. By the hour the minutes are stored as `00`;
// the seconds are stored by the second only.
function onUpdate(value: unknown) {
  const time = value as
    | { hour?: unknown; minute?: unknown; second?: unknown }
    | null
    | undefined;
  const hour = time?.hour;
  const minute = time?.minute;
  const second = time?.second;
  const hasHour = typeof hour === "number";
  const hasMinute = typeof minute === "number";
  if (!hasHour || !hasMinute) {
    emit("update:modelValue", null);
    return;
  }
  const hasSecond = typeof second === "number";
  const units = { hour, minute, second: hasSecond ? second : 0 };
  emit(
    "update:modelValue",
    formatTime(atGranularity(units, granularity.value), granularity.value),
  );
}
</script>

<template>
  <UInputTime
    :model-value="timeValue"
    :hour-cycle="hourCycle"
    :granularity="granularity"
    :locale="locale"
    :min-value="minValue"
    :max-value="maxValue"
    :readonly="readonly"
    :disabled="disabled"
    :highlight="!!errors?.length"
    v-bind="inputAttrs"
    @update:model-value="onUpdate"
  />
</template>
