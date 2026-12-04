import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h } from "vue";
import type { App, Component } from "vue";
import { CalendarDate } from "@internationalized/date";

import MapoDateField from "../runtime/components/fields/MapoDateField.vue";
import type { DateDescriptor } from "../runtime/types/index.js";

// The date field: the date its button shows, in the active language, what it
// stores from the calendar, and the days it lets pick. The Nuxt UI components
// are stand-ins; the popover renders its trigger and its content at once.

// The active language, read by the field when it renders: set it before mount.
const i18n = vi.hoisted(() => ({ locale: { value: "en" } }));
vi.mock("vue-i18n", () => ({
  useI18n: () => ({ t: (key: string) => key, locale: i18n.locale }),
}));

interface HeadlessNode {
  type: string;
  parent: HeadlessNode | null;
  children: HeadlessNode[];
  props: Record<string, unknown>;
  text?: string;
}

const headlessNode = (type: string): HeadlessNode => ({
  type,
  parent: null,
  children: [],
  props: {},
});

const textNode = (text: string): HeadlessNode => ({
  ...headlessNode("#text"),
  text,
});

const { createApp } = createRenderer<HeadlessNode, HeadlessNode>({
  createElement: (type) => headlessNode(type),
  createText: (text) => textNode(text),
  createComment: () => headlessNode("#comment"),
  setText: (node, text) => {
    node.text = text;
  },
  setElementText: (node, text) => {
    node.children = text ? [{ ...textNode(text), parent: node }] : [];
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
  UPopover: {
    setup:
      (_, { slots }) =>
      () =>
        h("popover", [slots.default?.(), slots.content?.()]),
  },
  UButton: {
    setup:
      (_, { slots }) =>
      () =>
        h("button", slots.default?.()),
  },
  // Keeps its model and reports a pick through `onChange`.
  UCalendar: {
    props: ["modelValue", "minValue", "maxValue"],
    emits: ["update:modelValue"],
    setup:
      (props, { emit }) =>
      () =>
        h("calendar", {
          ...props,
          onChange: (value: unknown) => emit("update:modelValue", value),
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

function mount(modelValue: unknown, attrs: DateDescriptor["attrs"] = {}) {
  root = headlessNode("root");
  emitted = [];
  const descriptor: DateDescriptor = { key: "birthday", type: "date", attrs };
  const host: Component = {
    render: () =>
      h(MapoDateField, {
        modelValue,
        descriptor,
        "onUpdate:modelValue": (value: string | null) => emitted.push(value),
      }),
  };
  app = createApp(host);
  for (const [name, stub] of Object.entries(stubs)) app.component(name, stub);
  app.mount(root);
}

const find = (type: string) => all(root).find((node) => node.type === type);
const calendar = () => find("calendar")!.props;
const textOf = (node: HeadlessNode): string =>
  node.text ?? node.children.map(textOf).join("");
// The trigger is the first button: the popover renders it before its content.
const buttonLabel = () => textOf(find("button")!).trim();

function pickDate(value: unknown) {
  (find("calendar")!.props.onChange as (value: unknown) => void)(value);
}

afterEach(() => {
  app?.unmount();
  app = undefined;
  i18n.locale.value = "en";
});

describe("MapoDateField", () => {
  it("writes the date in its button the Italian way", () => {
    i18n.locale.value = "it";
    mount("2026-12-04");

    expect(buttonLabel()).toBe("04/12/2026");
  });

  it("writes the date in its button the English way", () => {
    mount("2026-12-04");

    expect(buttonLabel()).toBe("12/04/2026");
  });

  it("shows the date part of a datetime value", () => {
    i18n.locale.value = "it";
    mount("2026-12-04T23:45:00");

    expect(buttonLabel()).toBe("04/12/2026");
  });

  it("shows the placeholder when there is no value", () => {
    mount(null);

    expect(buttonLabel()).toBe("mapo.dateField.selectDate");
  });

  it("stores the picked day as YYYY-MM-DD", () => {
    mount(null);

    pickDate(new CalendarDate(2026, 12, 25));

    expect(emitted).toEqual(["2026-12-25"]);
  });

  it("disables the days before attrs.min and after attrs.max", () => {
    mount(null, { min: "2026-12-01", max: "2026-12-31" });

    expect(calendar().minValue).toEqual(new CalendarDate(2026, 12, 1));
    expect(calendar().maxValue).toEqual(new CalendarDate(2026, 12, 31));
  });

  it("reads a datetime bound as its day and ignores one it cannot read", () => {
    mount(null, { min: "2026-12-01T09:00:00Z", max: "end of year" });

    expect(calendar().minValue).toEqual(new CalendarDate(2026, 12, 1));
    expect(calendar().maxValue).toBeUndefined();
  });
});
