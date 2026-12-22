<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRuntimeConfig } from "#app";
import { mediaFileUrl, mediaPreviewUrl } from "../utils/mediaUrl.js";
import type { MediaItem } from "../types/media.js";

const props = withDefaults(
  defineProps<{
    /**
     * The media to show. An image loads its `thumbnail`, and its `file` when
     * it has no thumbnail or the thumbnail does not load; a video or a sound
     * loads its `file`.
     */
    media: MediaItem;
    /** Side of the square box: `xs` 40 px, `sm` 64 px, `md` 96 px, `lg` 160 px. */
    size?: "xs" | "sm" | "md" | "lg";
    /** Fit the whole image in the box instead of filling it. */
    contain?: boolean;
    /** Show the title (else the name, else the file name) under the box. */
    showFilename?: boolean;
    /** Show the player controls of a video or a sound. */
    videoControls?: boolean;
    /** Play a video, muted, as soon as it loads. */
    videoAutoplay?: boolean;
    /**
     * Load an image from its `thumbnail` (`true`) or always from its whole
     * `file` (`false`). Default: the app's `mapo.uikit.media.thumbnails`,
     * `true` unless the app turns it off.
     */
    thumbnails?: boolean;
  }>(),
  {
    size: "md",
    contain: false,
    showFilename: false,
    videoControls: false,
    videoAutoplay: false,
    thumbnails: undefined,
  },
);

// Versioned by the media's date, so a file replaced at the same URL is loaded
// again rather than taken from the browser cache.
const fileUrl = computed(() => mediaFileUrl(props.media));

// An image shows its thumbnail, the small copy the backend made, instead of
// the whole file, unless the prop or the app turn thumbnails off. A thumbnail
// that does not load (removed, or on a host the browser cannot reach) gives
// way to the file.
const appMedia = (useRuntimeConfig().public.mapoMedia ?? {}) as {
  thumbnails?: boolean;
};
const usesThumbnails = computed(
  () => props.thumbnails ?? appMedia.thumbnails ?? true,
);
const previewUrl = computed(() =>
  usesThumbnails.value ? mediaPreviewUrl(props.media) : fileUrl.value,
);
const failedPreviewUrl = ref<string | null>(null);
const imageUrl = computed(() =>
  previewUrl.value === failedPreviewUrl.value
    ? fileUrl.value
    : previewUrl.value,
);

function onImageError() {
  const isShowingFile = imageUrl.value === fileUrl.value;
  if (isShowingFile) return;
  failedPreviewUrl.value = previewUrl.value;
}

// An image rendered on the server can fail before the error listener is
// attached: a finished image without pixels has failed.
const imageEl = ref<HTMLImageElement | null>(null);
onMounted(() => {
  const hasFinished = imageEl.value?.complete === true;
  const hasNoPixels = imageEl.value?.naturalWidth === 0;
  if (hasFinished && hasNoPixels) onImageError();
});

const isImage = computed(() => props.media.mime_type?.startsWith("image/"));
const isVideo = computed(() => props.media.mime_type?.startsWith("video/"));
const isAudio = computed(() => props.media.mime_type?.startsWith("audio/"));
const isPdf = computed(() => props.media.mime_type === "application/pdf");

const sizeClass = computed(() => {
  const map: Record<string, string> = {
    xs: "size-10",
    sm: "size-16",
    md: "size-24",
    lg: "size-40",
  };
  return map[props.size];
});

const iconName = computed(() => {
  if (isVideo.value) return "i-lucide-film";
  if (isAudio.value) return "i-lucide-music";
  if (isPdf.value) return "i-lucide-file-text";
  return "i-lucide-file";
});

const displayName = computed(
  () =>
    props.media.title ||
    props.media.name ||
    props.media.file?.split("/").pop() ||
    "",
);
</script>

<template>
  <div class="mapo-media-preview flex flex-col items-center gap-1">
    <div
      class="overflow-hidden rounded bg-elevated flex items-center justify-center"
      :class="sizeClass"
    >
      <!-- Image -->
      <img
        v-if="isImage"
        ref="imageEl"
        :src="imageUrl"
        :alt="media.alt_text || displayName"
        class="size-full"
        :class="contain ? 'object-contain' : 'object-cover'"
        loading="lazy"
        decoding="async"
        @error="onImageError"
      />

      <!-- Video -->
      <video
        v-else-if="isVideo"
        :src="fileUrl"
        class="size-full object-cover"
        :controls="videoControls"
        :autoplay="videoAutoplay"
        muted
        playsinline
      />

      <!-- Audio -->
      <div
        v-else-if="isAudio"
        class="flex flex-col items-center gap-1 p-2 text-center"
      >
        <UIcon :name="iconName" class="size-8 text-dimmed" />
        <audio v-if="videoControls" :src="fileUrl" controls class="w-full" />
      </div>

      <!-- Generic file icon -->
      <div v-else class="flex flex-col items-center gap-1 p-2 text-center">
        <UIcon :name="iconName" class="size-8 text-dimmed" />
        <span
          v-if="size !== 'xs'"
          class="line-clamp-2 break-all text-[10px] text-muted"
        >
          {{ media.mime_type }}
        </span>
      </div>
    </div>

    <span
      v-if="showFilename"
      class="max-w-full truncate text-center text-xs text-muted"
      :title="displayName"
    >
      {{ displayName }}
    </span>
  </div>
</template>
