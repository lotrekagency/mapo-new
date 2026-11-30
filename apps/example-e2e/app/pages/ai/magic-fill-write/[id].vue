<script setup lang="ts">
// Tests: Write, the second tab of Magic Fill's panel (task `write` of the
// gateway), on the article with the mock. Write is on wherever Magic Fill
// is (`mapo.ai.write`, true by default): the operator says what to write,
// ticks the fields and sends the record's values as material. The slug
// says `ai: { write: false }`, so Write never lists it, while Extract may
// still fill it. The request below names the fixture "article-write"
// (server/plugins/mapo-ai-fixtures.ts), which answers with a fact of each
// source and something for each check; the material is the text to paste.
// Try it:
// - /ai/magic-fill-write/new, with a title: the Write tab lists Title,
//   Subtitle, Excerpt and Body, Excerpt and Body ticked;
// - paste the request and the material, Write: the banner's Written by the
//   AI lists the excerpt (too long for the backend's 500 characters, so
//   unticked) and the body (ticked), each fact with its source, and the
//   checks: a number no source gives, a placeholder, the passage copied
//   from the material;
// - Apply selected, then Restore on a field's mark, or Undo all; reload
//   and Restore brings the session back, its facts and checks with it;
// - What I send to the AI shows the request, the part "Record" and the
//   fields to write.
// The images from the media library: the sample "Write: images from the
// library" of /ai/magic-fill-blocks/new. A page turns Write off with
// definePageMeta({ magicFill: { write: false } }).
import { WRITE } from "#shared/aiArticleSamples";
import type { AnyFieldDescriptor } from "mapomodule/types";
import {
  AI_ARTICLE_FIELDS,
  AI_ARTICLE_LANGUAGES,
  AI_ARTICLE_SIDEBAR_FIELDS,
} from "~/utils/aiArticleForm";

definePageMeta({
  layout: "mapo-default",
  icon: "i-lucide-pen-line",
  middleware: ["auth"],
});

/** The article's fields, the slug kept from Write: it is built from the title. */
const FIELDS: AnyFieldDescriptor[] = AI_ARTICLE_FIELDS.map((field) =>
  field.key === "slug" ? { ...field, ai: { write: false } } : field,
);

const route = useRoute();
const id = computed(() => String(route.params.id));
const copied = ref<string>();

async function copy(label: string, text: string) {
  await navigator.clipboard.writeText(text);
  copied.value = label;
}
</script>

<template>
  <div class="p-4 max-w-[1400px] mx-auto space-y-4">
    <UAlert
      color="neutral"
      variant="subtle"
      icon="i-lucide-info"
      title="Write, the second tab of Magic Fill"
      description="The AI writes the texts the operator asks for, each fact with its source, and every text waits in the banner. The mock answers the request below with its fixture: no network, no cost."
    />
    <MapoDetail
      :id="id"
      endpoint="/api/articles"
      model-name="Article"
      permission-model="article"
      :fields="FIELDS"
      :sidebar-fields="AI_ARTICLE_SIDEBAR_FIELDS"
      :languages="AI_ARTICLE_LANGUAGES"
      :draft="true"
    />
    <UCard>
      <template #header>
        <p class="font-semibold">Try it</p>
      </template>
      <ol class="list-decimal space-y-2 ps-5 text-sm">
        <li>
          Write a title, open Fill with AI and choose the Write tab: Excerpt and
          Body are ticked, the slug is not listed.
        </li>
        <li>
          Paste the request in "What should the AI write?"
          <UButton
            size="xs"
            variant="soft"
            icon="i-lucide-copy"
            class="ms-2"
            :label="copied === 'request' ? 'Copied' : 'Copy the request'"
            @click="copy('request', WRITE.request)"
          />
        </li>
        <li>
          Paste the material in Text
          <UButton
            size="xs"
            variant="soft"
            icon="i-lucide-copy"
            class="ms-2"
            :label="copied === 'material' ? 'Copied' : 'Copy the material'"
            @click="copy('material', WRITE.material)"
          />
        </li>
        <li>
          Write: the excerpt waits unticked, longer than the field takes; the
          body waits ticked, with its facts (from the request and the material,
          verified; from what the model knows; from a page no search returned;
          words the material does not have) and the checks (a number no source
          gives, a placeholder, the passage copied).
        </li>
        <li>Apply selected, then Restore on a mark, or Undo all.</li>
      </ol>
    </UCard>
  </div>
</template>
