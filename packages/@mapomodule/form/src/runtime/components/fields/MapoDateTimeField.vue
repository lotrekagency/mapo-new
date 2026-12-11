<script setup lang="ts">
import { computed, ref } from "vue";
import {
  CalendarDateTime,
  Time,
  today,
  getLocalTimeZone,
  toCalendarDate,
} from "@internationalized/date";
import type { CalendarDate } from "@internationalized/date";
import { useI18n } from "vue-i18n";
import type { DateDescriptor } from "../../types/index.js";
import {
  atGranularity,
  formatDateLabel,
  formatTime,
  readDateTime,
  readDateTimeBound,
  timeBoundOn,
  timeGranularity,
  timeInputLocale,
} from "../../utils/dates.js";
import type { TimeUnits, TzMode } from "../../utils/dates.js";

/**
 * Datetime field: a calendar with a time input below it (`UInputTime`, on a
 * 24-hour clock; `attrs.granularity` picks hours, minutes or seconds), with
 * configurable naive/UTC serialisation semantics. Days before `attrs.min` or
 * after `attrs.max` cannot be picked, and a bound with a time also bounds the
 * time on its day. Its button writes the date the way the active language
 * does, then the time on 24 hours (`04/12/2026 14:30` in Italian).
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

// Timezone strategy configurable through `descriptor.attrs.tz`:
//   - `naive` (default): the input represents a wall-time with no timezone.
//     The backend preserves the string as-is. Round-trip safe.
//   - `utc`: the input is interpreted/emitted as ISO with a `Z` suffix.
//     Explicit local ↔ UTC conversion; the backend stores UTC.
const tzMode = computed<TzMode>(() => props.descriptor.attrs?.tz ?? "naive");

const granularity = computed(() =>
  timeGranularity(props.descriptor.attrs?.granularity),
);
const timeLocale = computed(() => timeInputLocale(granularity.value));

// ISO string → CalendarDateTime, local wall-time in `utc` mode.
const calendarValue = computed(() =>
  readDateTime(props.modelValue, tzMode.value),
);

// The calendar works on days. Handed a CalendarDateTime, its days would carry
// the value's time, and the day of `max` would count as past in the afternoon.
const calendarDay = computed(() => {
  const value = calendarValue.value;
  return value ? toCalendarDate(value) : undefined;
});

// `min` and `max` are read like the value: a day bounds the days, a datetime
// bounds the time on its day as well.
const minBound = computed(() =>
  readDateTimeBound(props.descriptor.attrs?.min, tzMode.value),
);
const maxBound = computed(() =>
  readDateTimeBound(props.descriptor.attrs?.max, tzMode.value),
);
const minTime = computed(() =>
  timeBoundOn(calendarValue.value, minBound.value),
);
const maxTime = computed(() =>
  timeBoundOn(calendarValue.value, maxBound.value),
);

function emitFromCalendar(v: CalendarDateTime) {
  if (tzMode.value === "utc") {
    // Local wall-time → UTC ISO instant.
    const d = new Date(
      v.year,
      v.month - 1,
      v.day,
      v.hour,
      v.minute,
      v.second,
      0,
    );
    emit("update:modelValue", d.toISOString());
    return;
  }
  emit("update:modelValue", v.toString());
}

// The trigger's label: the date the way the active language writes it, then
// the time on 24 hours, like the time input.
const displayLabel = computed(() => {
  const v = calendarValue.value;
  if (!v) return t("mapo.dateField.selectDateTime");
  return `${formatDateLabel(v, locale.value)} ${formatTime(v, granularity.value)}`;
});

// The time input shows the time of the stored value, at its granularity.
const timeValue = computed<Time | undefined>(() => {
  const v = calendarValue.value;
  if (!v) return undefined;
  return new Time(v.hour, v.minute, v.second);
});

// A day at a time, with the units the time input does not show at zero.
function atTime(
  day: CalendarDate | CalendarDateTime,
  time: TimeUnits,
): CalendarDateTime {
  const units = atGranularity(time, granularity.value);
  return new CalendarDateTime(
    day.year,
    day.month,
    day.day,
    units.hour,
    units.minute,
    units.second,
  );
}

function onDateSelect(date: unknown) {
  const d = date as CalendarDate | null;
  if (!d) {
    emit("update:modelValue", null);
    return;
  }
  // Preserve existing time when changing date
  const current = calendarValue.value;
  emitFromCalendar(
    atTime(d, {
      hour: current?.hour ?? 0,
      minute: current?.minute ?? 0,
      second: current?.second ?? 0,
    }),
  );
}

// Where a time set before any date goes: today, at midnight.
function todayAtMidnight(): CalendarDateTime {
  const t = today(getLocalTimeZone());
  return new CalendarDateTime(t.year, t.month, t.day, 0, 0);
}

// The time input writes its model once the units it shows are all filled. An
// emptied segment (`undefined`) leaves the stored value as it is until the
// time is complete again; the clear button empties the whole field.
function onTimeChange(value: unknown) {
  const time = value as
    | { hour?: unknown; minute?: unknown; second?: unknown }
    | null
    | undefined;
  const hour = time?.hour;
  const minute = time?.minute;
  const second = time?.second;
  const hasHour = typeof hour === "number";
  const hasMinute = typeof minute === "number";
  if (!hasHour || !hasMinute) return;
  const hasSecond = typeof second === "number";
  const base = calendarValue.value ?? todayAtMidnight();
  emitFromCalendar(
    atTime(base, { hour, minute, second: hasSecond ? second : 0 }),
  );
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
      <div class="p-3 space-y-3">
        <UCalendar
          :model-value="calendarDay"
          :min-value="minBound?.day"
          :max-value="maxBound?.day"
          @update:model-value="onDateSelect"
        />

        <!-- Time input: on 24 hours, like the label of the trigger -->
        <div class="flex items-center gap-2 border-t border-default pt-3">
          <UIcon name="i-lucide-clock" class="text-dimmed shrink-0" />
          <UInputTime
            :model-value="timeValue"
            :hour-cycle="24"
            :granularity="granularity"
            :locale="timeLocale"
            :min-value="minTime"
            :max-value="maxTime"
            @update:model-value="onTimeChange"
          />
          <UButton
            variant="ghost"
            color="neutral"
            size="xs"
            icon="i-lucide-x"
            class="ml-auto"
            :aria-label="t('mapo.clear')"
            @click="clear"
          />
        </div>
      </div>
    </template>
  </UPopover>
</template>
