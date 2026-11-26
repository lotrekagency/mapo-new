<script setup lang="ts">
/**
 * Magic Fill's cleaning: after Undo all, or when the operator discards a
 * draft, the media the session uploaded into the library that no value of
 * the record uses, each ticked, for the operator to untick those to keep
 * before they are deleted. Without the permission to delete media, it says
 * that they stay. The banner renders it; it opens only when there is
 * something to offer.
 */
import { computed } from "vue";
import { useMapoAiMagicFill } from "../composables/useMapoAiMagicFill";
import type { MapoAiMagicFillDetail } from "../composables/useMapoAiMagicFill";

const props = defineProps<{
  /** The detail whose session uploaded the media: the context of `MapoDetail`. */
  detail: MapoAiMagicFillDetail;
}>();

const magic = useMapoAiMagicFill(props.detail);
const { t } = magic;
const { cleanup } = magic.media;

/** Closing the dialog keeps every medium: nothing is deleted without the button. */
function onOpen(value: boolean): void {
  if (!value && !cleanup.value?.removing) magic.media.keepCleanup();
}

const tickedCount = computed(() => cleanup.value?.ticked.length ?? 0);

function isTicked(id: number): boolean {
  return cleanup.value?.ticked.includes(id) ?? false;
}

function onTick(id: number, value: unknown): void {
  magic.media.tickCleanup(id, value === true);
}
</script>

<template>
  <UModal
    v-if="cleanup"
    :open="true"
    :title="t('mapo.ai.magicFill.media.cleanup.title')"
    :description="
      cleanup.canDelete
        ? t('mapo.ai.magicFill.media.cleanup.message')
        : t('mapo.ai.magicFill.media.cleanup.noPermission')
    "
    @update:open="onOpen"
  >
    <template #body>
      <ul class="space-y-1 text-sm">
        <li v-for="medium in cleanup.media" :key="medium.id">
          <UCheckbox
            v-if="cleanup.canDelete"
            :model-value="isTicked(medium.id)"
            :disabled="cleanup.removing"
            :label="medium.title || medium.file"
            :description="medium.url"
            :ui="{ description: 'truncate text-xs text-muted' }"
            @update:model-value="onTick(medium.id, $event)"
          />
          <span v-else class="block truncate">{{
            medium.title || medium.file
          }}</span>
        </li>
      </ul>
      <UAlert
        v-if="cleanup.failed.length"
        class="mt-3"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        :title="
          t('mapo.ai.magicFill.media.cleanup.failed', {
            n: cleanup.failed.length,
          })
        "
        :description="
          cleanup.failed
            .map((one) => [one.title, one.error].filter(Boolean).join(': '))
            .join(' · ')
        "
      />
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <template v-if="cleanup.canDelete">
          <UButton
            color="neutral"
            variant="outline"
            :label="t('mapo.ai.magicFill.media.cleanup.keep')"
            :disabled="cleanup.removing"
            @click="magic.media.keepCleanup()"
          />
          <UButton
            color="error"
            icon="i-lucide-trash-2"
            :label="
              t('mapo.ai.magicFill.media.cleanup.remove', { n: tickedCount })
            "
            :loading="cleanup.removing"
            :disabled="tickedCount === 0"
            @click="magic.media.removeCleanup()"
          />
        </template>
        <UButton
          v-else
          :label="t('mapo.ai.magicFill.media.cleanup.ok')"
          @click="magic.media.keepCleanup()"
        />
      </div>
    </template>
  </UModal>
</template>
