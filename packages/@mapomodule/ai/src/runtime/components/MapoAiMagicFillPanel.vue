<script setup lang="ts">
/**
 * Magic Fill's panel, sliding in from the right: the source (a pasted
 * text, files read through the gateway's `read`, the pages of links read
 * through `read/link`, and Find, where the record's pages found on the web
 * are ticked and become links), the operator's
 * instructions, "What I send to the AI", the provider and the model, and
 * Extract. Closing it neither stops nor loses a call: the banner above the
 * form follows it. The button or the banner renders it, and only the first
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
  MapoAiMagicFillProblem,
} from "../composables/useMapoAiMagicFill";
import { sourceChars } from "../shared/magicFill";
import { isMapoAiLink } from "../shared/read";
import { mapoAiPageName } from "../shared/search";
import type { MapoAiSearchPage } from "../shared/gateway";
import { MAPO_AI_MEDIA_EXTENSIONS } from "../shared/media";
import type { MapoAiProviderChoice } from "../shared/magicFill";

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
  site: searchSite,
  state: searchState,
  answer: searchAnswer,
  error: searchError,
  ticked,
} = magic.search;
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
const canExtract = computed(
  () => problems.value.length === 0 && !isRunning.value,
);
// "Empty" is what every new panel starts as: Extract says it, not a list.
const shownProblems = computed(() =>
  problems.value.filter((problem) => problem.kind !== "empty"),
);
const instructionsOpen = shallowRef(false);
const previewOpen = shallowRef(false);

function problemText(problem: MapoAiMagicFillProblem): string {
  const values =
    "max" in problem
      ? { max: problem.max, chars: "chars" in problem ? problem.chars : 0 }
      : {};
  return t(`mapo.ai.magicFill.problems.${problem.kind}`, values);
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
function linkName(item: MapoAiMagicFillLink): string {
  try {
    const url = new URL(item.address ?? item.url);
    return `${url.host}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return item.url;
  }
}

function linkText(item: MapoAiMagicFillLink): string {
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

function linkIcon(item: MapoAiMagicFillLink): string {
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
    :description="t('mapo.ai.magicFill.intro')"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <div class="space-y-5 text-sm">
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

        <!-- Find: the model searches with its provider's search; the pages
             come back as text, each ticked by the operator, none at first. -->
        <section v-if="takesLinks && searchOffered" class="space-y-2">
          <p class="font-medium">{{ t("mapo.ai.magicFill.search.title") }}</p>
          <div class="flex gap-2">
            <UInput
              v-model="searchSite"
              autocomplete="off"
              :placeholder="t('mapo.ai.magicFill.search.sitePlaceholder')"
              :aria-label="t('mapo.ai.magicFill.search.siteLabel')"
              class="min-w-0 flex-1"
              :disabled="searchState === 'searching'"
              @keydown.enter.prevent="magic.search.find()"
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
              color="neutral"
              variant="outline"
              icon="i-lucide-search"
              :label="t('mapo.ai.magicFill.search.find')"
              @click="magic.search.find()"
            />
          </div>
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
            <ul v-else class="space-y-2">
              <li
                v-for="page in foundPages"
                :key="page.url"
                class="flex items-start gap-2"
              >
                <UCheckbox
                  :model-value="ticked.includes(page.url)"
                  :aria-label="
                    t('mapo.ai.magicFill.search.tick', {
                      name: page.title ?? mapoAiPageName(page.url),
                    })
                  "
                  class="pt-0.5"
                  @update:model-value="
                    magic.search.tick(page.url, $event === true)
                  "
                />
                <div class="min-w-0 flex-1">
                  <a
                    :href="page.url"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="font-medium break-words underline-offset-2 hover:underline"
                    >{{ page.title ?? mapoAiPageName(page.url) }}</a
                  >
                  <p class="truncate text-xs text-muted">
                    {{ pageFacts(page) }}
                  </p>
                  <p v-if="page.why" class="text-xs">{{ page.why }}</p>
                </div>
              </li>
            </ul>
            <UButton
              v-if="foundPages.length"
              icon="i-lucide-link"
              :label="
                t('mapo.ai.magicFill.search.add', { count: ticked.length })
              "
              :disabled="!ticked.length"
              @click="magic.search.addTicked()"
            />
          </template>
        </section>

        <UCollapsible v-if="takesInstructions" v-model:open="instructionsOpen">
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
          :label="t('mapo.ai.magicFill.extract')"
          :loading="isRunning"
          :disabled="!canExtract"
          :title="
            problems.some((problem) => problem.kind === 'empty')
              ? t('mapo.ai.magicFill.problems.empty')
              : undefined
          "
          @click="magic.extract()"
        />
      </div>
    </template>
  </USlideover>
</template>
