<script setup lang="ts">
/**
 * Magic Fill's panel, sliding in from the right. Its tabs, where the app
 * offers Write: Extract, which fills the record from the source, and
 * Write, which writes the texts of the fields the operator ticks from
 * their request, with the record's values when asked. Then the material
 * both share: Find first, where the operator's words and the record lead
 * the model to pages on the web, previewed, ticked and made links; the
 * source (a pasted text, files read through the gateway's `read`, the
 * pages of links read through `read/link`); Extract's instructions, "What
 * I send to the AI", the provider and the model, and the tab's button.
 * Closing it neither stops nor loses a call: the banner above the form
 * follows it. The button or the banner renders it, and only the first
 * panel mounted on a detail shows: one slideover, whoever renders it.
 */
import { computed, onBeforeUnmount, shallowRef } from "vue";
import {
  joinMagicFill,
  useMapoAiMagicFill,
} from "../composables/useMapoAiMagicFill";
import type {
  MapoAiMagicFillDetail,
  MapoAiMagicFillFile,
  MapoAiMagicFillLink,
  MapoAiMagicFillWriteField,
  MapoAiMagicFillWriteProblem,
} from "../composables/useMapoAiMagicFill";
import { sourceChars } from "../shared/magicFill";
import { isMapoAiLink } from "../shared/read";
import { mapoAiPageName } from "../shared/search";
import type { MapoAiSearchPage } from "../shared/gateway";
import { MAPO_AI_MEDIA_EXTENSIONS } from "../shared/media";
import type { MapoAiProviderChoice } from "../shared/magicFill";

/** A link, or a page of Find read for its preview: what its line says. */
type LinkRead = Omit<MapoAiMagicFillLink, "id">;

const props = defineProps<{
  /** The detail it fills: the context of `MapoDetail`, from `useMapoDetail()`. */
  detail: MapoAiMagicFillDetail;
}>();

const magic = useMapoAiMagicFill(props.detail);
const {
  t,
  open,
  text,
  files,
  links,
  instructions,
  choice,
  choices,
  status,
  parts,
  problems,
  phase,
} = magic;
const { error } = magic.fill;
const {
  offered: searchOffered,
  query: searchQuery,
  site: searchSite,
  state: searchState,
  answer: searchAnswer,
  error: searchError,
  ticked,
  previews: pagePreviews,
} = magic.search;
const {
  offered: writeOffered,
  request: writeRequest,
  fields: writeFields,
  record: writeRecord,
  problems: writeProblems,
  searches: writeSearches,
  search: writeSearch,
} = magic.write;
const presence = joinMagicFill(magic, "panel");
onBeforeUnmount(presence.leave);
const { isFirst } = presence;

/** The upload stays empty: what the operator chooses goes to Magic Fill's list. */
const NO_FILES: File[] = [];

const limits = computed(() => status.value?.limits);
const readers = computed(() => status.value?.readers ?? []);
const takesFiles = computed(
  () => (limits.value?.maxFileBytes ?? 1) > 0 && readers.value.length > 0,
);
const takesLinks = computed(() => status.value?.links === true);

// ─── Extract or Write ───────────────────────────────────────────────────

const isWriting = computed(
  () => writeOffered.value && magic.mode.value === "write",
);
const modeItems = computed(() => [
  {
    label: t("mapo.ai.magicFill.extract"),
    value: "extract",
    icon: "i-lucide-scan-text",
  },
  {
    label: t("mapo.ai.magicFill.write.tab"),
    value: "write",
    icon: "i-lucide-pen-line",
  },
]);
const modeTab = computed({
  get: () => magic.mode.value,
  set: (value: string | number) => {
    magic.mode.value = value === "write" ? "write" : "extract";
  },
});
const requestText = computed(() =>
  t("mapo.ai.magicFill.chars", {
    n: writeRequest.value.trim().length,
    max: limits.value?.maxInstructionsChars ?? 0,
  }),
);

/** What a field's line says under its label: what it holds, and its limit. */
function writeFieldNote(field: MapoAiMagicFillWriteField): string {
  if (field.kind === "media") {
    return field.holds
      ? t("mapo.ai.magicFill.write.mediaHolds")
      : t("mapo.ai.magicFill.write.mediaEmpty");
  }
  const held = field.current
    ? t("mapo.ai.magicFill.write.holds", { value: field.current })
    : t("mapo.ai.magicFill.write.holdsValue");
  const state = field.holds ? held : t("mapo.ai.magicFill.write.empty");
  const limit =
    field.maxLength !== undefined
      ? t("mapo.ai.magicFill.write.upTo", { max: field.maxLength })
      : "";
  return [state, limit].filter(Boolean).join(" · ");
}

// ─── Find ────────────────────────────────────────────────────────────────

const foundPages = computed<readonly MapoAiSearchPage[]>(() =>
  searchAnswer.value?.status === "found" ? searchAnswer.value.pages : [],
);
/** What the line under Find says: what goes out, where the search is, or why it stopped. */
const searchLine = computed(() => {
  if (searchState.value === "searching") {
    return t("mapo.ai.magicFill.search.searching");
  }
  if (searchState.value === "failed") return searchError.value ?? "";
  if (searchAnswer.value?.status === "refused") {
    return t("mapo.ai.magicFill.search.refused", {
      text: searchAnswer.value.refusal,
    });
  }
  return t("mapo.ai.magicFill.search.hint");
});
const searchQueries = computed(() =>
  (searchAnswer.value?.queries ?? []).map((query) => `"${query}"`).join(", "),
);
/** A found page's name: its title, else its host and path. */
function pageName(page: MapoAiSearchPage): string {
  return page.title ?? mapoAiPageName(page.url);
}

/** A page with no preview yet, or one whose reading gave no text and may be tried again. */
function canPreview(url: string): boolean {
  const seen = pagePreviews.value.get(url);
  return !seen || (seen.state !== "reading" && seen.state !== "read");
}

/** A ticked page still being read for its preview: Add waits for it, so it is read once. */
const isTickedReading = computed(() =>
  ticked.value.some((url) => pagePreviews.value.get(url)?.state === "reading"),
);

/** Enter searches, unless it ends the composition of an input method. */
function findOnEnter(event: KeyboardEvent): void {
  if (event.isComposing) return;
  event.preventDefault();
  void magic.search.find();
}

/** The start of a page's text, with "…" when there is more. */
function previewExcerpt(url: string): string {
  const seen = pagePreviews.value.get(url);
  const excerpt = seen?.excerpt ?? "";
  const isCut = (seen?.chars ?? 0) > excerpt.length;
  return isCut ? `${excerpt}…` : excerpt;
}

/** What a page's preview says under its text: its characters, or why it was not read. */
function previewText(url: string): string {
  const seen = pagePreviews.value.get(url);
  return seen ? linkText(seen) : "";
}

/** A found page's host, and its date when the search gave one. */
function pageFacts(page: MapoAiSearchPage): string {
  return [hostOf(page.url), page.date].filter(Boolean).join(" · ");
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}
const takesInstructions = computed(
  () => (limits.value?.maxInstructionsChars ?? 1) > 0,
);
// The operator's media files are taken too, where the gateway checks them.
const accept = computed(() =>
  [
    ...readers.value.flatMap((reader) => [
      ...reader.extensions.map((extension) => `.${extension}`),
      ...reader.types,
    ]),
    ...(status.value?.mediaFiles === true
      ? Object.values(MAPO_AI_MEDIA_EXTENSIONS)
          .flat()
          .map((extension) => `.${extension}`)
      : []),
  ].join(","),
);
const filesHint = computed(() =>
  t("mapo.ai.magicFill.filesHint", {
    formats: readers.value
      .map((reader) => reader.label ?? reader.id)
      .join(", "),
    size: sizeText(limits.value?.maxFileBytes ?? 0),
  }),
);
const charsText = computed(() => {
  const n = sourceChars(parts.value);
  const max = limits.value?.maxSourceChars;
  return max === undefined
    ? t("mapo.ai.magicFill.charsNoLimit", { n })
    : t("mapo.ai.magicFill.chars", { n, max });
});
const instructionsText = computed(() =>
  t("mapo.ai.magicFill.chars", {
    n: instructions.value.trim().length,
    max: limits.value?.maxInstructionsChars ?? 0,
  }),
);

/** The id of a choice in the select. */
function keyOf(one: MapoAiProviderChoice): string {
  return `${one.provider}/${one.model}`;
}
const choiceItems = computed(() =>
  choices.value.map((one) => ({
    label: `${one.providerLabel} · ${one.model}`,
    value: keyOf(one),
  })),
);
const choiceKey = computed({
  get: () => (choice.value ? keyOf(choice.value) : undefined),
  set: (key: string | undefined) => {
    choice.value = choices.value.find((one) => keyOf(one) === key);
  },
});

const isRunning = computed(() => phase.value !== "idle");
const canRun = computed(() => {
  const found = isWriting.value ? writeProblems.value : problems.value;
  return found.length === 0 && !isRunning.value;
});
// "Empty", or no request, is what every new panel starts as: the button
// says it, not a list.
const shownProblems = computed<MapoAiMagicFillWriteProblem[]>(() =>
  isWriting.value
    ? writeProblems.value.filter((problem) => problem.kind !== "no-request")
    : problems.value.filter((problem) => problem.kind !== "empty"),
);
/** What the button says while it cannot run for what every panel starts as. */
const runTitle = computed(() => {
  const found = isWriting.value ? writeProblems.value : problems.value;
  const first = isWriting.value ? "no-request" : "empty";
  return found.some((problem) => problem.kind === first)
    ? t(`mapo.ai.magicFill.problems.${first}`)
    : undefined;
});

function run(): void {
  if (isWriting.value) void magic.write.write();
  else void magic.extract();
}
const instructionsOpen = shallowRef(false);
const previewOpen = shallowRef(false);

function problemText(problem: MapoAiMagicFillWriteProblem): string {
  const values =
    "max" in problem
      ? { max: problem.max, chars: "chars" in problem ? problem.chars : 0 }
      : {};
  // Write's request goes as the instructions, and has their limit.
  const isRequest = isWriting.value && problem.kind === "instructions-too-long";
  const kind = isRequest ? "request-too-long" : problem.kind;
  return t(`mapo.ai.magicFill.problems.${kind}`, values);
}

function fileText(file: MapoAiMagicFillFile): string {
  if (file.detail) return t(`mapo.ai.magicFill.readDetails.${file.detail}`);
  const text = t(`mapo.ai.magicFill.fileStates.${file.state}`, {
    n: file.chars ?? 0,
    kind: file.kind ? t(`mapo.ai.magicFill.media.kinds.${file.kind}`) : "",
    reason: file.reason
      ? t(`mapo.ai.magicFill.media.refusals.${file.reason}`)
      : "",
  });
  return withUnreadPages(text, file.pagesUnread);
}

/** A PDF read in part: how many of its pages had no text. */
function withUnreadPages(text: string, pages: number | undefined): string {
  if (!pages) return text;
  return `${text} · ${t("mapo.ai.magicFill.readDetails.unread", { n: pages })}`;
}

function fileIcon(file: MapoAiMagicFillFile): string {
  if (file.state === "reading") return "i-lucide-loader-circle";
  if (file.state === "read") return "i-lucide-file-text";
  if (file.state === "media") return "i-lucide-image";
  return "i-lucide-file-x";
}

/** A file whose state is no failure: read, or a medium that passed the checks. */
function isFileFine(file: MapoAiMagicFillFile): boolean {
  return file.state === "read" || file.state === "media";
}

/** The link being written, before Read sends it. */
const link = shallowRef("");
/** Read was asked for a text that is no address of the web. */
const isLinkInvalid = shallowRef(false);

function readLink(): void {
  const written = link.value.trim();
  if (!written) return;
  if (!isMapoAiLink(written)) {
    isLinkInvalid.value = true;
    return;
  }
  isLinkInvalid.value = false;
  magic.attachLink(written);
  link.value = "";
}

/** A link as the list shows it: its host and path, without the query. */
function linkName(item: LinkRead): string {
  try {
    const url = new URL(item.address ?? item.url);
    return `${url.host}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return item.url;
  }
}

function linkText(item: LinkRead): string {
  if (item.detail) return t(`mapo.ai.magicFill.readDetails.${item.detail}`);
  const reason = item.reason
    ? t(`mapo.ai.magicFill.linkReasons.${item.reason}`)
    : "";
  const text = t(`mapo.ai.magicFill.linkStates.${item.state}`, {
    n: item.chars ?? 0,
    status: item.httpStatus ?? 0,
    reason,
  });
  return withUnreadPages(text, item.pagesUnread);
}

function linkIcon(item: LinkRead): string {
  if (item.state === "reading") return "i-lucide-loader-circle";
  if (item.state === "read") return "i-lucide-globe";
  return "i-lucide-link-2-off";
}

/** The files the operator chooses go to Magic Fill; the upload stays empty. */
function onFiles(chosen: File[] | File | null | undefined): void {
  const list = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
  if (list.length) magic.attach(list);
}

function sizeText(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function close(): void {
  open.value = false;
}
</script>

<template>
  <USlideover
    v-if="isFirst"
    v-model:open="open"
    :title="t('mapo.ai.magicFill.title')"
    :description="
      isWriting
        ? t('mapo.ai.magicFill.write.intro')
        : t('mapo.ai.magicFill.intro')
    "
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <div class="space-y-5 text-sm">
        <UTabs
          v-if="writeOffered"
          v-model="modeTab"
          :items="modeItems"
          :content="false"
          class="w-full"
        />
        <!-- Write: the request, the fields to write, then the material,
             the record's values first. -->
        <template v-if="isWriting">
          <UFormField
            :label="t('mapo.ai.magicFill.write.request')"
            :help="requestText"
          >
            <UTextarea
              v-model="writeRequest"
              class="w-full"
              :rows="3"
              autoresize
              :maxrows="10"
              :placeholder="t('mapo.ai.magicFill.write.requestPlaceholder')"
            />
          </UFormField>
          <fieldset class="space-y-1.5">
            <legend class="font-medium">
              {{ t("mapo.ai.magicFill.write.fields") }}
            </legend>
            <template v-if="!writeFields.length">
              <p class="text-xs text-muted">
                {{ t("mapo.ai.magicFill.write.noFields") }}
              </p>
            </template>
            <UCheckbox
              v-for="field in writeFields"
              :key="field.key"
              :model-value="magic.write.isTicked(field.key)"
              :label="field.label"
              :description="writeFieldNote(field)"
              :ui="{ description: 'text-xs text-muted' }"
              @update:model-value="magic.write.tick(field.key, $event === true)"
            />
          </fieldset>
          <section class="space-y-2 border-t border-default pt-5">
            <p class="font-medium">
              {{ t("mapo.ai.magicFill.write.material") }}
            </p>
            <UCheckbox
              v-model="writeRecord"
              :label="t('mapo.ai.magicFill.write.record')"
              :description="t('mapo.ai.magicFill.write.recordHint')"
              :ui="{ description: 'text-xs text-muted' }"
            />
            <UCheckbox
              v-if="writeSearches"
              v-model="writeSearch"
              :label="t('mapo.ai.magicFill.write.search')"
              :description="t('mapo.ai.magicFill.write.searchHint')"
              :ui="{ description: 'text-xs text-muted' }"
            />
          </section>
        </template>
        <!-- Find, first: the operator's words; the model searches with its
             provider's search, and the pages come back as text, each ticked
             by the operator, none at first, each with a preview of its text
             read by the link reader. -->
        <section
          v-if="takesLinks && searchOffered"
          class="space-y-2 border-b border-default pb-5"
        >
          <p class="font-medium">{{ t("mapo.ai.magicFill.search.title") }}</p>
          <div class="flex gap-2">
            <UInput
              v-model="searchQuery"
              icon="i-lucide-search"
              autocomplete="off"
              :placeholder="t('mapo.ai.magicFill.search.queryPlaceholder')"
              :aria-label="t('mapo.ai.magicFill.search.queryLabel')"
              class="min-w-0 flex-1"
              :disabled="searchState === 'searching'"
              @keydown.enter="findOnEnter"
            />
            <UButton
              v-if="searchState === 'searching'"
              color="neutral"
              variant="outline"
              icon="i-lucide-x"
              :label="t('mapo.ai.magicFill.search.cancel')"
              @click="magic.search.cancel()"
            />
            <UButton
              v-else
              icon="i-lucide-search"
              :label="t('mapo.ai.magicFill.search.find')"
              @click="magic.search.find()"
            />
          </div>
          <UInput
            v-model="searchSite"
            size="sm"
            icon="i-lucide-globe"
            autocomplete="off"
            :placeholder="t('mapo.ai.magicFill.search.sitePlaceholder')"
            :aria-label="t('mapo.ai.magicFill.search.siteLabel')"
            class="w-full"
            :disabled="searchState === 'searching'"
            @keydown.enter="findOnEnter"
          />
          <p
            class="text-xs"
            :class="
              searchState === 'failed' || searchState === 'refused'
                ? 'text-error'
                : 'text-muted'
            "
            aria-live="polite"
          >
            {{ searchLine }}
          </p>
          <template v-if="searchState === 'found'">
            <p v-if="searchQueries" class="text-xs text-muted">
              {{
                t("mapo.ai.magicFill.search.searched", {
                  queries: searchQueries,
                })
              }}
            </p>
            <p v-if="!foundPages.length" class="text-sm text-muted">
              {{ t("mapo.ai.magicFill.search.none") }}
            </p>
            <ul v-else class="space-y-3">
              <li
                v-for="page in foundPages"
                :key="page.url"
                class="flex items-start gap-2"
              >
                <UCheckbox
                  :model-value="ticked.includes(page.url)"
                  :aria-label="
                    t('mapo.ai.magicFill.search.tick', {
                      name: pageName(page),
                    })
                  "
                  class="pt-0.5"
                  @update:model-value="
                    magic.search.tick(page.url, $event === true)
                  "
                />
                <div class="min-w-0 flex-1 space-y-1">
                  <a
                    :href="page.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="font-medium break-words underline-offset-2 hover:underline"
                    >{{ pageName(page) }}</a
                  >
                  <p class="truncate text-xs text-muted">
                    {{ pageFacts(page) }}
                  </p>
                  <p v-if="page.why" class="text-xs">{{ page.why }}</p>
                  <UButton
                    v-if="canPreview(page.url)"
                    size="xs"
                    color="neutral"
                    variant="link"
                    class="px-0"
                    icon="i-lucide-eye"
                    :label="t('mapo.ai.magicFill.search.preview')"
                    :aria-label="
                      t('mapo.ai.magicFill.search.previewOf', {
                        name: pageName(page),
                      })
                    "
                    @click="magic.search.preview(page.url)"
                  />
                  <!-- Always there, so a reader announces what the preview says. -->
                  <div aria-live="polite">
                    <template v-if="pagePreviews.get(page.url)">
                      <p
                        v-if="pagePreviews.get(page.url)?.excerpt"
                        class="rounded-md bg-elevated/50 p-2 text-xs break-words"
                      >
                        {{ previewExcerpt(page.url) }}
                      </p>
                      <p
                        class="mt-1 text-xs"
                        :class="
                          pagePreviews.get(page.url)?.state === 'read' ||
                          pagePreviews.get(page.url)?.state === 'reading'
                            ? 'text-muted'
                            : 'text-error'
                        "
                      >
                        {{ previewText(page.url) }}
                      </p>
                    </template>
                  </div>
                </div>
              </li>
            </ul>
            <UButton
              v-if="foundPages.length"
              icon="i-lucide-link"
              :label="
                t('mapo.ai.magicFill.search.add', { count: ticked.length })
              "
              :disabled="!ticked.length || isTickedReading"
              @click="magic.search.addTicked()"
            />
          </template>
        </section>

        <section class="space-y-1">
          <label for="mapo-ai-magic-fill-text" class="font-medium">
            {{ t("mapo.ai.magicFill.text") }}
          </label>
          <UTextarea
            id="mapo-ai-magic-fill-text"
            v-model="text"
            class="w-full"
            :rows="8"
            autoresize
            :maxrows="16"
            :placeholder="t('mapo.ai.magicFill.textPlaceholder')"
          />
          <p class="text-xs text-muted">{{ charsText }}</p>
        </section>

        <section v-if="takesFiles" class="space-y-2">
          <p class="font-medium">{{ t("mapo.ai.magicFill.files") }}</p>
          <UFileUpload
            :model-value="NO_FILES"
            multiple
            :accept="accept"
            :preview="false"
            :label="t('mapo.ai.magicFill.filesLabel')"
            :description="filesHint"
            class="w-full"
            @update:model-value="onFiles"
          />
          <ul v-if="files.length" class="space-y-1">
            <li
              v-for="file in files"
              :key="file.id"
              class="flex items-center gap-2"
            >
              <UIcon
                :name="fileIcon(file)"
                class="size-4 shrink-0"
                :class="
                  file.state === 'reading'
                    ? 'animate-spin motion-reduce:animate-none'
                    : ''
                "
                aria-hidden="true"
              />
              <span class="min-w-0 flex-1 truncate">{{ file.name }}</span>
              <span
                class="shrink-0 text-xs"
                :class="isFileFine(file) ? 'text-muted' : 'text-error'"
              >
                {{ fileText(file) }}
              </span>
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-x"
                :aria-label="
                  t('mapo.ai.magicFill.removeFile', { name: file.name })
                "
                @click="magic.detach(file.id)"
              />
            </li>
          </ul>
        </section>

        <section v-if="takesLinks" class="space-y-2">
          <p class="font-medium">{{ t("mapo.ai.magicFill.links") }}</p>
          <div class="flex gap-2">
            <UInput
              v-model="link"
              type="url"
              inputmode="url"
              autocomplete="off"
              :placeholder="t('mapo.ai.magicFill.linkPlaceholder')"
              :aria-label="t('mapo.ai.magicFill.linkLabel')"
              :aria-invalid="isLinkInvalid"
              :color="isLinkInvalid ? 'error' : undefined"
              class="min-w-0 flex-1"
              @update:model-value="isLinkInvalid = false"
              @keydown.enter.prevent="readLink"
            />
            <UButton
              color="neutral"
              variant="outline"
              icon="i-lucide-link"
              :label="t('mapo.ai.magicFill.readLink')"
              :disabled="!link.trim()"
              @click="readLink"
            />
          </div>
          <p
            class="text-xs"
            :class="isLinkInvalid ? 'text-error' : 'text-muted'"
            aria-live="polite"
          >
            {{
              isLinkInvalid
                ? t("mapo.ai.magicFill.linkInvalid")
                : t("mapo.ai.magicFill.linksHint")
            }}
          </p>
          <ul v-if="links.length" class="space-y-1">
            <li
              v-for="item in links"
              :key="item.id"
              class="flex items-center gap-2"
            >
              <UIcon
                :name="linkIcon(item)"
                class="size-4 shrink-0"
                :class="
                  item.state === 'reading'
                    ? 'animate-spin motion-reduce:animate-none'
                    : ''
                "
                aria-hidden="true"
              />
              <span
                class="min-w-0 flex-1 truncate"
                :title="item.address ?? item.url"
              >
                {{ linkName(item) }}
              </span>
              <span
                class="shrink-0 text-xs"
                :class="item.state === 'read' ? 'text-muted' : 'text-error'"
              >
                {{ linkText(item) }}
              </span>
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-x"
                :aria-label="
                  t('mapo.ai.magicFill.removeLink', { name: linkName(item) })
                "
                @click="magic.detachLink(item.id)"
              />
            </li>
          </ul>
        </section>

        <UCollapsible
          v-if="takesInstructions && !isWriting"
          v-model:open="instructionsOpen"
        >
          <UButton
            color="neutral"
            variant="ghost"
            class="px-0"
            :label="t('mapo.ai.magicFill.instructions')"
            :trailing-icon="
              instructionsOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'
            "
          />
          <template #content>
            <div class="space-y-1 pt-1">
              <UTextarea
                v-model="instructions"
                class="w-full"
                :rows="3"
                autoresize
                :aria-label="t('mapo.ai.magicFill.instructions')"
              />
              <p class="text-xs text-muted">
                {{ t("mapo.ai.magicFill.instructionsHint") }}
                {{ instructionsText }}
              </p>
            </div>
          </template>
        </UCollapsible>

        <UCollapsible v-model:open="previewOpen">
          <UButton
            color="neutral"
            variant="ghost"
            class="px-0"
            :label="t('mapo.ai.magicFill.whatISend')"
            :trailing-icon="
              previewOpen ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'
            "
          />
          <template #content>
            <MapoAiMagicFillPreview class="pt-1" :detail="detail" />
          </template>
        </UCollapsible>

        <section class="space-y-1">
          <label for="mapo-ai-magic-fill-model" class="font-medium">
            {{ t("mapo.ai.magicFill.model") }}
          </label>
          <USelect
            v-if="choiceItems.length > 1"
            id="mapo-ai-magic-fill-model"
            v-model="choiceKey"
            class="w-full"
            :items="choiceItems"
            :aria-label="t('mapo.ai.magicFill.model')"
          />
          <p v-else-if="choice" id="mapo-ai-magic-fill-model">
            {{ choice.providerLabel }} · {{ choice.model }}
          </p>
          <p v-if="choice" class="text-xs text-muted">
            {{
              t("mapo.ai.magicFill.sentTo", { provider: choice.providerLabel })
            }}
          </p>
        </section>

        <ul v-if="shownProblems.length" class="space-y-1 text-error">
          <li v-for="problem in shownProblems" :key="problem.kind">
            {{ problemText(problem) }}
          </li>
        </ul>
        <UAlert
          v-if="error && !isRunning"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="error.message"
        />
      </div>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('mapo.ai.magicFill.close')"
          @click="close"
        />
        <UButton
          v-if="isRunning"
          color="neutral"
          variant="outline"
          :label="t('mapo.ai.magicFill.cancel')"
          @click="magic.cancel()"
        />
        <UButton
          icon="i-lucide-sparkles"
          :label="
            isWriting
              ? t('mapo.ai.magicFill.write.run')
              : t('mapo.ai.magicFill.extract')
          "
          :loading="isRunning"
          :disabled="!canRun"
          :title="runTitle"
          @click="run"
        />
      </div>
    </template>
  </USlideover>
</template>
