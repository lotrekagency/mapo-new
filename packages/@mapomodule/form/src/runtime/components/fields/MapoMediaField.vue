<script setup lang="ts">
import { ref, computed } from "vue";
import { useI18n } from "vue-i18n";
import type { MediaDescriptor, MediaItem } from "../../types/index.js";
import { useMediaManager } from "../../composables/useMediaManager.js";

const props = defineProps<{
  modelValue: MediaItem | number | null | undefined;
  descriptor: MediaDescriptor;
  errors?: string[];
  readonly?: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: MediaItem | null];
}>();

const { t } = useI18n();

const dialogOpen = ref(false);

// Picker dialog comes from @mapomodule/uikit, resolved at runtime.
const { MediaDialog, available } = useMediaManager();

const current = computed<MediaItem | null>(() => {
  if (!props.modelValue) return null;
  if (typeof props.modelValue === "object") return props.modelValue;
  return null;
});

const mime = computed(() => props.descriptor.attrs?.mime as string | undefined);

function onConfirm(selection: MediaItem | MediaItem[]) {
  emit(
    "update:modelValue",
    Array.isArray(selection) ? (selection[0] ?? null) : selection,
  );
}

function clear() {
  emit("update:modelValue", null);
}
</script>

<template>
  <div class="mapo-media-field space-y-2">
    <MapoMediaUnavailable v-if="!available" />

    <template v-else>
      <!-- Selected media preview. It and the trigger below paint their own
           surface, like an input: `soft` buttons and transparent cards take
           the page background and vanish on a tinted page. -->
      <div
        v-if="current"
        class="flex items-center gap-3 rounded-lg border border-default bg-default p-2"
      >
        <MapoMediaPreview
          :media="current"
          size="sm"
          :thumbnails="descriptor.attrs?.thumbnails"
        />
        <div class="flex-1 min-w-0">
          <p class="truncate text-xs font-medium">
            {{ current.title || current.file?.split("/").pop() }}
          </p>
          <p class="text-xs text-dimmed">
            {{ current.mime_type }}
          </p>
        </div>
        <UButton
          v-if="!readonly && !disabled"
          icon="i-lucide-x"
          size="xs"
          variant="ghost"
          color="neutral"
          @click="clear"
        />
      </div>

      <!-- Trigger button -->
      <UButton
        v-if="!readonly && !disabled"
        :icon="current ? 'i-lucide-refresh-cw' : 'i-lucide-image-plus'"
        size="sm"
        variant="outline"
        color="neutral"
        :block="!current"
        @click="dialogOpen = true"
      >
        {{ current ? t("mapo.change") : t("mapo.mediaField.selectMedia") }}
      </UButton>

      <!-- Dialog -->
      <component
        :is="MediaDialog"
        v-model="dialogOpen"
        selection-mode="single"
        :mime="mime"
        :selected="current"
        @confirm="onConfirm"
      />
    </template>

    <!-- Errors -->
    <p v-for="err in errors" :key="err" class="text-xs text-error" role="alert">
      {{ err }}
    </p>
  </div>
</template>
