import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h, nextTick, ref } from "vue";
import type { App, Component, Ref } from "vue";

import MapoColorField from "../runtime/components/fields/MapoColorField.vue";
import type { ColorDescriptor } from "../runtime/types/index.js";

// The color field: what its input and its swatch show, what it stores from
// typing, from the picker and from its clear button, and when it is locked.
// The Nuxt UI components are stand-ins that keep their props and attributes
// and report events through `on*` handlers; the popover renders its trigger
// and its content at once.

vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key }),
}));

interface HeadlessNode {
  type: string;
  parent: HeadlessNode | null;
  children: HeadlessNode[];
  props: Record<string, unknown>;
}

const headlessNode = (type: string): HeadlessNode => ({
  type,
  parent: null,
  children: [],
  props: {},
});

const { createApp } = createRenderer<HeadlessNode, HeadlessNode>({
  createElement: (type) => headlessNode(type),
  createText: () => headlessNode("#text"),
  createComment: () => headlessNode("#comment"),
  setText: () => {},
  setElementText: (node) => {
    node.children = [];
  },
  patchProp(node, key, _previous, next) {
    node.props[key] = next;
  },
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

const stubs: Record<string, Component> = {
  UInput: {
    props: [
      "modelValue",
      "placeholder",
      "readonly",
      "disabled",
      "color",
      "highlight",
    ],
    emits: ["update:modelValue", "focus", "blur"],
    inheritAttrs: false,
    setup:
      (props, { emit, slots, attrs }) =>
      () =>
        h(
          "input",
          {
            ...props,
            attrs: { ...attrs },
            slotNames: Object.keys(slots),
            onType: (value: unknown) => emit("update:modelValue", value),
            onFocus: () => emit("focus"),
            onBlur: () => emit("blur"),
          },
          [slots.leading?.(), slots.trailing?.()],
        ),
  },
  UPopover: {
    props: ["disabled"],
    setup:
      (props, { slots }) =>
      () =>
        h("popover", { disabled: props.disabled }, [
          slots.default?.(),
          slots.content?.(),
        ]),
  },
  UButton: {
    props: ["disabled", "icon"],
    inheritAttrs: false,
    setup:
      (props, { slots, attrs }) =>
      () =>
        h("button", { ...props, attrs: { ...attrs } }, slots.default?.()),
  },
  UColorPicker: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    setup:
      (props, { emit }) =>
      () =>
        h("color-picker", {
          value: props.modelValue,
          onPick: (value: unknown) => emit("update:modelValue", value),
        }),
  },
};

const all = (node: HeadlessNode): HeadlessNode[] => [
  node,
  ...node.children.flatMap(all),
];

let app: App<HeadlessNode> | undefined;
let root: HeadlessNode;
let emitted: (string | null)[];
let model: Ref<unknown>;

/** Mounts the field; `model` changes the value the parent hands it. */
function mount(
  modelValue: unknown,
  options: { errors?: string[]; readonly?: boolean; disabled?: boolean } = {},
) {
  root = headlessNode("root");
  emitted = [];
  model = ref(modelValue);
  const descriptor: ColorDescriptor = { key: "accent", type: "color" };
  const host: Component = {
    render: () =>
      h(MapoColorField, {
        modelValue: model.value,
        descriptor,
        errors: options.errors ?? [],
        readonly: options.readonly,
        disabled: options.disabled,
        "onUpdate:modelValue": (value: string | null) => emitted.push(value),
      }),
  };
  app = createApp(host);
  for (const [name, stub] of Object.entries(stubs)) app.component(name, stub);
  app.mount(root);
}

const find = (type: string) => all(root).find((node) => node.type === type);
const input = () => find("input")!;
const shownText = () => input().props.modelValue;
const buttons = () => all(root).filter((node) => node.type === "button");
const attrsOf = (node: HeadlessNode) =>
  node.props.attrs as Record<string, unknown>;
// The popover's trigger comes first, the clear button last.
const swatchButton = () => buttons()[0]!;
const clearButton = () =>
  buttons().find((node) => node.props.icon === "i-lucide-x");
const swatch = () => find("span")!;
const picker = () => find("color-picker")!;

const call = (node: HeadlessNode, handler: string, ...args: unknown[]) =>
  (node.props[handler] as (...values: unknown[]) => void)(...args);

/** The operator focuses the input and types `value` into it. */
function type(value: string) {
  call(input(), "onFocus");
  call(input(), "onType", value);
}

const leave = () => call(input(), "onBlur");

afterEach(() => {
  app?.unmount();
  app = undefined;
});

describe("MapoColorField", () => {
  it("shows the stored color in the input and in the swatch", () => {
    mount("#00dc82");

    expect(shownText()).toBe("#00dc82");
    expect(swatch().props.style).toEqual({ backgroundColor: "#00dc82" });
  });

  it("shows an empty swatch with a dashed border when there is no color", () => {
    mount(null);

    expect(shownText()).toBe("");
    expect(swatch().props.style).toBeUndefined();
    expect(swatch().props.class).toContain("border-dashed");
  });

  it("shows a color stored in another form as it is, and does not store it again", () => {
    mount("#00DC82");

    call(input(), "onFocus");
    leave();

    expect(shownText()).toBe("#00DC82");
    expect(emitted).toEqual([]);
  });

  it("stores a whole color as it is typed, in lower case", () => {
    mount(null);

    type("00DC82");

    expect(emitted).toEqual(["#00dc82"]);
  });

  it("waits for six digits, and stores three once the input is left", async () => {
    mount(null);

    type("#0d8");
    expect(emitted).toEqual([]);

    leave();
    await nextTick();
    expect(emitted).toEqual(["#00dd88"]);
    expect(shownText()).toBe("#00dd88");
  });

  it("puts the stored color back over text that is not a color", async () => {
    mount("#00dc82");

    type("teal");
    await nextTick();
    expect(shownText()).toBe("teal");

    leave();
    await nextTick();
    expect(emitted).toEqual([]);
    expect(shownText()).toBe("#00dc82");
  });

  it("stores null once the input is emptied, and stays empty", async () => {
    mount("#00dc82");

    type("");
    leave();
    await nextTick();

    expect(emitted).toEqual([null]);
    expect(shownText()).toBe("");
  });

  it("keeps the operator's text while the model changes, until they leave", async () => {
    mount("#00dc82");

    type("#11");
    model.value = "#ff0000";
    await nextTick();
    expect(shownText()).toBe("#11");

    leave();
    await nextTick();
    expect(shownText()).toBe("#ff0000");
  });

  it("shows a change of the model made while the input is not in use", async () => {
    mount(null);

    model.value = "#ff0000";
    await nextTick();

    expect(shownText()).toBe("#ff0000");
  });

  it("starts the picker from the stored color, in lower case", () => {
    mount("#00DC82");

    expect(picker().props.value).toBe("#00dc82");
  });

  it("stores a picked color in lower case and shows it in the input", async () => {
    mount(null);

    call(picker(), "onPick", "#00DC82");
    await nextTick();

    expect(emitted).toEqual(["#00dc82"]);
    expect(shownText()).toBe("#00dc82");
  });

  it("empties the field from its clear button", async () => {
    mount("#00dc82");

    const clear = clearButton()!;
    expect(attrsOf(clear)["aria-label"]).toBe("mapo.clear");
    (attrsOf(clear).onClick as () => void)();
    await nextTick();

    expect(emitted).toEqual([null]);
    expect(shownText()).toBe("");
  });

  it("has no clear button when empty, read-only or disabled", () => {
    mount(null);
    expect(clearButton()).toBeUndefined();
    app!.unmount();

    mount("#00dc82", { readonly: true });
    expect(clearButton()).toBeUndefined();
    app!.unmount();

    mount("#00dc82", { disabled: true });
    expect(clearButton()).toBeUndefined();
  });

  it("keeps its trailing slot without a clear button, so the input keeps room for it", async () => {
    mount(null);
    expect(input().props.slotNames).toContain("trailing");

    model.value = "#00dc82";
    await nextTick();
    expect(clearButton()).toBeDefined();
    expect(input().props.slotNames).toContain("trailing");
  });

  it("names the swatch button, and locks the picker when read-only or disabled", () => {
    mount("#00dc82");
    expect(attrsOf(swatchButton())["aria-label"]).toBe("mapo.colorField.pick");
    expect(find("popover")!.props.disabled).toBe(false);
    app!.unmount();

    mount("#00dc82", { readonly: true });
    expect(find("popover")!.props.disabled).toBe(true);
    expect(swatchButton().props.disabled).toBe(true);
    expect(input().props.readonly).toBe(true);
  });

  it("marks the input when the field has errors", () => {
    mount("#00dc82", { errors: ["Enter a valid color."] });

    expect(input().props.color).toBe("error");
    expect(input().props.highlight).toBe(true);
    expect(attrsOf(input())["aria-invalid"]).toBe("true");
  });
});
