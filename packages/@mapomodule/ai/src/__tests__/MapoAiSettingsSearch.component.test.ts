import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h } from "vue";
import type { App, Component, SetupContext } from "vue";
import MapoAiSettingsSearch from "../runtime/components/MapoAiSettingsSearch.vue";
import type {
  MapoAiSettingsAnswer,
  MapoAiSettingsInput,
} from "../runtime/shared/gateway";

vi.mock("../runtime/composables/settingsClient", () => ({
  useSettingsClient: () => ({
    t: (key: string, params: Record<string, unknown> = {}) =>
      Object.keys(params).length ? `${key} ${JSON.stringify(params)}` : key,
  }),
}));

// Tests run in Node without a DOM: nodes are plain objects.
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

/** The select: its value, its items, and a choice as a person makes it. */
const select = {
  value: "" as unknown,
  items: [] as Array<{ label: string; value: string }>,
  choose: (_value: string) => {},
};
const USelect: Component = {
  name: "USelect",
  props: { modelValue: String, items: Array },
  emits: ["update:modelValue"],
  setup(
    props: { modelValue?: string; items?: unknown[] },
    { emit }: SetupContext<["update:modelValue"]>,
  ) {
    return () => {
      select.value = props.modelValue;
      select.items = (props.items ?? []) as typeof select.items;
      select.choose = (value) => emit("update:modelValue", value);
      return h("select");
    };
  },
};
let clickSave: () => void = () => {};
const UButton: Component = {
  name: "UButton",
  setup(_props, { attrs }: SetupContext) {
    return () => {
      clickSave = () => (attrs.onClick as () => void)();
      return h("button");
    };
  },
};

let app: App<HeadlessNode> | undefined;
const settle = () => new Promise((resolve) => setTimeout(resolve));

function settingsOf(
  search: MapoAiSettingsAnswer["search"],
): MapoAiSettingsAnswer {
  return {
    instructions: {
      admin: { all: "", fill: "", extract: "" },
      app: { all: "", fill: "", extract: "" },
    },
    verification: { rules: {}, app: {}, mapo: {}, admin: {} },
    secretWords: { mapo: [], app: [], admin: [] },
    providers: [],
    search,
  } as unknown as MapoAiSettingsAnswer;
}

async function mounted(
  search: MapoAiSettingsAnswer["search"],
  save: (change: MapoAiSettingsInput) => Promise<string | undefined>,
) {
  app = createApp({
    render: () =>
      h(MapoAiSettingsSearch, { settings: settingsOf(search), save }),
  });
  app.component("USelect", USelect);
  app.component("UButton", UButton);
  app.mount(headlessNode());
  await settle();
}

afterEach(() => {
  app?.unmount();
  app = undefined;
});

describe("MapoAiSettingsSearch", () => {
  it("follows the app, saying where it turns the search on, or keeps it off for everyone", async () => {
    const save = vi.fn(async () => undefined);
    await mounted({ app: "pages", value: "pages" }, save);

    expect(select.value).toBe("app");
    expect(select.items.map((item) => item.label)).toEqual([
      `mapo.ai.settings.behaviour.search.app {"value":"mapo.ai.settings.behaviour.search.pages"}`,
      "mapo.ai.settings.behaviour.search.off",
    ]);

    select.choose("off");
    await settle();
    clickSave();
    await settle();
    expect(save).toHaveBeenCalledWith({ search: false });
  });

  it("starts from the admins' off, and saves the app's choice back as true", async () => {
    const save = vi.fn(async () => undefined);
    await mounted({ app: true, admin: false, value: false }, save);

    expect(select.value).toBe("off");
    select.choose("app");
    await settle();
    clickSave();
    await settle();
    expect(save).toHaveBeenCalledWith({ search: true });
  });
});
