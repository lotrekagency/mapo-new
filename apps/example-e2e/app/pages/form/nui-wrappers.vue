<script setup lang="ts">
// Every built-in field type rendered via MapoForm, one group per family: text
// inputs, choices, date and time, relations, rich content, repeater, media and
// files. "Load sample values" fills the model the way a Django REST Framework
// backend returns it (a TimeField as `HH:MM:SS`, a DateTimeField with its UTC
// offset), so each field is checked reading a value as well as empty.
// The readonly copy shows every type read-only; the last card injects server
// errors. Media fields start empty: pick from the mock media library.
// E2E plan: e2e/form/fields/nui-wrappers.md
import type { FieldDescriptor } from "@mapomodule/form/types";
import type { MediaItem } from "@mapomodule/uikit/types";

definePageMeta({
  layout: "mapo-default",
  label: "Field types",
  icon: "i-lucide-sliders",
  middleware: ["auth"],
});

const { $mapoFormRegistry } = useNuxtApp();

interface Link {
  label: string;
  url: string;
}

interface Model {
  name: string;
  email: string;
  website: string;
  age: number | null;
  bio: string;
  accent: string;
  volume: number;
  agree: boolean;
  role: string;
  enabled: boolean;
  birthday: string | null;
  deadline: string | null;
  start_time: string | null;
  published_at: string | null;
  event_at: string | null;
  check_in: string | null;
  launch_at: string | null;
  category: Record<string, unknown> | null;
  tags: Record<string, unknown>[];
  body: string;
  seo: { title: string; description: string; url?: string } | null;
  location: { lat: number; lng: number } | null;
  links: Link[];
  cover: MediaItem | null;
  gallery: MediaItem[];
  hero: { media: MediaItem | null; alt: string; caption: string } | null;
  attachment: File | string | null;
}

const emptyModel = (): Model => ({
  name: "",
  email: "",
  website: "",
  age: null,
  bio: "",
  // A native color input has no empty state: it shows black and the browser
  // warns when the value is empty, so the empty model starts on black.
  accent: "#000000",
  volume: 50,
  agree: false,
  role: "",
  enabled: false,
  birthday: null,
  deadline: null,
  start_time: null,
  published_at: null,
  event_at: null,
  check_in: null,
  launch_at: null,
  category: null,
  tags: [],
  body: "",
  seo: null,
  location: null,
  links: [],
  cover: null,
  gallery: [],
  hero: null,
  attachment: null,
});

// What a Django REST Framework backend returns: a TimeField as `HH:MM:SS`, a
// DateTimeField with its UTC offset (`+01:00` in Europe/Rome, `Z` in UTC), a
// FileField as a URL. Relations hold the objects of the mock API.
const sampleModel = (): Model => ({
  ...emptyModel(),
  name: "Ada Lovelace",
  email: "ada@example.com",
  website: "https://example.com",
  age: 36,
  bio: "First line.\nSecond line.",
  accent: "#00dc82",
  volume: 75,
  agree: true,
  role: "editor",
  enabled: true,
  birthday: "1990-05-17",
  deadline: "2026-12-15",
  start_time: "14:30:00",
  published_at: "2026-12-04T14:30:00+01:00",
  event_at: "2026-12-04T13:30:00Z",
  check_in: "15:00:00",
  launch_at: "2026-12-04T10:15:30",
  category: { id: 1, name: "Technology", slug: "technology" },
  tags: [
    { id: 1, name: "Vue.js", color: "#42b883" },
    { id: 2, name: "Nuxt", color: "#00dc82" },
  ],
  body: "<h2>Field types</h2><p>Every built-in field, with <strong>sample values</strong>.</p>",
  seo: {
    title: "Field types",
    description: "Every built-in field type of Mapo on one page.",
    url: "https://example.com/field-types",
  },
  location: { lat: 45.4654, lng: 9.1866 },
  links: [
    { label: "Documentation", url: "https://example.com/docs" },
    { label: "Changelog", url: "https://example.com/changelog" },
  ],
  attachment: "/media/files/brochure.pdf",
});

const model = ref<Model>(emptyModel());

const errors = ref<Record<string, string[]>>({});

const fields: FieldDescriptor<Model>[] = [
  // ── Text inputs ──
  {
    key: "name",
    type: "text",
    label: "Name (text)",
    group: "Text inputs",
    cols: 6,
    attrs: { placeholder: "Type something…" },
  },
  {
    key: "email",
    type: "email",
    label: "Email (email validation)",
    group: "Text inputs",
    cols: 6,
    attrs: { placeholder: "user@example.com" },
  },
  {
    key: "website",
    type: "url",
    label: "Website (url validation)",
    group: "Text inputs",
    cols: 6,
    attrs: { placeholder: "https://…" },
  },
  {
    key: "age",
    type: "number",
    label: "Age (number — coerced to numeric)",
    group: "Text inputs",
    cols: 6,
    attrs: { min: 0, max: 150 },
  },
  {
    key: "bio",
    type: "textarea",
    label: "Bio (textarea)",
    group: "Text inputs",
    attrs: { rows: 4, placeholder: "Multi-line text…" },
  },
  {
    key: "accent",
    type: "color",
    label: "Accent (color)",
    group: "Text inputs",
    cols: 6,
  },

  // ── Choices ──
  {
    key: "volume",
    type: "slider",
    label: "Volume (slider 0–100 step 5)",
    group: "Choices",
    attrs: { min: 0, max: 100, step: 5 },
  },
  {
    key: "agree",
    type: "boolean",
    label: "I agree to the terms (checkbox)",
    group: "Choices",
    cols: 4,
  },
  {
    key: "role",
    type: "select",
    label: "Role (select menu)",
    group: "Choices",
    cols: 4,
    attrs: {
      items: [
        { label: "Admin", value: "admin" },
        { label: "Editor", value: "editor" },
        { label: "Viewer", value: "viewer" },
      ],
      placeholder: "Pick a role…",
    },
  },
  {
    key: "enabled",
    type: "switch",
    label: "Enabled (switch)",
    group: "Choices",
    cols: 4,
  },

  // ── Date and time ──
  {
    key: "birthday",
    type: "date",
    label: "Birthday (date)",
    group: "Date and time",
    cols: 6,
  },
  {
    key: "deadline",
    type: "date",
    label: "Deadline (date, December 2026 only)",
    group: "Date and time",
    cols: 6,
    attrs: { min: "2026-12-01", max: "2026-12-31" },
  },
  {
    key: "start_time",
    type: "time",
    label: "Start time (time)",
    group: "Date and time",
    cols: 6,
  },
  {
    key: "published_at",
    type: "datetime",
    label: "Published at (datetime, naive)",
    group: "Date and time",
    cols: 6,
  },
  {
    key: "event_at",
    type: "datetime",
    label: "Event at (datetime, tz: utc)",
    group: "Date and time",
    cols: 6,
    attrs: { tz: "utc" },
  },
  {
    key: "check_in",
    type: "time",
    label: "Check-in (time, 14:00–20:00, by the hour)",
    group: "Date and time",
    cols: 6,
    attrs: { min: "14:00", max: "20:00", granularity: "hour" },
  },
  {
    key: "launch_at",
    type: "datetime",
    label: "Launch at (datetime, Dec 1 09:00 to Dec 31, by the second)",
    group: "Date and time",
    cols: 6,
    attrs: {
      min: "2026-12-01T09:00",
      max: "2026-12-31",
      granularity: "second",
    },
  },

  // ── Relations ──
  {
    key: "category",
    type: "fks",
    label: "Category (fks)",
    group: "Relations",
    cols: 6,
    attrs: { endpoint: "/api/categories", itemText: "name" },
  },
  {
    key: "tags",
    type: "m2m",
    label: "Tags (m2m)",
    group: "Relations",
    cols: 6,
    attrs: { endpoint: "/api/tags", itemText: "name", multiple: true },
  },

  // ── Rich content ──
  {
    key: "body",
    type: "editor",
    label: "Body (editor)",
    group: "Rich content",
  },
  {
    key: "seo",
    type: "seo",
    label: "Search engine preview (seo)",
    group: "Rich content",
  },
  {
    key: "location",
    type: "map",
    label: "Location (map)",
    group: "Rich content",
    attrs: { defaultLat: 45.4654, defaultLng: 9.1866, zoom: 10 },
  },

  // ── Repeater ──
  {
    key: "links",
    type: "repeater",
    label: "Links (repeater)",
    group: "Repeater",
    fields: [
      { key: "label", type: "text", label: "Label", cols: 6 },
      { key: "url", type: "url", label: "URL", cols: 6 },
    ],
  },

  // ── Media and files ──
  {
    key: "cover",
    type: "media",
    label: "Cover (media)",
    group: "Media and files",
    cols: 6,
    attrs: { mime: "image/*" },
  },
  {
    key: "attachment",
    type: "file",
    label: "Attachment (file)",
    group: "Media and files",
    cols: 6,
    attrs: { accept: ".pdf,image/*" },
  },
  {
    key: "gallery",
    type: "media-m2m",
    label: "Gallery (media-m2m)",
    group: "Media and files",
    attrs: { mime: "image/*" },
  },
  {
    key: "hero",
    type: "enhanced-media",
    label: "Hero (enhanced-media)",
    group: "Media and files",
    attrs: { mime: "image/*" },
  },
];

// Tests 7.3: payload types after submit
function handleSubmit() {
  console.log("Submitted payload:", JSON.parse(JSON.stringify(model.value)));
}
</script>

<template>
  <div class="p-6 max-w-3xl mx-auto space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-highlighted">Field types</h1>
      <p class="text-muted text-sm mt-1">
        Every built-in field type. E2E plan:
        <code>e2e/form/fields/nui-wrappers.md</code>
      </p>
    </div>

    <!-- Empty fields, or the values a Django REST Framework backend returns -->
    <div class="flex gap-2">
      <UButton
        size="sm"
        variant="outline"
        icon="i-lucide-download"
        @click="model = sampleModel()"
      >
        Load sample values
      </UButton>
      <UButton
        size="sm"
        variant="outline"
        color="neutral"
        icon="i-lucide-eraser"
        @click="model = emptyModel()"
      >
        Empty values
      </UButton>
    </div>

    <MapoForm
      v-model="model"
      :fields="fields"
      :errors="errors"
      :registry="$mapoFormRegistry"
      @submit="handleSubmit"
    />

    <!-- Tests 7.3: live model inspection -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >Live model (check types)</span
        >
      </template>
      <pre class="text-xs overflow-auto max-h-96">{{
        JSON.stringify(model, null, 2)
      }}</pre>
    </UCard>

    <!-- Tests 1.6–1.7: readonly and disabled -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >Readonly form (test 1.6, 3.4, 4.3, 5.5, 6.4)</span
        >
      </template>
      <MapoForm
        v-model="model"
        :fields="fields"
        :errors="{}"
        :registry="$mapoFormRegistry"
        :readonly="true"
      />
    </UCard>

    <!-- Tests 1.8: server errors injected -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >Server errors (test 1.8)</span
        >
      </template>
      <div class="flex gap-2 mb-4">
        <UButton
          size="sm"
          variant="outline"
          @click="
            errors = {
              name: ['This field is required.'],
              email: ['Enter a valid email address.'],
            }
          "
        >
          Inject errors
        </UButton>
        <UButton
          size="sm"
          variant="outline"
          color="neutral"
          @click="errors = {}"
        >
          Clear errors
        </UButton>
      </div>
      <MapoForm
        v-model="model"
        :fields="fields.slice(0, 2)"
        :errors="errors"
        :registry="$mapoFormRegistry"
      />
    </UCard>
  </div>
</template>
