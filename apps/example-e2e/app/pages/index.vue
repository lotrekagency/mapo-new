<script setup lang="ts">
// Landing page — lists all E2E test pages so a tester can navigate quickly.
definePageMeta({
  layout: "mapo-default",
  icon: "i-lucide-home",
  label: "Home",
});

const sections = [
  {
    title: "Form Engine",
    icon: "i-lucide-layout-list",
    items: [
      {
        label: "NUI Wrappers",
        to: "/form/nui-wrappers",
        desc: "text/email/url/number/textarea/slider/checkbox/select/switch",
      },
      {
        label: "Form Engine",
        to: "/form/form-engine",
        desc: "v-model, dirty tracking, getPatch, resetDirty, submit flow",
      },
      {
        label: "Validation",
        to: "/form/validation",
        desc: "required, type-based, sync/async validators, cross-field",
      },
      {
        label: "Progressive Disclosure",
        to: "/form/progressive-disclosure",
        desc: "when/whenAny/whenNot/matchesField/isOneOf/greaterThan",
      },
      {
        label: "Form Tabs",
        to: "/form/tabs",
        desc: "General tab for fields without tab, tabs hidden while empty",
      },
      {
        label: "Repeater",
        to: "/form/repeater",
        desc: "add/remove/reorder/duplicate/miniCard/bulk/undo/readonly",
      },
      {
        label: "Draft Autosave",
        to: "/form/draft",
        desc: "localStorage debounce, TTL, restore banner, clearDraft",
      },
      {
        label: "Form Slots",
        to: "/form/slots",
        desc: "#field.key full override + granular sub-slots",
      },
      {
        label: "Schema → Form",
        to: "/form/schema-to-form",
        desc: "useFormFromSchema and fieldsToJsonSchema — JSON Schema ↔ FieldDescriptor[]",
      },
      {
        label: "DRF metadata → form",
        to: "/form/drf-metadata/1",
        desc: "MapoDetail experimentalFieldsFromSchema on DRF OPTIONS metadata, schemaFromMetadata",
      },
      {
        label: "Detail context",
        to: "/form/detail-context/1",
        desc: "useMapoDetail, defineDetailExtension, the extensions prop, fields in the slots",
      },
      {
        label: "Custom Fields",
        to: "/form/custom-fields",
        desc: "defineFormField, registry, accessor, unknown type fallback",
      },
      {
        label: "Focus Mode",
        to: "/form/focus-mode",
        desc: "MapoFocusPortal + useFocusMode — full-screen item overlay",
      },
      {
        label: "Field Expand",
        to: "/form/field-expand",
        desc: "expandable: true — compact + expanded views",
      },
      {
        label: "Field Annotations",
        to: "/form/annotations",
        desc: "Marks with popovers next to labels, badges on tabs and repeater items",
      },
    ],
  },
  {
    title: "AI (experimental)",
    icon: "i-lucide-sparkles",
    items: [
      {
        label: "AI gateway",
        to: "/ai/status",
        desc: "GET /_mapo/ai/status as admin, editor or viewer: allowed, admin, providers, limits, storage",
      },
      {
        label: "AI keys",
        to: "/ai/keys",
        desc: "Which key a call uses: the admins' assignments, the order of the groups, the users' own tokens",
      },
      {
        label: "Magic Fill",
        to: "/ai/magic-fill/new",
        desc: "The panel on every detail page: a text or files, What I send, the model, the summary, Cancel and Undo all; a category picked from a list, an author searched by name",
      },
      {
        label: "Magic Fill, the items of a list",
        to: "/ai/magic-fill-blocks/1",
        desc: "A page of blocks and reviews: each list's items chosen one by one, added after the page's own; an author to pick inside a block",
      },
      {
        label: "Magic Fill off",
        to: "/ai/magic-fill-off/new",
        desc: "The same article on a page with definePageMeta({ magicFill: false }): no button, no banner",
      },
      {
        label: "Magic Fill, a field revealed",
        to: "/ai/magic-fill-reveal/new",
        desc: "The excerpt shows once the article has a status: its verified value goes in after the status",
      },
      {
        label: "Magic Fill, no quotes",
        to: "/ai/magic-fill-no-quotes/new",
        desc: "The same article on a page with definePageMeta({ magicFill: { evidence: false } }): every value waits",
      },
      {
        label: "Magic Fill, Find on the web",
        to: "/ai/magic-fill-search/new",
        desc: "A page with definePageMeta({ magicFill: { search: true } }): the words in Find's search field, the mock's pages with a preview, the right one ticked and read as a link",
      },
      {
        label: "Magic Fill, Write",
        to: "/ai/magic-fill-write/new",
        desc: "The Write tab: the operator's request, the fields to write, every text waiting with its facts and their sources, the checks; the slug kept out with ai: { write: false }",
      },
      {
        label: "Fill a new article",
        to: "/ai/fill/new",
        desc: "useMapoAiFill through run with the mock: verified values, marks, Apply, Undo, failures",
      },
      {
        label: "Fill an existing article",
        to: "/ai/fill/1",
        desc: "A value that would replace one waits for Apply; Restore puts the old one back",
      },
      {
        label: "AI lab: a local model",
        to: "/ai/ollama/new",
        desc: "A real model through the gateway (Ollama), with a live log: start the dev server with EXAMPLE_OLLAMA_MODELS",
      },
      {
        label: "AI lab: a page of blocks",
        to: "/ai/ollama/blocks/new",
        desc: "The lab on a complex form: every field type, two custom ones, blocks and nested repeaters",
      },
      {
        label: "AI lab: a cloud model",
        to: "/ai/cloud/new",
        desc: "OpenAI or Anthropic through the gateway, with tokens, cache and an estimate of the cost: give the dev server a key",
      },
      {
        label: "AI lab: a page of blocks in the cloud",
        to: "/ai/cloud/blocks/new",
        desc: "The cloud lab on the complex form: how a large schema fares, and what it costs",
      },
    ],
  },
  {
    title: "UIKit",
    icon: "i-lucide-layout-dashboard",
    items: [
      {
        label: "Sidebar",
        to: "/sidebar-parent",
        desc: "Nested menus, mini mode, permission filtering",
      },
      {
        label: "Feedback",
        to: "/feedback",
        desc: "SnackBar types and ConfirmDialog flows",
      },
      {
        label: "Layout slots",
        to: "/layout-slots",
        desc: "sidebar:logo, topbar:right and other layout slots",
      },
    ],
  },
  {
    title: "i18n",
    icon: "i-lucide-languages",
    items: [
      {
        label: "UI translations",
        to: "/i18n",
        desc: "LangSwitcher, setLocale, app overrides, plurals, useMapoT",
      },
    ],
  },
  {
    title: "Auth & Middleware",
    icon: "i-lucide-shield",
    items: [
      {
        label: "Auth store",
        to: "/auth",
        desc: "User info, permissions, hasPermission, pagePermissions",
      },
      {
        label: "Permissions (model)",
        to: "/permissions-model",
        desc: "meta.permissions = { model: 'article' }",
      },
      {
        label: "Permissions (raw)",
        to: "/permissions-raw",
        desc: "meta.permissions = ['view_article']",
      },
      {
        label: "Roles (admin group)",
        to: "/roles-admin",
        desc: "meta.roles = ['admin'] — only admin group can enter",
      },
    ],
  },
  {
    title: "Store",
    icon: "i-lucide-database",
    items: [
      {
        label: "Store inspector",
        to: "/store",
        desc: "Sidebar toggle, sidebar mini, snack queue, confirm queue",
      },
    ],
  },
  {
    title: "Settings (footer)",
    icon: "i-lucide-settings",
    items: [
      {
        label: "Settings",
        to: "/settings",
        desc: "sidebarFooter: true — appears at the bottom of the sidebar",
      },
    ],
  },
] as const;
</script>

<template>
  <!-- Tests: sidebar renders meta.label, active route is highlighted, icon shown -->
  <UContainer class="py-8 max-w-3xl">
    <h1 class="text-2xl font-bold mb-2 text-highlighted">
      Mapo v2 — E2E Test App
    </h1>
    <p class="text-muted text-sm mb-8">
      Navigate to a test page from the sidebar or the cards below. Login
      credentials: <code class="bg-elevated px-1 rounded">admin/admin</code>,
      <code class="bg-elevated px-1 rounded">editor/editor</code>,
      <code class="bg-elevated px-1 rounded">writer/writer</code>,
      <code class="bg-elevated px-1 rounded">viewer/viewer</code>.
    </p>

    <div class="space-y-6">
      <div v-for="section in sections" :key="section.title">
        <div class="flex items-center gap-2 mb-3">
          <UIcon :name="section.icon" class="size-4 text-primary" />
          <h2
            class="font-semibold text-sm text-highlighted uppercase tracking-wide"
          >
            {{ section.title }}
          </h2>
        </div>
        <div class="grid gap-2 sm:grid-cols-2">
          <NuxtLink
            v-for="item in section.items"
            :key="item.to"
            :to="item.to"
            class="block rounded-xl border border-default p-4 hover:border-primary/40 hover:bg-elevated transition-all"
          >
            <div class="font-medium text-sm text-highlighted">
              {{ item.label }}
            </div>
            <div class="text-xs text-muted mt-0.5">
              {{ item.desc }}
            </div>
          </NuxtLink>
        </div>
      </div>
    </div>
  </UContainer>
</template>
