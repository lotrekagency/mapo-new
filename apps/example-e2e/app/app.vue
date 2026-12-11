<script setup lang="ts">
import { en, it } from "@nuxt/ui/locale";

// Nuxt UI's calendars, time inputs and built-in labels take their language
// from <UApp>, not from vue-i18n: hand them the one the switcher sets.
const uiLocales = { en, it };
const { locale } = useI18n();
</script>

<template>
  <UApp :locale="uiLocales[locale]">
    <NuxtLayout>
      <!-- Language switcher available on every page, so any scenario can be
           re-checked in a second locale without leaving it. -->
      <template #topbar:right>
        <MapoLangSwitcher size="sm" />
      </template>

      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
