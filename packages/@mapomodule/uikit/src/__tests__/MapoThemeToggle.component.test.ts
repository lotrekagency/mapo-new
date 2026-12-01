import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h, nextTick, onUnmounted, reactive } from "vue";
import type { App, Component, SetupContext } from "vue";

import MapoThemeToggle from "../runtime/components/MapoThemeToggle.vue";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

// `$colorMode` is what @nuxtjs/color-mode provides; absent when the app turned
// Nuxt UI's colour mode off.
const nuxtApp = vi.hoisted(() => ({ $colorMode: undefined as unknown }));
vi.mock("#app", () => ({ useNuxtApp: () => nuxtApp }));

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

// The button the toggle renders, as its last render left it.
let button: { ariaLabel: unknown; click(): void } | null = null;

const UButton: Component = {
  name: "UButton",
  inheritAttrs: false,
  setup(_props: unknown, { attrs, slots }: SetupContext) {
    onUnmounted(() => {
      button = null;
    });
    return () => {
      button = {
        ariaLabel: attrs["aria-label"],
        click: () => (attrs.onClick as () => void)(),
      };
      return h("div", null, slots.default?.());
    };
  },
};

let app: App<HeadlessNode> | undefined;

function mountToggle(colorMode?: {
  preference: string;
  value: string;
  forced?: boolean;
}) {
  const state = colorMode && reactive(colorMode);
  nuxtApp.$colorMode = state;
  app = createApp(MapoThemeToggle as Component);
  app.component("UButton", UButton);
  app.component("UIcon", { render: () => h("div") });
  app.mount(headlessNode());
  return state;
}

afterEach(() => {
  app?.unmount();
  app = undefined;
  button = null;
});

describe("MapoThemeToggle", () => {
  it("switches the preference between light and dark", async () => {
    const colorMode = mountToggle({ preference: "light", value: "light" })!;
    expect(button?.ariaLabel).toBe("mapo.themeToggle.dark");

    button!.click();
    expect(colorMode.preference).toBe("dark");

    // @nuxtjs/color-mode applies the preference to the value.
    colorMode.value = "dark";
    await nextTick();
    expect(button?.ariaLabel).toBe("mapo.themeToggle.light");

    button!.click();
    expect(colorMode.preference).toBe("light");
  });

  it("renders nothing when the app has no colour mode", () => {
    mountToggle();
    expect(button).toBeNull();
  });

  it("renders nothing while a page forces the mode", async () => {
    const colorMode = mountToggle({
      preference: "dark",
      value: "light",
      forced: true,
    })!;
    expect(button).toBeNull();

    colorMode.forced = false;
    await nextTick();
    expect(button).not.toBeNull();
  });
});
