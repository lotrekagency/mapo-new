<script setup lang="ts">
/**
 * The admins' switch of Scrivi (writing a record's texts in Magic Fill):
 * as the app sets it, or off for everyone. Shown only where the app leaves
 * it on: the admins never turn it on. The gateway checks the change.
 */
import { computed, shallowRef, watch } from "vue";
import { useSettingsClient } from "../composables/settingsClient";
import type {
  MapoAiSettingsAnswer,
  MapoAiSettingsInput,
} from "../shared/gateway";

const props = defineProps<{
  /** The settings, as the gateway answers them. */
  settings: MapoAiSettingsAnswer;
  /** Saves a change: resolves with why it failed, or nothing. */
  save: (change: MapoAiSettingsInput) => Promise<string | undefined>;
}>();

/** The choice that follows the app's value. */
const FOLLOW_APP = "app";
const OFF = "off";

const { t } = useSettingsClient();
const choice = shallowRef(FOLLOW_APP);
const busy = shallowRef(false);
const notice = shallowRef<{ color: "success" | "error"; text: string }>();

watch(
  () => props.settings.write,
  (write) => {
    choice.value = write?.admin === false ? OFF : FOLLOW_APP;
  },
  { immediate: true },
);

const items = computed(() => [
  { label: t("mapo.ai.settings.behaviour.write.app"), value: FOLLOW_APP },
  { label: t("mapo.ai.settings.behaviour.write.off"), value: OFF },
]);

async function submit(): Promise<void> {
  busy.value = true;
  const failed = await props.save({ write: choice.value !== OFF });
  notice.value = failed
    ? { color: "error", text: failed }
    : { color: "success", text: t("mapo.ai.settings.behaviour.saved") };
  busy.value = false;
}
</script>

<template>
  <section class="space-y-3">
    <div>
      <h3 class="text-sm font-semibold text-highlighted">
        {{ t("mapo.ai.settings.behaviour.write.title") }}
      </h3>
      <p class="text-sm text-muted">
        {{ t("mapo.ai.settings.behaviour.write.help") }}
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <USelect
        v-model="choice"
        :items="items"
        :aria-label="t('mapo.ai.settings.behaviour.write.title')"
        class="min-w-64"
      />
      <UButton
        :label="t('mapo.ai.settings.behaviour.save')"
        :loading="busy"
        @click="submit"
      />
    </div>
    <p
      v-if="notice"
      class="text-sm"
      :class="notice.color === 'error' ? 'text-error' : 'text-success'"
      aria-live="polite"
    >
      {{ notice.text }}
    </p>
  </section>
</template>
