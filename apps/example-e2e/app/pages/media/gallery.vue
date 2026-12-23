<script setup lang="ts">
/**
 * Media Gallery — full media manager in standalone page mode.
 * Demonstrates: gallery navigation, folder tree, search, bulk delete, editor drawer.
 * The "Thumbnails" switch sets the manager's `thumbnails` prop: off, the cards
 * and the editor load each image's whole file instead of its thumbnail.
 */
definePageMeta({
  layout: "mapo-default",
  label: "Media Gallery",
  icon: "i-lucide-images",
  parent: "media",
  middleware: ["auth"],
});

const thumbnails = ref(true);
</script>

<template>
  <div class="flex h-[calc(100vh-var(--mapo-topbar-height,56px))] flex-col">
    <div
      class="flex items-start justify-between gap-4 border-b border-default bg-default px-6 py-4"
    >
      <div>
        <h1 class="text-xl font-semibold text-highlighted">Media Gallery</h1>
        <p class="mt-0.5 text-sm text-muted">
          Gestione completa dei media — cartelle, ricerca, metadati, bulk delete
        </p>
      </div>
      <USwitch
        v-model="thumbnails"
        label="Thumbnails"
        description="Off: the previews load the whole file"
      />
    </div>
    <div class="flex-1 overflow-hidden">
      <MapoMediaManager
        :languages="['it', 'en']"
        default-lang="it"
        :thumbnails="thumbnails"
      />
    </div>
  </div>
</template>
