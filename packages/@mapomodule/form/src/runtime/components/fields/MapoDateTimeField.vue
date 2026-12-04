<script setup lang="ts">
import { computed, ref } from "vue";
import {
  parseDateTime,
  CalendarDateTime,
  Time,
  today,
  getLocalTimeZone,
} from "@internationalized/date";
import { useI18n } from "vue-i18n";
import type { DateDescriptor } from "../../types/index.js";
import { formatDateLabel } from "../../utils/dates.js";

/**
 * Datetime field: a calendar with a time input below it (`UInputTime`, hours
 * and minutes on a 24-hour clock), with configurable naive/UTC serialisation
 * semantics. Its button writes the date the way the active language does,
 * then the time on 24 hours (`04/12/2026 14:30` in Italian).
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
type TzMode = "naive" | "utc";
const tzMode = computed<TzMode>(() => props.descriptor.attrs?.tz ?? "naive");

// ISO string → CalendarDateTime
const calendarValue = computed<CalendarDateTime | undefined>(() => {
  const v = props.modelValue as string | null | undefined;
  if (!v) return undefined;
  try {
    if (tzMode.value === "utc") {
      // Interpret the input as UTC and convert it to local wall-time for the UI.
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) return undefined;
      return new CalendarDateTime(
        d.getFullYear(),
        d.getMonth() + 1,
        d.getDate(),
        d.getHours(),
        d.getMinutes(),
        d.getSeconds(),
      );
    }
    // `naive`: strip any stray Z/offset suffix and parse as wall-time.
    // split() always returns at least one element.
    const clean = v
      .replace(/Z$/, "")
      .replace(/[+-]\d{2}:\d{2}$/, "")
      .split(".")[0]!;
    return parseDateTime(clean);
  } catch {
    return undefined;
  }
});

function emitFromCalendar(v: CalendarDateTime) {
  if (tzMode.value === "utc") {
    // Local wall-time → UTC ISO instant.
    const d = new Date(v.year, v.month - 1, v.day, v.hour, v.minute, 0, 0);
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
  const time = `${String(v.hour).padStart(2, "0")}:${String(v.minute).padStart(2, "0")}`;
  return `${formatDateLabel(v, locale.value)} ${time}`;
});

// The time input shows the hours and minutes of the stored value.
const timeValue = computed<Time | undefined>(() => {
  const v = calendarValue.value;
  if (!v) return undefined;
  return new Time(v.hour, v.minute);
});

function onDateSelect(date: unknown) {
  const d = date as CalendarDateTime | null;
  if (!d) {
    emit("update:modelValue", null);
    return;
  }
  // Preserve existing time when changing date
  const h = calendarValue.value?.hour ?? 0;
  const m = calendarValue.value?.minute ?? 0;
  const merged = new CalendarDateTime(d.year, d.month, d.day, h, m);
  emitFromCalendar(merged);
}

// Where a time set before any date goes: today, at midnight.
function todayAtMidnight(): CalendarDateTime {
  const t = today(getLocalTimeZone());
  return new CalendarDateTime(t.year, t.month, t.day, 0, 0);
}

// The time input writes its model once hours and minutes are both filled. An
// emptied segment (`undefined`) leaves the stored value as it is until the
// time is complete again; the clear button empties the whole field.
function onTimeChange(value: unknown) {
  const time = value as { hour?: unknown; minute?: unknown } | null | undefined;
  const hour = time?.hour;
  const minute = time?.minute;
  const hasHour = typeof hour === "number";
  const hasMinute = typeof minute === "number";
  if (!hasHour || !hasMinute) return;
  const base = calendarValue.value ?? todayAtMidnight();
  emitFromCalendar(
    new CalendarDateTime(base.year, base.month, base.day, hour, minute),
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
          :model-value="calendarValue"
          @update:model-value="onDateSelect"
        />

        <!-- Time input: on 24 hours, like the label of the trigger -->
        <div class="flex items-center gap-2 border-t border-default pt-3">
          <UIcon name="i-lucide-clock" class="text-dimmed shrink-0" />
          <UInputTime
            :model-value="timeValue"
            :hour-cycle="24"
            @update:model-value="onTimeChange"
          />
          <UButton
            variant="ghost"
            color="neutral"
            size="xs"
            icon="i-lucide-x"
            class="ml-auto"
            @click="clear"
          />
        </div>
      </div>
    </template>
  </UPopover>
</template>
