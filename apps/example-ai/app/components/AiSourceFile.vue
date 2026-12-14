<script setup lang="ts">
// A file as the AI's source, for the app's own AI pages: useMapoAiRead() of
// @mapomodule/ai sends it to POST /_mapo/ai/read, which reads it with the
// reader of its format and answers its text, without calling any AI. Mapo
// reads text, Markdown, JSON, HTML, CSV, Excel and PDF; this app adds
// calendar events, and takes the lines "Internal: …" out of every file
// (server/plugins/mapo-ai-readers.ts). The text goes into the page's box,
// where the operator reads it, and edits it, before sending it. A PDF that
// gives no text, or only part of it, says why: a scan, a password, too many
// pages or too slow. The sample files are in public/ai-files/. Magic Fill's
// panel reads files the same way, by itself.
import type {
  MapoAiReaderStatus,
  MapoAiReadResponse,
  MapoAiSourcePart,
} from "mapomodule/types";

defineProps<{
  /** The formats the gateway reads, from `status`. */
  readers?: MapoAiReaderStatus[];
  /** Files of public/ai-files/ to read in one click. */
  samples?: { file: string; label: string }[];
}>();

const emit = defineEmits<{
  /** A file was read: its text for the box, and its parts as `run` takes them. */
  read: [source: { text: string; parts: MapoAiSourcePart[] }];
}>();

const { read } = useMapoAiRead();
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
      // A PDF read in part: its pages without text, such as scanned ones.
      const unread = answer.pagesUnread
        ? ` Pages without text, not read: ${answer.pagesUnread}.`
        : "";
      outcome.value = {
        color: unread ? "warning" : "success",
        text: `${file.name}: read by the reader "${answer.reader}", ${text.length} characters in the box.${unread}`,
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
      text: `${file.name}: the gateway refused it (HTTP ${String(status ?? "?")}).`,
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
      <template v-if="samples?.length">
        <span class="text-xs text-muted">or a sample:</span>
        <UButton
          v-for="sample in samples"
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
      </template>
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
