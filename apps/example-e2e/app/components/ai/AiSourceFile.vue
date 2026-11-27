<script setup lang="ts">
// A file as the AI's source: useMapoAiRead() of @mapomodule/ai sends it to
// POST /_mapo/ai/read, which reads it with the reader of its format and
// answers its text, without calling any AI. Mapo reads text, Markdown, JSON,
// HTML, CSV, XLSX and PDF; this app adds calendar events, and takes the
// lines "Internal: …" out of every file (server/plugins/mapo-ai-readers.ts).
// The text goes into the panel's box, where the operator reads it, and
// edits it, before sending it. The sample files are in public/ai-files/: a
// PDF's pages are marked `[Page N]`, so the mark of a value the mock fills
// from it says the page its line is on. A PDF that gives no text, or only
// part of it, says why: a scan, a password, too many pages or too slow.
//
// Or the page of a link: readLink() sends it to POST /_mapo/ai/read/link,
// which fetches the page as a stranger would and reads it the same way. The
// gateway refuses the server's own addresses: nuxt.config.ts opens
// localhost:3000 in development, so this app's own web page can be read
// from http://localhost:3000, never from another host or port.
import type {
  MapoAiReaderStatus,
  MapoAiReadLinkResponse,
  MapoAiReadResponse,
  MapoAiSourcePart,
} from "mapomodule/types";

defineProps<{
  /** The formats the gateway reads, from `status`. */
  readers?: MapoAiReaderStatus[];
}>();

const emit = defineEmits<{
  /** A file was read: its text for the box, and its parts as `run` takes them. */
  read: [source: { text: string; parts: MapoAiSourcePart[] }];
}>();

/** The files of public/ai-files/, one for each format. */
const SAMPLES = [
  { file: "open-data.md", label: "Markdown" },
  { file: "open-data.html", label: "Web page" },
  { file: "articles.csv", label: "CSV" },
  { file: "articles.xlsx", label: "Excel" },
  { file: "launch.ics", label: "Calendar (the app's reader)" },
  { file: "open-data.pdf", label: "PDF" },
  { file: "open-data-part-scanned.pdf", label: "PDF with scanned pages" },
  { file: "open-data-scanned.pdf", label: "Scanned PDF" },
  { file: "open-data-password.pdf", label: "PDF with a password" },
];

/** Two links: this app's web page, opened in development, and the cloud's metadata, always refused. */
const origin = useRequestURL().origin;
const LINKS = [
  { url: `${origin}/ai-files/open-data.html`, label: "This app's web page" },
  { url: `${origin}/ai-files/open-data.pdf`, label: "This app's PDF" },
  {
    url: "http://169.254.169.254/latest/meta-data/",
    label: "The cloud's metadata (refused)",
  },
];

const { read, readLink } = useMapoAiRead();
const link = ref("");
const input = ref<HTMLInputElement>();
const pending = ref(false);
const outcome = ref<{
  color: "success" | "warning" | "error";
  text: string;
}>();

async function readFile(file: File) {
  pending.value = true;
  outcome.value = undefined;
  try {
    const answer = await read(file);
    if (answer.status === "read") {
      const text = answer.parts.map((part) => part.text).join("\n\n");
      emit("read", { text, parts: answer.parts });
      outcome.value = {
        color: answer.pagesUnread ? "warning" : "success",
        text: `${file.name}: read by the reader "${answer.reader}", ${text.length} characters in the box.${unreadText(answer.pagesUnread)}`,
      };
      return;
    }
    outcome.value = {
      color: answer.status === "failed" ? "error" : "warning",
      text: `${file.name}: ${readWhy(answer)}`,
    };
  } catch (error) {
    const status = isRecord(error) ? error.statusCode : undefined;
    outcome.value = {
      color: "error",
      text: `${file.name}: the gateway refused it (HTTP ${status ?? "?"}).`,
    };
  } finally {
    pending.value = false;
    if (input.value) input.value.value = "";
  }
}

async function readSample(name: string) {
  const blob = await $fetch<Blob>(`/ai-files/${name}`, {
    responseType: "blob",
  });
  await readFile(new File([blob], name, { type: blob.type }));
}

async function readPage(url: string) {
  pending.value = true;
  outcome.value = undefined;
  try {
    const answer = await readLink(url);
    if (answer.status === "read") {
      const text = answer.parts.map((part) => part.text).join("\n\n");
      emit("read", { text, parts: answer.parts });
      outcome.value = {
        color: answer.pagesUnread ? "warning" : "success",
        text: `${answer.url}: read by the reader "${answer.reader}", ${text.length} characters in the box.${unreadText(answer.pagesUnread)}`,
      };
      return;
    }
    outcome.value = {
      color: answer.status === "blocked" ? "error" : "warning",
      text: `${url}: ${linkWhy(answer)}`,
    };
  } catch (error) {
    const status = isRecord(error) ? error.statusCode : undefined;
    outcome.value = {
      color: "error",
      text: `${url}: the gateway refused it (HTTP ${status ?? "?"}).`,
    };
  } finally {
    pending.value = false;
  }
}

/** The pages of a PDF without text, which the reader left out. */
function unreadText(pages: number | undefined): string {
  return pages ? ` Pages without text, not read: ${pages}.` : "";
}

/** Why a file gave no text, as read answers it, with a PDF's reason. */
function readWhy(
  answer: Exclude<MapoAiReadResponse, { status: "read" }>,
): string {
  switch (answer.status) {
    case "unsupported":
      return "no reader takes this format.";
    case "empty":
      return answer.reason === "scanned"
        ? "a scan: its pages hold no text, and Mapo transcribes none."
        : "the file holds no text.";
    case "too-long":
      if (answer.reason === "pages")
        return "more pages than run takes (mapo.ai.limits.maxPdfPages).";
      if (answer.reason === "time")
        return "its reading took longer than mapo.ai.limits.pdfSeconds.";
      return "its text is longer than run takes (mapo.ai.limits.maxSourceChars).";
    case "failed":
      return answer.reason === "protected"
        ? "it is protected by a password: Mapo does not open it."
        : "its reader could not read it: the server's log says why.";
  }
}

/** Why a link gave no text, as read/link answers it. */
function linkWhy(
  answer: Exclude<MapoAiReadLinkResponse, { status: "read" }>,
): string {
  switch (answer.status) {
    case "off":
      return "the app reads no link (mapo.ai.readers.link).";
    case "blocked":
      return `refused before any request (${answer.reason}).`;
    case "unreachable":
      return `not reached (${answer.reason}).`;
    case "http-error":
      return `the site answered ${answer.httpStatus}.`;
    case "too-large":
      return `larger than ${answer.maxBytes} bytes.`;
    case "empty":
      return answer.reason === "scanned"
        ? readWhy(answer)
        : "the page holds no text: a script may write it.";
    case "unsupported":
    case "too-long":
    case "failed":
      return readWhy(answer);
  }
}

function onLink() {
  const url = link.value.trim();
  if (url) void readPage(url);
}

function onPick(event: Event) {
  const target = event.target;
  const file =
    target instanceof HTMLInputElement ? target.files?.[0] : undefined;
  if (file) void readFile(file);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
</script>

<template>
  <div class="space-y-2">
    <div class="flex flex-wrap items-center gap-1">
      <UButton
        size="xs"
        icon="i-lucide-file-up"
        :loading="pending"
        @click="input?.click()"
      >
        Read a file
      </UButton>
      <input
        ref="input"
        type="file"
        class="hidden"
        :accept="
          (readers ?? [])
            .flatMap((reader) => reader.extensions.map((ext) => `.${ext}`))
            .join(',')
        "
        aria-label="A file for the AI"
        @change="onPick"
      />
      <span class="text-xs text-muted">or a sample:</span>
      <UButton
        v-for="sample in SAMPLES"
        :key="sample.file"
        size="xs"
        color="neutral"
        variant="outline"
        :disabled="pending"
        :title="sample.file"
        @click="readSample(sample.file)"
      >
        {{ sample.label }}
      </UButton>
    </div>
    <div class="flex flex-wrap items-center gap-1">
      <UInput
        v-model="link"
        size="xs"
        type="url"
        placeholder="https://…"
        aria-label="A link for the AI"
        class="w-64"
        @keydown.enter.prevent="onLink"
      />
      <UButton
        size="xs"
        icon="i-lucide-link"
        :loading="pending"
        :disabled="!link.trim()"
        @click="onLink"
      >
        Read a link
      </UButton>
      <span class="text-xs text-muted">or:</span>
      <UButton
        v-for="sample in LINKS"
        :key="sample.url"
        size="xs"
        color="neutral"
        variant="outline"
        :disabled="pending"
        :title="sample.url"
        @click="readPage(sample.url)"
      >
        {{ sample.label }}
      </UButton>
    </div>
    <p v-if="readers?.length" class="text-xs text-muted">
      The gateway reads:
      {{ readers.map((reader) => reader.label ?? reader.id).join(", ") }}.
    </p>
    <UAlert
      v-if="outcome"
      :color="outcome.color"
      variant="subtle"
      :description="outcome.text"
    />
  </div>
</template>
