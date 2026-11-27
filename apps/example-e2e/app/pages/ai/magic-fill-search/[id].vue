<script setup lang="ts">
// Tests: Find, the web search of Magic Fill, on the one page of the app that
// asks for it: `mapo.ai.search` is "pages" in nuxt.config.ts, and this page
// turns it on with `definePageMeta({ magicFill: { search: true } })`. The
// mock searches its fixture "event-search" (server/plugins/mapo-ai-fixtures.ts)
// when the words in Find's search field carry its mark (or the record's
// title does), and finds two of this app's pages about an "Autumn festival":
// the city's own and a namesake in another town (public/ai-files/search/).
// The operator previews them, ticks the right one, which becomes a link
// without a second reading, and Extract fills the empty article from it.
import {
  AI_ARTICLE_FIELDS,
  AI_ARTICLE_LANGUAGES,
  AI_ARTICLE_SIDEBAR_FIELDS,
} from "~/utils/aiArticleForm";

definePageMeta({
  layout: "mapo-default",
  icon: "i-lucide-sparkles",
  middleware: ["auth"],
  magicFill: { search: true },
});

const route = useRoute();
const id = computed(() => String(route.params.id));
/** The words that make the mock search its fixture. */
const WORDS = "Autumn festival #mock:fixture=event-search";
const copied = ref(false);

async function copyWords() {
  await navigator.clipboard.writeText(WORDS);
  copied.value = true;
}
</script>

<template>
  <div class="p-4 max-w-[1400px] mx-auto space-y-4">
    <UAlert
      color="neutral"
      variant="subtle"
      icon="i-lucide-info"
      title="Find on the web, only on this page"
      description='mapo.ai.search is "pages", and this page asks for it with definePageMeta({ magicFill: { search: true } }). The mock searches its fixtures: no network, no cost.'
    />
    <MapoDetail
      :id="id"
      endpoint="/api/articles"
      model-name="Article"
      permission-model="article"
      :fields="AI_ARTICLE_FIELDS"
      :sidebar-fields="AI_ARTICLE_SIDEBAR_FIELDS"
      :languages="AI_ARTICLE_LANGUAGES"
    />
    <UCard>
      <template #header>
        <p class="font-semibold">Try it</p>
      </template>
      <ol class="list-decimal space-y-1 ps-5 text-sm">
        <li>
          Leave the article empty and open Fill with AI: Find on the web comes
          first. Write these words in its search field and press Enter:
          <code>{{ WORDS }}</code>
          <UButton
            size="xs"
            variant="soft"
            icon="i-lucide-copy"
            class="ms-2"
            :label="copied ? 'Copied' : 'Copy'"
            @click="copyWords"
          />
        </li>
        <li>
          The mock proposes two pages, the festival's own and a namesake in
          another town, none ticked; a third address it made up never shows.
          Preview shows the start of a page's text, read by the link reader.
        </li>
        <li>
          Tick the festival's own page and press Add to the links: it joins the
          Web pages below, with no second reading when you previewed it.
        </li>
        <li>
          Press Extract: the values come from the page, each with its quote,
          into the empty article.
        </li>
      </ol>
    </UCard>
  </div>
</template>
