<script setup lang="ts">
// Tests: the media of a source, with @mapomodule/ai.
// - Read the museum's page (public/ai-files/media/museo.html) from its link:
//   read/link gives its text, each image, video and sound marked where it
//   stands (![alt](M1)), and its media with a ticket each: those of its main
//   content, the documents it links, and what it names for itself (Open
//   Graph, JSON-LD). The header's logo, the tracking pixel and the icon are
//   left out.
// - Fetch a medium: useMapoAiMedia().fetchMedium() posts its ticket to
//   POST /_mapo/ai/media, which fetches it with the guard of links (this
//   app's own host is opened in development, nuxt.config.ts), checks it by
//   its bytes and cleans it. cupola.jpg loses its Exif with a position, an
//   author and a file appended after the image; cupola-iphone.heic its Exif,
//   in place; trappola.jpg is a web page, refused as no image;
//   programma-js.pdf has JavaScript; cupola.mp4 is a stand-in no browser
//   plays, passed by its type.
// - Check the operator's files: checkFile() posts a file to
//   POST /_mapo/ai/media/check, which checks it the same way, even with
//   links off: the SVG, the archive and the TIFF are refused.
// Nothing reaches the media library: uploading is the operator's, with
// useMediaStore() of uikit, in Magic Fill (next step).
import type {
  MapoAiMediaAnswer,
  MapoAiMediaCandidate,
  MapoAiReadLinkResponse,
} from "mapomodule/types";

definePageMeta({
  layout: "mapo-default",
  label: "AI media",
  icon: "i-lucide-images",
  middleware: ["auth"],
});

const origin = useRequestURL().origin;
const { status, refresh } = useMapoAiStatus();
const { readLink } = useMapoAiRead();
const { fetchMedium, checkFile } = useMapoAiMedia();

const link = ref(`${origin}/ai-files/media/museo.html`);
const reading = ref(false);
const answer = ref<MapoAiReadLinkResponse>();
const failure = ref("");

type Result = { text: string; color: "success" | "error"; preview?: string };
/** What each medium of the page gave, by its reference. */
const fetched = reactive<Record<string, Result>>({});
/** What each file checked gave, by its name. */
const checked = reactive<Record<string, Result>>({});

/** The samples sent as the operator's own files. */
const SAMPLES = [
  "cupola.jpg",
  "telescopio.png",
  "logo.svg",
  "archivio.zip",
  "scansione.tiff",
  "trappola.jpg",
];

onMounted(() => refresh());

const media = computed<MapoAiMediaCandidate[]>(() => {
  const read = answer.value;
  return read?.status === "read" ? (read.media ?? []) : [];
});

async function readPage() {
  reading.value = true;
  failure.value = "";
  answer.value = undefined;
  try {
    answer.value = await readLink(link.value);
  } catch (error) {
    failure.value = error instanceof Error ? error.message : String(error);
  } finally {
    reading.value = false;
  }
}

/** A line that says what the gateway gave, and a preview of an image. */
function described(result: MapoAiMediaAnswer) {
  if (result.status !== "ready") {
    const why =
      "reason" in result
        ? result.reason
        : "httpStatus" in result
          ? result.httpStatus
          : "maxBytes" in result
            ? `${result.maxBytes} bytes at most`
            : "";
    return {
      text: `${result.status}${why ? `: ${why}` : ""}`,
      color: "error" as const,
    };
  }
  const { file, cleaned } = result;
  const taken = cleaned.length
    ? `took away ${cleaned.join(", ")}`
    : "nothing to take away";
  return {
    text: `${file.name} · ${file.type} · ${file.size} bytes · ${taken}`,
    color: "success" as const,
    ...(file.type.startsWith("image/")
      ? { preview: URL.createObjectURL(file) }
      : {}),
  };
}

async function fetchOne(candidate: MapoAiMediaCandidate) {
  try {
    fetched[candidate.ref] = described(await fetchMedium(candidate));
  } catch (error) {
    fetched[candidate.ref] = {
      text: error instanceof Error ? error.message : String(error),
      color: "error",
    };
  }
}

async function checkSample(name: string) {
  try {
    const blob = await $fetch<Blob>(`/ai-files/media/${name}`, {
      responseType: "blob",
    });
    checked[name] = described(await checkFile(new File([blob], name)));
  } catch (error) {
    checked[name] = {
      text: error instanceof Error ? error.message : String(error),
      color: "error",
    };
  }
}

async function checkOwn(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  checked[file.name] = described(await checkFile(file));
  input.value = "";
}
</script>

<template>
  <div class="mx-auto flex max-w-4xl flex-col gap-6 p-6">
    <UCard>
      <template #header>
        <h1 class="text-lg font-semibold">The media of a source</h1>
      </template>
      <p class="text-sm text-muted">
        Sources give their media:
        <UBadge :color="status?.media ? 'success' : 'neutral'" variant="subtle">
          {{ status?.media ? "on" : "off" }}
        </UBadge>
        · the operator's files are checked:
        <UBadge
          :color="status?.mediaFiles ? 'success' : 'neutral'"
          variant="subtle"
        >
          {{ status?.mediaFiles ? "on" : "off" }}
        </UBadge>
      </p>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="font-semibold">Read a page, then fetch its media</h2>
      </template>
      <form class="flex gap-2" @submit.prevent="readPage">
        <UInput v-model="link" class="flex-1" aria-label="Link" />
        <UButton type="submit" :loading="reading">Read</UButton>
      </form>
      <UAlert
        v-if="failure"
        class="mt-4"
        color="error"
        variant="subtle"
        :title="failure"
      />
      <p v-if="answer && answer.status !== 'read'" class="mt-4 text-sm">
        {{ answer.status }}
      </p>
      <template v-if="answer?.status === 'read'">
        <pre
          class="mt-4 max-h-64 overflow-auto rounded bg-elevated p-3 text-xs whitespace-pre-wrap"
          >{{ answer.parts.map((part) => part.text).join("\n\n") }}</pre
        >
        <p v-if="answer.mediaLeftOut" class="mt-2 text-sm text-muted">
          {{ answer.mediaLeftOut }} more media left out.
        </p>
        <ul class="mt-4 flex flex-col gap-3">
          <li
            v-for="medium in media"
            :key="medium.ref"
            class="flex flex-col gap-1 border-b border-default pb-3"
          >
            <div class="flex items-center gap-2">
              <UBadge variant="subtle">{{ medium.ref }}</UBadge>
              <UBadge color="neutral" variant="outline">{{
                medium.kind
              }}</UBadge>
              <span class="truncate text-sm">{{ medium.url }}</span>
              <UButton size="xs" class="ml-auto" @click="fetchOne(medium)">
                Fetch
              </UButton>
            </div>
            <p v-if="medium.alt || medium.caption" class="text-xs text-muted">
              {{ [medium.alt, medium.caption].filter(Boolean).join(" · ") }}
            </p>
            <div v-if="fetched[medium.ref]" class="flex items-center gap-3">
              <img
                v-if="fetched[medium.ref]?.preview"
                :src="fetched[medium.ref]?.preview"
                alt=""
                class="h-12 rounded"
              />
              <UBadge :color="fetched[medium.ref]?.color" variant="subtle">
                {{ fetched[medium.ref]?.text }}
              </UBadge>
            </div>
          </li>
        </ul>
      </template>
    </UCard>

    <UCard>
      <template #header>
        <h2 class="font-semibold">Check the operator's files</h2>
      </template>
      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="name in SAMPLES"
          :key="name"
          size="sm"
          color="neutral"
          variant="outline"
          @click="checkSample(name)"
        >
          {{ name }}
        </UButton>
      </div>
      <input
        type="file"
        class="mt-4 text-sm"
        aria-label="A file of yours"
        @change="checkOwn"
      />
      <ul class="mt-4 flex flex-col gap-2">
        <li
          v-for="(result, name) in checked"
          :key="name"
          class="flex items-center gap-3 text-sm"
        >
          <span class="w-40 truncate">{{ name }}</span>
          <img
            v-if="result.preview"
            :src="result.preview"
            alt=""
            class="h-10 rounded"
          />
          <UBadge :color="result.color" variant="subtle">
            {{ result.text }}
          </UBadge>
        </li>
      </ul>
    </UCard>
  </div>
</template>
