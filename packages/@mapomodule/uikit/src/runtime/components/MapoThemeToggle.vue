<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useNuxtApp } from "#app";

/** The part of `@nuxtjs/color-mode`'s `$colorMode` the toggle reads and writes. */
interface ColorModeState {
  preference: string;
  value: string;
  forced?: boolean;
}

const { t } = useI18n();

// Read from the app at runtime instead of importing `useColorMode`: an app
// that turns off Nuxt UI's colour mode has no `@nuxtjs/color-mode`, and the
// toggle then renders nothing instead of breaking the build.
const colorMode = useNuxtApp().$colorMode as ColorModeState | undefined;

// A forced mode (`mapo.uikit.darkMode: false`, or a page's `colorMode` meta)
// ignores the preference, so the toggle would do nothing.
const canToggle = computed(() => !!colorMode && !colorMode.forced);
const isDark = computed(() => colorMode?.value === "dark");

// The server renders before the browser restores the stored mode, and
// hydration keeps the server's attributes: the label follows the mode once
// mounted, so a page restored dark does not keep "switch to dark".
const mounted = ref(false);
onMounted(() => {
  mounted.value = true;
});
const label = computed(() =>
  mounted.value && isDark.value
    ? t("mapo.themeToggle.light")
    : t("mapo.themeToggle.dark"),
);

function toggle() {
  if (!colorMode) return;
  colorMode.preference = isDark.value ? "light" : "dark";
}
</script>

<template>
  <UButton
    v-if="canToggle"
    variant="ghost"
    color="neutral"
    square
    :aria-label="label"
    @click="toggle"
  >
    <!-- Both icons render and the `dark` class on <html> shows one: the server
         renders before the browser restores the stored mode, so an icon picked
         in the script would be wrong until hydration. -->
    <UIcon name="i-lucide-sun" class="hidden size-5 dark:inline-block" />
    <UIcon name="i-lucide-moon" class="size-5 dark:hidden" />
  </UButton>
</template>
