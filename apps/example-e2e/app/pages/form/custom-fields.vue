<script setup lang="ts">
// The field registry as this app sees it: the types it registers, a built-in
// type resolved to its component, and the MapoUnknownField fallback for a type
// the registry does not know. This app registers no type of its own: an app
// adds one with defineFormField() from a plugin (docs/uikit/form/custom-fields.md).
// E2E plan: e2e/form/custom-fields.md; its tests on a registered custom type
// (default attrs, accessor) need the plugin from the plan's setup.
import type { AnyFieldDescriptor } from "@mapomodule/form/types";

definePageMeta({
  layout: "mapo-default",
  label: "Custom Fields",
  icon: "i-lucide-puzzle",
  middleware: ["auth"],
});

const { $mapoFormRegistry } = useNuxtApp();

interface Model {
  color: string;
  rating: number;
  unknown_type: string;
}

const model = ref<Model>({ color: "#3b82f6", rating: 3, unknown_type: "" });
const errors = ref<Record<string, string[]>>({});

// A registered type renders its component; a type the registry does not know
// renders MapoUnknownField (test 1.3).
const fields: AnyFieldDescriptor<Model>[] = [
  {
    key: "color",
    type: "color", // built in: MapoColorField
    label: "Color (built-in type)",
  },
  {
    key: "rating",
    type: "rating", // an app type that no plugin registers here
    label: "Rating (not registered: shows the fallback)",
    attrs: { max: 5 },
  },
  {
    key: "unknown_type",
    type: "totally_unknown_field_type",
    label: "Unknown type (shows the fallback)",
  },
];

// Without attrs a field gets the registry's default attrs for its type:
// `color` has none of its own, only the `class: "w-full"` every field gets.
const fieldsDefaultAttrs: AnyFieldDescriptor<Model>[] = [
  {
    key: "color",
    type: "color",
    label: "Color (no attrs: registry defaults only)",
  },
];
</script>

<template>
  <div class="p-6 max-w-2xl mx-auto space-y-6">
    <div>
      <h1 class="text-2xl font-bold text-highlighted">
        Custom Fields & Registry
      </h1>
      <p class="text-muted text-sm mt-1">
        E2E plan: <code>e2e/form/custom-fields.md</code>
      </p>
    </div>

    <!-- Tests 1.1: registry introspection -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >Registry contents (test 1.1)</span
        >
      </template>
      <p class="text-xs text-muted mb-2">
        Types registered in <code>$mapoFormRegistry</code>:
      </p>
      <div class="flex flex-wrap gap-1.5">
        <UBadge
          v-for="type in Object.keys($mapoFormRegistry?.mapping ?? {})"
          :key="type"
          variant="outline"
          color="neutral"
          size="xs"
        >
          {{ type }}
        </UBadge>
      </div>
    </UCard>

    <!-- Test 1.3: a registered type and two unknown ones -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted">
          Registered and unknown types (test 1.3)
        </span>
      </template>
      <p class="text-xs text-muted mb-3">
        "color" is built in and renders <code>MapoColorField</code>. "rating"
        and "totally_unknown_field_type" are not registered, so they render the
        <code>MapoUnknownField</code> fallback. An app registers its own types
        with <code>defineFormField()</code> from a plugin.
      </p>
      <MapoForm
        v-model="model"
        :fields="fields"
        :errors="errors"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Default attrs from the registry -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted"
          >Default attrs from the registry</span
        >
      </template>
      <p class="text-xs text-muted mb-3">
        No <code>attrs</code> passed: the field gets the registry's defaults for
        its type. <code>color</code> has none of its own, only the
        <code>class: 'w-full'</code> every field gets.
      </p>
      <MapoForm
        v-model="model"
        :fields="fieldsDefaultAttrs"
        :errors="{}"
        :registry="$mapoFormRegistry"
      />
    </UCard>

    <!-- Live model -->
    <UCard>
      <template #header>
        <span class="font-semibold text-sm text-highlighted">Live model</span>
      </template>
      <pre class="text-xs overflow-auto">{{
        JSON.stringify(model, null, 2)
      }}</pre>
    </UCard>
  </div>
</template>
