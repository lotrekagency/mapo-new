<script setup lang="ts">
// Tests: Write, the second tab of Magic Fill's panel (task `write` of the
// gateway), on the article with the mock. Write is on wherever Magic Fill
// is (`mapo.ai.write: true` in nuxt.config.ts): the operator says what to write,
// ticks the fields and sends the record's values as material. The slug
// says `ai: { write: false }`, so Write never lists it, while Extract may
// still fill it. The request below names the fixture "article-write"
// (server/plugins/mapo-ai-fixtures.ts), which answers with a fact of each
// source and something for each check; the material is the text to paste.
// Subtitle and Body are translatable: the record Write reads holds them in
// the form's language.
// Try it:
// - /ai/magic-fill-write/new, with a title: the Write tab lists Title,
//   Subtitle, Excerpt and Body; on a new record every empty text is ticked,
//   so Subtitle, Excerpt and Body, and the title is not, since it holds one;
// - paste the request and the material, Write: the banner's Written by the
//   AI lists the excerpt (too long for the backend's 500 characters) and
//   the body (a number no source gives, a placeholder, a passage copied
//   from the material) whole, the number and the placeholder marked, and
//   their facts behind one line that counts those verified; both wait
//   unticked, since the checks say to fix them first;
// - tick the body, Apply selected, then Restore on its mark, or Undo all; reload
//   and Restore brings the session back, its facts and checks with it;
// - What I send to the AI shows the request, the part "Record" (the title,
//   and the body of the language the form shows) and the fields to write.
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
          Write a title, open Fill with AI and choose the Write tab: Subtitle,
          Excerpt and Body are ticked, the title is not (it holds one), the slug
          is not listed.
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
          Write: the excerpt and the body wait unticked, since the checks say to
          fix them first: the excerpt is longer than the field takes; the body
          has a number no source gives, a placeholder and a passage copied. The
          banner shows each text whole, the number and the placeholder marked;
          the body's facts, behind one line, come from the request and the
          material (verified), from what the model knows and from a page no
          search returned (their addresses shown whole, never links).
        </li>
        <li>
          Tick the body, Apply selected, then Restore on its mark, or Undo all.
        </li>
      </ol>
    </UCard>
  </div>
</template>
