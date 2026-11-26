<script setup lang="ts" generic="T extends object">
import { computed, useSlots, watchEffect, inject, onUnmounted } from "vue";
import type { Ref } from "vue";
import { useNuxtApp, useRuntimeConfig } from "#app";
import { useI18n } from "vue-i18n";
import type {
  AnyFieldDescriptor,
  FieldAnnotations,
  FieldRegistry,
  MapoFormRuntimeConfig,
} from "../types/index.js";
import type { GroupEntry, TabEntry } from "../types/layout.js";
import { useMapoForm, injectMapoForm } from "../composables/useMapoForm.js";
import { provideCurrentLang } from "../composables/useCurrentLang.js";
import MapoFormGroup from "./MapoFormGroup.vue";
import MapoFormTabs from "./MapoFormTabs.vue";
import MapoFormFlatSection from "./MapoFormFlatSection.vue";

const props = withDefaults(
  defineProps<{
    modelValue: T;
    fields: AnyFieldDescriptor<T>[];
    errors?: Record<string, string[]>;
    languages?: string[];
    currentLang?: string;
    readonly?: boolean;
    immediate?: boolean;
    /**
     * Show a toast for server-side field errors. Set to `false` for secondary
     * forms that share errors with another form. Defaults to `true`.
     */
    notifyErrors?: boolean;
    /**
     * Field component registry. When omitted, it is auto-injected from
     * `$mapoFormRegistry` (provided by the `@mapomodule/form` plugin).
     * Pass it explicitly only for headless forms or one-off registry swaps.
     */
    registry?: FieldRegistry;
    /**
     * Marks shown next to the field labels and counted on the tabs, keyed by
     * the path of the value (`title`, `translations.it.title`, `blocks.0.title`).
     * Changing the map updates the marks without remounting the fields.
     */
    annotations?: FieldAnnotations;
  }>(),
  {
    errors: () => ({}),
    languages: () => [],
    currentLang: "",
    readonly: false,
    immediate: false,
    notifyErrors: true,
    registry: undefined,
    annotations: undefined,
  },
);

// Auto-inject the registry from the global plugin to remove the boilerplate
// `useNuxtApp().$mapoFormRegistry` + `:registry=…` from every page.
const injectedRegistry = computed<FieldRegistry>(() => {
  if (props.registry) return props.registry;
  const nuxt = useNuxtApp() as unknown as { $mapoFormRegistry?: FieldRegistry };
  if (!nuxt.$mapoFormRegistry) {
    throw new Error(
      "[MapoForm] No registry available: pass the `registry` prop or " +
        "make sure the @mapomodule/form module is installed.",
    );
  }
  return nuxt.$mapoFormRegistry;
});

const emit = defineEmits<{ "update:modelValue": [value: T] }>();

// Slots are forwarded generically to inner layers; props vary per slot
// (field.* carry a descriptor, group.* carry none), so they are loosely typed.
// Slot names are dynamic (`field.{key}`, `field.{key}.label`, `group.{name}`…)
// and each kind carries different bindings, so the props stay loosely typed.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
defineSlots<Record<string, (props: Record<string, any>) => unknown>>();

// ─── Setup form ──────────────────────────────────────────────────────────────

const model = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});

const currentLangRef = computed(() => props.currentLang);
const errorsRef = computed(() => props.errors);

const globalDebounce: number =
  (useRuntimeConfig().public.mapoForm as MapoFormRuntimeConfig | undefined)
    ?.debounce ?? 300;

const form = useMapoForm({
  model: model as unknown as Ref<T>,
  fields: computed(() => props.fields),
  errors: errorsRef,
  languages: props.languages,
  currentLang: currentLangRef,
  immediate: props.immediate,
  notifyErrors: props.notifyErrors,
  debounce: globalDebounce,
  registry: injectedRegistry.value,
  annotations: computed(() => props.annotations),
  // The fields write into `modelValue` in place: tell the parent each time.
  onUpdate: (val) => emit("update:modelValue", val),
});

// Inherit the parent form's submitted state (provided automatically by useMapoForm)
// so that form.submit() on the parent also shows errors in this nested MapoForm.
const parentCtx = injectMapoForm();
watchEffect(() => {
  form.readonly.value = props.readonly;
  if (parentCtx) form.ctx.submitted.value = parentCtx.submitted.value;
});

defineExpose({
  submit: form.submit,
  validateClient: form.validateClient,
  resetDirty: form.resetDirty,
  getPatch: form.getPatch,
  isDirty: form.isDirty,
  isLoading: form.isLoading,
  revealField: form.revealField,
});

type ValidateClientFn = () => {
  valid: boolean;
  errors: Record<string, string>;
};
type RegisterFn = (fn: ValidateClientFn) => () => void;
const registerValidator = inject<RegisterFn | null>(
  "mapoDetailRegisterValidator",
  null,
);
if (registerValidator) {
  const unregister = registerValidator(form.validateClient);
  onUnmounted(unregister);
}

// A detail page around the form brings a field into view through every form
// it holds, the body's and the sidebar's, as it validates them.
type RevealFieldFn = (path: string) => Promise<boolean>;
type RegisterRevealFn = (fn: RevealFieldFn) => () => void;
const registerReveal = inject<RegisterRevealFn | null>(
  "mapoDetailRegisterReveal",
  null,
);
if (registerReveal) {
  const unregister = registerReveal(form.revealField);
  onUnmounted(unregister);
}

// Forward only field-specific slots to inner layers, avoiding host-level slots
// such as header/footer/actions where they have no meaning.
const slots = useSlots();
const fieldSlotNames = computed(() =>
  Object.keys(slots).filter(
    (name) =>
      name.startsWith("field.") ||
      name.startsWith("group.") ||
      name.startsWith("tab.") ||
      name === "tab-bar-end",
  ),
);
provideCurrentLang(currentLangRef);

// ─── Group fields by tab/group ───────────────────────────────────────────────

const { t } = useI18n();

// Fields without a `tab` go here. It becomes a tab of its own only when other
// fields have one, and then it shows as "General" (`mapo.form.defaultTab`).
const DEFAULT_TAB = "__default__";

function getOrCreateTab(map: Map<string, TabEntry>, name: string): TabEntry {
  if (!map.has(name)) {
    map.set(name, { name, groups: new Map(), children: new Map() });
  }
  return map.get(name)!;
}

const grouped = computed<Map<string, TabEntry>>(() => {
  const tabs = new Map<string, TabEntry>();

  // The layout tree is type-agnostic: cast the generic descriptors to the bare
  // AnyFieldDescriptor used by the (non-generic) MapoFormGroup/Tabs/FlatSection layers.
  for (const field of props.fields as AnyFieldDescriptor[]) {
    // Normalise: 'a/b', ['a','b'], or 'a' all become a string[]
    const rawTab = field.tab;
    const tabPath: string[] = !rawTab
      ? [DEFAULT_TAB]
      : Array.isArray(rawTab)
        ? rawTab
        : rawTab.split("/");
    const groupName = field.group ?? "__flat__";

    // Walk/create the nested TabEntry tree
    // tabPath always has at least one segment (split never returns []).
    let currentMap = tabs;
    for (let i = 0; i < tabPath.length - 1; i++) {
      const parent = getOrCreateTab(currentMap, tabPath[i]!);
      currentMap = parent.children;
    }
    const leaf = getOrCreateTab(currentMap, tabPath[tabPath.length - 1]!);
    if (!leaf.groups.has(groupName)) {
      leaf.groups.set(groupName, { fields: [], subtabs: new Map() });
    }
    const grp = leaf.groups.get(groupName)!;
    if (field.subtab) {
      if (!grp.subtabs.has(field.subtab)) {
        grp.subtabs.set(field.subtab, []);
      }
      grp.subtabs.get(field.subtab)!.push(field);
    } else {
      grp.fields.push(field);
    }
  }

  const defaultTab = tabs.get(DEFAULT_TAB);
  if (defaultTab) defaultTab.label = t("mapo.form.defaultTab");

  return tabs;
});

const hasTabs = computed(() => {
  const keys = [...grouped.value.keys()];
  const hasFields = keys.length > 0;
  if (!hasFields) return false;
  const hasSeveralTabs = keys.length > 1;
  const hasNamedTab = keys[0] !== DEFAULT_TAB;
  return hasSeveralTabs || hasNamedTab;
});

const defaultGroups = computed(
  () => grouped.value.get(DEFAULT_TAB)?.groups ?? new Map<string, GroupEntry>(),
);

const tabList = computed<TabEntry[]>(() => [...grouped.value.values()]);
</script>

<template>
  <div class="mapo-form space-y-5">
    <!-- All field slots (field.<key>, field.<key>.append, .prepend, .label, …)
         are forwarded generically to inner layers (Tabs → Group → Field). -->
    <MapoFormTabs v-if="hasTabs" :tabs="tabList">
      <template
        v-for="slotName in fieldSlotNames"
        :key="slotName"
        #[slotName]="slotProps"
      >
        <slot :name="slotName" v-bind="slotProps ?? {}" />
      </template>
    </MapoFormTabs>

    <template v-else>
      <template v-for="[groupName, group] of defaultGroups" :key="groupName">
        <template v-if="groupName !== '__flat__'">
          <slot :name="`group.${groupName}.before`" />
          <MapoFormGroup
            :name="groupName"
            :fields="group.fields"
            :subtabs="group.subtabs"
          >
            <template
              v-for="slotName in fieldSlotNames"
              :key="slotName"
              #[slotName]="slotProps"
            >
              <slot :name="slotName" v-bind="slotProps ?? {}" />
            </template>
          </MapoFormGroup>
          <slot :name="`group.${groupName}.after`" />
        </template>

        <MapoFormFlatSection
          v-else
          :fields="group.fields as AnyFieldDescriptor[]"
        >
          <template
            v-for="slotName in fieldSlotNames"
            :key="slotName"
            #[slotName]="slotProps"
          >
            <slot :name="slotName" v-bind="slotProps ?? {}" />
          </template>
        </MapoFormFlatSection>
      </template>
    </template>
  </div>
</template>
