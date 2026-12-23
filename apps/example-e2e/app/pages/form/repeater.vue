<script setup lang="ts">
// Tests: MapoRepeater — add/remove/reorder/duplicate items, single template, multi-template,
// miniCard contextual scaling, bulk selection (select all, shift-click, delete/duplicate bulk),
// expand/collapse all, undo stack, minItems/maxItems guards, confirmDelete dialog,
// readonly mode, integration with form isDirty/getPatch, item fields with
// `visible`/`show` that read the item (fixture F), long titles and template
// names cut to one line with a tooltip (fixture G), mini-cards that show a
// media from its thumbnail (fixture H).
// E2E plan: e2e/form/fields/repeater.md (sections 1–19)
import type {
  FieldDescriptor,
  MediaItem,
  RepeaterDescriptor,
} from "@mapomodule/form/types";

definePageMeta({
  layout: "mapo-default",
  label: "Repeater",
  icon: "i-lucide-list",
  middleware: ["auth"],
});

const { $mapoFormRegistry } = useNuxtApp();

// ── Fixture A: single template, basic add/remove/reorder ──────────────────────
interface TagModel {
  tags: Array<{ name: string; value: string }>;
}
const modelA = ref<TagModel>({ tags: [] });
const repeaterA: RepeaterDescriptor<TagModel> = {
  key: "tags",
  type: "repeater",
  label: "Tags (basic — single template)",
  fields: [
    { key: "name", type: "text", label: "Name", cols: 6 },
    { key: "value", type: "text", label: "Value", cols: 6 },
  ],
  // Tests 4.1–4.3: confirmDelete true — delete shows useConfirmStore dialog
  attrs: { confirmDelete: true },
};

// ── Fixture B: multi-template, maxItems, previewLabel, allowDuplicate ─────────
interface BlockModel {
  blocks: Array<{
    _template: string;
    text?: string;
    level?: number;
    body?: string;
    src?: string;
    alt?: string;
  }>;
}
const modelB = ref<BlockModel>({ blocks: [] });
const repeaterB: RepeaterDescriptor<BlockModel> = {
  key: "blocks",
  type: "repeater",
  label: "Content Blocks (multi-template, maxItems: 8)",
  attrs: {
    templates: {
      Heading: [
        { key: "text", type: "text", label: "Text" },
        {
          key: "level",
          type: "number",
          label: "Level (1–6)",
          attrs: { min: 1, max: 6 },
        },
      ],
      Paragraph: [{ key: "body", type: "textarea", label: "Body" }],
      Image: [
        { key: "src", type: "url", label: "Image URL" },
        { key: "alt", type: "text", label: "Alt text" },
      ],
    },
    previewLabel: (item: unknown) => {
      const i = item as Record<string, string | undefined>;
      return i.text || i.body || i.alt || "Untitled";
    },
    allowDuplicate: true,
    maxItems: 8,
    // Tests 4.5 would need minItems: 2 — covered separately below
    confirmDelete: true,
  },
};

// ── Fixture C: miniCard, compressThreshold ────────────────────────────────────
interface GalleryModel {
  gallery: Array<{ src: string; caption: string }>;
}
const modelC = ref<GalleryModel>({
  gallery: [
    { src: "https://picsum.photos/id/1/200", caption: "First image" },
    { src: "https://picsum.photos/id/2/200", caption: "Second image" },
    { src: "https://picsum.photos/id/3/200", caption: "Third image" },
    // Too long for its mini-card: cut, with an icon that shows it whole.
    {
      src: "https://picsum.photos/id/4/200",
      caption:
        "Fourth image, with a caption far too long for the single line of its mini-card",
    },
  ],
});
const repeaterC: RepeaterDescriptor<GalleryModel> = {
  key: "gallery",
  type: "repeater",
  label: "Gallery (miniCard, compressThreshold: 3)",
  fields: [
    { key: "src", type: "url", label: "Image URL", cols: 8 },
    { key: "caption", type: "text", label: "Caption", cols: 4 },
  ],
  attrs: {
    compressThreshold: 3, // Tests 10.1: >3 items → miniCard mode
    miniCard: (item: unknown, idx: number) => {
      const i = item as { caption?: string; src?: string };
      return {
        title: i.caption || `Image ${idx + 1}`,
        subtitle: i.src,
        thumbnail: i.src,
        statusColor: i.src ? "success" : "warning",
      };
    },
    allowDuplicate: true,
    confirmDelete: false, // Tests 4.4: no dialog
  },
};

// ── Fixture D: minItems guard ────────────────────────────────────────────────
interface MinModel {
  items: Array<{ label: string }>;
}
const modelD = ref<MinModel>({
  items: [{ label: "First" }, { label: "Second" }],
});
const repeaterD: RepeaterDescriptor<MinModel> = {
  key: "items",
  type: "repeater",
  label: "Min 2 items (delete button disabled at minimum)",
  fields: [{ key: "label", type: "text", label: "Label" }],
  attrs: { minItems: 2, confirmDelete: false },
};

// ── Fixture E: block picker (template metadata + modal) ──────────────────────
interface PickerModel {
  blocks: Array<{ _template: string; title?: string; body?: string }>;
}
const modelE = ref<PickerModel>({ blocks: [] });
const repeaterE: RepeaterDescriptor<PickerModel> = {
  key: "blocks",
  type: "repeater",
  label: "Page blocks (modal picker)",
  attrs: {
    picker: "auto",
    templates: {
      hero: {
        label: "Hero",
        description: "Large headline with image and call to action.",
        icon: "i-lucide-panels-top-left",
        category: "Header",
        wireframe: true,
        fields: [
          { key: "title", type: "text", label: "Title" },
          { key: "image", type: "media", label: "Image" },
        ],
      },
      text: {
        label: "Text",
        description: "Rich text paragraph.",
        icon: "i-lucide-text",
        category: "Content",
        wireframe: true,
        fields: [
          { key: "title", type: "text", label: "Title" },
          { key: "body", type: "textarea", label: "Body" },
        ],
      },
      gallery: {
        label: "Gallery",
        description: "Grid of images.",
        icon: "i-lucide-images",
        category: "Media",
        // A square preview: the default `imageFit: "contain"` shows it whole.
        image: "https://picsum.photos/id/1/300/300",
        fields: [{ key: "title", type: "text", label: "Title" }],
      },
      banner: {
        label: "Banner",
        description: "Full-width image.",
        icon: "i-lucide-image",
        category: "Media",
        // The same preview filling the card, cropped at the edges.
        image: "https://picsum.photos/id/1/300/300",
        imageFit: "cover",
        fields: [{ key: "image", type: "media", label: "Image" }],
      },
      // A bare field array still works: label falls back to the key.
      cta: [{ key: "title", type: "text", label: "Title" }],
    },
    previewLabel: (item: unknown) =>
      (item as { title?: string }).title || "Untitled",
  },
};

// ── Fixture F: fields that depend on the item ─────────────────────────────────
// `visible` and `show` read the item: the field of the other kind leaves no
// gap, so "URL" sits next to "Kind" where "Page path" was.
interface LinkModel {
  links: Array<{
    kind: string;
    page?: string;
    url?: string;
    new_tab?: boolean;
  }>;
}
const modelF = ref<LinkModel>({
  links: [
    { kind: "page", page: "/about" },
    { kind: "url", url: "https://example.com", new_tab: true },
  ],
});
const repeaterF: RepeaterDescriptor<LinkModel> = {
  key: "links",
  type: "repeater",
  label: "Links (fields that depend on the item)",
  fields: [
    {
      key: "kind",
      type: "select",
      label: "Kind",
      cols: 4,
      attrs: {
        items: [
          { label: "Page", value: "page" },
          { label: "URL", value: "url" },
        ],
      },
    },
    {
      key: "page",
      type: "text",
      label: "Page path",
      cols: 8,
      visible: ({ model }) => model.kind === "page",
    },
    {
      key: "url",
      type: "url",
      label: "URL",
      cols: 8,
      visible: ({ model }) => model.kind === "url",
    },
    {
      key: "new_tab",
      type: "switch",
      label: "Open in a new tab",
      show: ({ model }) => model.kind === "url",
    },
  ],
  attrs: { defaultExpanded: true, confirmDelete: false },
};

// ── Fixture G: long texts in the item header ─────────────────────────────────
// A title or a template name too long for the header is cut to one line, and
// an icon beside it shows it whole in a tooltip. The focus mode breadcrumb
// does the same.
interface SectionModel {
  sections: Array<{ _template: string; title?: string }>;
}
const modelG = ref<SectionModel>({
  sections: [
    {
      _template: "feature",
      title:
        "Our services for companies, public bodies and associations across the whole region, from the first plan to the delivery",
    },
    { _template: "quote", title: "A short title" },
  ],
});
const repeaterG: RepeaterDescriptor<SectionModel> = {
  key: "sections",
  type: "repeater",
  label: "Sections (long titles and template names)",
  attrs: {
    templates: {
      feature: {
        label: "Feature section with image, text and call to action",
        icon: "i-lucide-panels-top-left",
        fields: [{ key: "title", type: "text", label: "Title" }],
      },
      quote: {
        label: "Quote",
        icon: "i-lucide-quote",
        fields: [{ key: "title", type: "text", label: "Title" }],
      },
    },
    previewLabel: (item: unknown) =>
      (item as { title?: string }).title || "Untitled",
    confirmDelete: false,
  },
};

// ── Fixture H: miniCard with a media ──────────────────────────────────────────
// The mini-card's thumbnail is the item's media: it shows as in the media
// field, from the media's `thumbnail` rather than its whole `file`, and from
// the file when the backend made no thumbnail.
interface SlideModel {
  slides: Array<{ image: MediaItem | null; caption: string }>;
}
const slideImage = (
  id: number,
  title: string,
  options: { thumbnail: boolean },
): MediaItem => ({
  id,
  title,
  file: `https://picsum.photos/seed/slide${id}/1600/900`,
  thumbnail: options.thumbnail
    ? `https://picsum.photos/seed/slide${id}/200/113`
    : null,
  mime_type: "image/jpeg",
  alt_text: "",
  description: "",
  size: 412_000,
  created: "2026-01-12T09:30:00Z",
  modified: "2026-01-12T09:30:00Z",
});
const modelH = ref<SlideModel>({
  slides: [
    {
      image: slideImage(1, "Harbour", { thumbnail: true }),
      caption: "Harbour at dawn",
    },
    {
      image: slideImage(2, "Old town", { thumbnail: false }),
      caption: "Old town (no thumbnail: the file shows)",
    },
    { image: null, caption: "Slide without an image" },
  ],
});
const repeaterH: RepeaterDescriptor<SlideModel> = {
  key: "slides",
  type: "repeater",
  label: "Slides (miniCard with a media, compressThreshold: 2)",
  fields: [
    { key: "image", type: "media", label: "Image", cols: 6 },
    { key: "caption", type: "text", label: "Caption", cols: 6 },
  ],
  attrs: {
    compressThreshold: 2,
    miniCard: (item: unknown, idx: number) => {
      const slide = item as SlideModel["slides"][number];
      return {
        title: slide.caption || `Slide ${idx + 1}`,
        subtitle: slide.image?.title,
        thumbnail: slide.image,
        statusColor: slide.image ? "success" : "warning",
      };
    },
    confirmDelete: false,
  },
};

// ── Dirty tracking integration ────────────────────────────────────────────────
const formA = useMapoForm({
  model: modelA,
  fields: computed(() => [repeaterA as FieldDescriptor<TagModel>]),
  errors: ref({}),
  registry: $mapoFormRegistry,
});
</script>

<template>
  <div class="p-6 max-w-4xl mx-auto space-y-8">
    <div>
      <h1 class="text-2xl font-bold text-highlighted">MapoRepeater</h1>
      <p class="text-muted text-sm mt-1">
        E2E plan: <code>e2e/form/fields/repeater.md</code> — sections 1–19.
      </p>
    </div>

    <!-- Fixture A: basic — tests 1–8, 13 (undo), 17 (dirty tracking) -->
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <span class="font-semibold text-sm text-highlighted"
            >A — Basic repeater (tests 1–8, 13)</span
          >
          <UBadge
            :color="formA.isDirty.value ? 'warning' : 'neutral'"
            variant="subtle"
            size="xs"
          >
            {{ formA.isDirty.value ? "dirty" : "clean" }}
          </UBadge>
        </div>
      </template>
      <p class="text-xs text-muted mb-3">
        Tests: empty state (1.1) · add (2.1–2.2) · edit (3.1–3.2) · delete with
        confirm dialog (4.1–4.3) · reorder buttons (6.1–6.4) · collapse/expand
        (7.1–7.6) · bulk selection (8.1–8.10) · undo (13.1–13.7).
      </p>
      <MapoForm
        v-model="modelA"
        :fields="[repeaterA]"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Fixture B: multi-template — tests 1.3–1.5, 2.3–2.6, 3.3–3.4, 5.1–5.4, 9.1–9.6 -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >B — Multi-template (tests 1.3, 2.3–2.6, 5, 9)</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        Tests: template selector visible (1.3) · select Paragraph/Image then Add
        (2.3–2.4) · maxItems 8 disables Add at limit (2.5) · duplicate (5.1–5.4)
        · bulk delete/move-to-top (9.3–9.4).
      </p>
      <MapoForm
        v-model="modelB"
        :fields="[repeaterB]"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Fixture C: miniCard — tests 10.1–10.9 -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >C — MiniCard (tests 10, compressThreshold: 3)</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        Pre-loaded with 4 items → all show as mini-cards (10.1). Click a card to
        expand (10.2). Delete items until ≤3 remain → remaining switch to full
        view (10.4). confirmDelete: false → no dialog on delete (4.4).
      </p>
      <MapoForm
        v-model="modelC"
        :fields="[repeaterC]"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Fixture D: minItems guard — tests 4.5, 15.1 -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >D — minItems: 2 guard (tests 4.5, 15.1)</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        Two items pre-loaded. Delete buttons should be disabled — cannot go
        below minItems.
      </p>
      <MapoForm
        v-model="modelD"
        :fields="[repeaterD]"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Fixture E: block picker modal -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >E — Block picker (5 templates → modal)</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        More than 3 templates: "Add block" opens a gallery with search and
        category filters. Cards show wireframe, icon or image; an image is shown
        whole by default (Gallery) or cropped with
        <code>imageFit: "cover"</code> (Banner). Hold Shift to add several
        blocks. Each item shows its block type as a badge.
      </p>
      <MapoForm
        v-model="modelE"
        :fields="[repeaterE]"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Fixture F: fields that depend on the item -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >F — Fields that depend on the item</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        <code>visible</code> and <code>show</code> receive the item as
        <code>model</code>. Switch an item's kind: the field of the other kind
        leaves no gap, and "Open in a new tab" shows for URLs only.
      </p>
      <MapoForm
        v-model="modelF"
        :fields="[repeaterF]"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Fixture G: long texts in the item header -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >G — Long titles and template names</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        A title or a template name too long for the item header is cut to one
        line, and the actions stay inside the item. An info icon beside it shows
        the cut text whole in a tooltip. Shorten the title: the icon goes. The
        focus mode breadcrumb and fixture C's fourth mini-card do the same.
      </p>
      <MapoForm
        v-model="modelG"
        :fields="[repeaterG]"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Fixture H: miniCard with a media -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >H — MiniCard with a media</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        The mini-card's thumbnail is the slide's media: it loads the media's
        <code>thumbnail</code>, not its whole <code>file</code>, and the file
        when the backend made no thumbnail (second slide). A slide without an
        image shows none.
      </p>
      <MapoForm
        v-model="modelH"
        :fields="[repeaterH]"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Tests 14: readonly mode -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >Readonly mode (test 14)</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        All controls (Add, Delete, Duplicate, drag) should be disabled.
        Expand/collapse still works.
      </p>
      <MapoForm
        v-model="modelA"
        :fields="[repeaterA]"
        :errors="{}"
        :registry="$mapoFormRegistry"
        :readonly="true"
      />
    </UCard>
  </div>
</template>
