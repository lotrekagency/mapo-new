<script setup lang="ts">
import { en, it } from "@nuxt/ui/locale";

// Nuxt UI's calendars, time inputs and built-in labels take their language
// from <UApp>, not from vue-i18n: hand them the admin's.
const uiLocales = { en, it };
const { locale } = useI18n();
</script>

<template>
  <UApp :locale="uiLocales[locale]">
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
