<script setup lang="ts">
// The icon beside a row whose texts are cut to one line (`useTruncatedTexts`
// in utils/textOverflow.ts): its tooltip shows them whole. The texts stay
// whole in the page, so screen readers already read them: the icon is hidden
// from them. Internal to the form package, not registered for apps.

defineProps<{
  /** The full texts the row cuts, one per line. */
  texts: string[];
}>();
</script>

<template>
  <!-- Nuxt UI's tooltip is one line high and cuts its text: these lines wrap. -->
  <UTooltip :ui="{ content: 'h-auto max-w-sm py-1.5' }">
    <span class="inline-flex shrink-0 text-gray-400" aria-hidden="true">
      <UIcon name="i-lucide-info" class="h-3.5 w-3.5" />
    </span>
    <template #content>
      <span class="flex flex-col gap-0.5 whitespace-normal wrap-break-word">
        <span v-for="(text, i) in texts" :key="i">{{ text }}</span>
      </span>
    </template>
  </UTooltip>
</template>
