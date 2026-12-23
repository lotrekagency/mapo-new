import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h } from "vue";
import type { App, Component, SetupContext } from "vue";
import { createPinia, setActivePinia } from "pinia";

import MapoMediaManagerDialog from "../runtime/components/MapoMediaManagerDialog.vue";

// The picker dialog hands `thumbnails` to the manager inside it, which hands
// it to the gallery and the editor; without the prop they follow the app.

vi.mock("#app", () => ({
  useRuntimeConfig: () => ({ public: {} }),
  useNuxtApp: () => ({}),
}));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@mapomodule/core/runtime/api/crud", () => ({ useCrud: () => ({}) }));
vi.mock("@mapomodule/store/runtime/stores/snack", () => ({
  useSnackStore: () => ({ show: vi.fn() }),
}));
vi.mock("@mapomodule/store/runtime/stores/confirm", () => ({
  useConfirmStore: () => ({ ask: vi.fn() }),
}));
vi.mock("@mapomodule/i18n/runtime/composables/useMapoT", () => ({
  useMapoT: () => (key: string) => key,
}));

// Tests run in Node without a DOM: a renderer whose nodes are plain objects.
interface HeadlessNode {
  parent: HeadlessNode | null;
  children: HeadlessNode[];
}

const headlessNode = (): HeadlessNode => ({ parent: null, children: [] });

const { createApp } = createRenderer<HeadlessNode, HeadlessNode>({
  createElement: headlessNode,
  createText: headlessNode,
  createComment: headlessNode,
  setText: () => {},
  setElementText: () => {},
  patchProp: () => {},
  insert(child, parent, anchor) {
    child.parent = parent;
    const at = anchor ? parent.children.indexOf(anchor) : -1;
    parent.children.splice(at < 0 ? parent.children.length : at, 0, child);
  },
  remove(child) {
    child.parent?.children.splice(child.parent.children.indexOf(child), 1);
    child.parent = null;
  },
  parentNode: (node) => node.parent,
  nextSibling: (node) =>
    node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
});

// The modal renders its content in place; the manager keeps what it got.
let managerProps: Record<string, unknown> | undefined;
const stubs: Record<string, Component> = {
  UModal: {
    name: "UModal",
    setup(_props: unknown, { slots }: SetupContext) {
      return () => h("div", null, slots.content?.());
    },
  },
  UButton: { render: () => null },
  UIcon: { render: () => null },
  MapoMediaManager: {
    name: "MapoMediaManager",
    inheritAttrs: false,
    setup(_props: unknown, { attrs }: SetupContext) {
      return () => {
        managerProps = { ...attrs };
        return h("div");
      };
    },
  },
};

let app: App<HeadlessNode> | undefined;

function mountDialog(props: Record<string, unknown> = {}) {
  app = createApp({
    render: () =>
      h(MapoMediaManagerDialog as Component, { modelValue: true, ...props }),
  });
  for (const [name, stub] of Object.entries(stubs)) app.component(name, stub);
  app.mount(headlessNode());
}

beforeEach(() => {
  setActivePinia(createPinia());
  managerProps = undefined;
});

afterEach(() => {
  app?.unmount();
  app = undefined;
});

describe("MapoMediaManagerDialog thumbnails", () => {
  it("hands `thumbnails` to the manager", () => {
    mountDialog({ thumbnails: false });

    expect(managerProps?.thumbnails).toBe(false);
  });

  it("leaves the choice to the app without the prop", () => {
    mountDialog();

    expect(managerProps).toBeDefined();
    expect(managerProps?.thumbnails).toBeUndefined();
  });
});
