import { afterEach, describe, expect, it } from "vitest";
import { createRenderer, h } from "vue";
import type { App, Component } from "vue";
import { Time } from "@internationalized/date";

import MapoTimeField from "../runtime/components/fields/MapoTimeField.vue";
import type { DateDescriptor } from "../runtime/types/index.js";

// The time field: what it shows from the stored value, what it stores from the
// input, its clock, its units and its bounds. `UInputTime` is a stand-in that
// keeps the props and attributes it is given and reports a change through
// `onChange`.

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

const UInputTime: Component = {
  props: [
    "modelValue",
    "hourCycle",
    "highlight",
    "granularity",
    "locale",
    "minValue",
    "maxValue",
  ],
  emits: ["update:modelValue"],
  inheritAttrs: false,
  setup:
    (props, { emit, attrs }) =>
    () =>
      h("input-time", {
        attrs: { ...attrs },
        value: props.modelValue,
        hourCycle: props.hourCycle,
        highlight: props.highlight,
        granularity: props.granularity,
        locale: props.locale,
        minValue: props.minValue,
        maxValue: props.maxValue,
        onChange: (value: unknown) => emit("update:modelValue", value),
      }),
};

const all = (node: HeadlessNode): HeadlessNode[] => [
  node,
  ...node.children.flatMap(all),
];

let app: App<HeadlessNode> | undefined;
let root: HeadlessNode;
let emitted: (string | null)[];

function mount(
  modelValue: unknown,
  options: {
    attrs?: DateDescriptor["attrs"];
    passthrough?: Record<string, unknown>;
    errors?: string[];
  } = {},
) {
  root = headlessNode("root");
  emitted = [];
  const descriptor: DateDescriptor = {
    key: "start_time",
    type: "time",
    attrs: options.attrs,
    passthrough: options.passthrough,
  };
  const host: Component = {
    // MapoFormField binds the attrs and the passthrough onto the field too.
    render: () =>
      h(MapoTimeField, {
        ...options.attrs,
        ...options.passthrough,
        modelValue,
        descriptor,
        errors: options.errors ?? [],
        "onUpdate:modelValue": (value: string | null) => emitted.push(value),
      }),
  };
  app = createApp(host);
  app.component("UInputTime", UInputTime);
  app.mount(root);
}

const input = () => all(root).find((node) => node.type === "input-time");
const shown = () => input()!.props.value as Time | undefined;

/** The time input reports a change, as UInputTime does once its segments are filled. */
function change(value: unknown) {
  (input()!.props.onChange as (value: unknown) => void)(value);
}

afterEach(() => {
  app?.unmount();
  app = undefined;
});

describe("MapoTimeField", () => {
  it("shows a time input with hours and minutes, and no date", () => {
    mount("14:30");

    expect(shown()).toBeInstanceOf(Time);
    expect(shown()).toMatchObject({ hour: 14, minute: 30 });
    expect(shown()).not.toHaveProperty("day");
  });

  it.each([
    ["14:30", 14, 30],
    ["14:30:00", 14, 30],
    ["14:30:45.123456", 14, 30],
    ["2026-12-04T09:05:00", 9, 5],
    ["2026-12-04T09:05:00Z", 9, 5],
    ["2026-12-04T09:05:00+01:00", 9, 5],
  ])("reads %s", (stored, hour, minute) => {
    mount(stored);

    expect(shown()).toMatchObject({ hour, minute });
  });

  it.each([null, undefined, "", "not a time", 1430])(
    "shows an empty input for %s",
    (stored) => {
      mount(stored);

      expect(shown()).toBeUndefined();
    },
  );

  it("stores HH:MM, without seconds", () => {
    mount(null);

    change(new Time(9, 5));
    change(new Time(18, 45, 30));

    expect(emitted).toEqual(["09:05", "18:45"]);
  });

  it("stores null once the input is emptied", () => {
    mount("14:30");

    change(undefined);

    expect(emitted).toEqual([null]);
  });

  it("uses a 24-hour clock unless passthrough asks for 12 hours", () => {
    mount("14:30");
    expect(input()!.props.hourCycle).toBe(24);
    app!.unmount();

    mount("14:30", { passthrough: { hourCycle: 12 } });
    expect(input()!.props.hourCycle).toBe(12);
  });

  it("highlights the input when the field has errors", () => {
    mount("14:30", { errors: ["Enter a valid time."] });

    expect(input()!.props.highlight).toBe(true);
  });

  it("shows hours and minutes by default, or the units of attrs.granularity", () => {
    mount("14:30");
    expect(input()!.props.granularity).toBe("minute");
    app!.unmount();

    mount("14:30", { attrs: { granularity: "second" } });
    expect(input()!.props.granularity).toBe("second");
    app!.unmount();

    mount("14:30", { attrs: { granularity: "day" } });
    expect(input()!.props.granularity).toBe("minute");
  });

  it("stores HH:MM:SS by the second", () => {
    mount(null, { attrs: { granularity: "second" } });

    change(new Time(18, 45, 30));

    expect(emitted).toEqual(["18:45:30"]);
  });

  it("stores the hour with 00 minutes by the hour", () => {
    mount(null, { attrs: { granularity: "hour" } });

    change(new Time(9, 5));

    expect(emitted).toEqual(["09:00"]);
  });

  it("writes the hour alone in English, the other units in the app's language", () => {
    mount("14:00", { attrs: { granularity: "hour" } });
    expect(input()!.props.locale).toBe("en");
    app!.unmount();

    mount("14:30");
    expect(input()!.props.locale).toBeUndefined();
  });

  it("bounds the input with attrs.min and attrs.max", () => {
    mount("08:30", { attrs: { min: "09:00", max: "18:00:00" } });

    expect(input()!.props.minValue).toMatchObject({ hour: 9, minute: 0 });
    expect(input()!.props.maxValue).toMatchObject({ hour: 18, minute: 0 });
  });

  it("keeps an unreadable bound out of the input", () => {
    mount("08:30", { attrs: { min: "early" } });

    expect(input()!.props.minValue).toBeUndefined();
  });

  it("does not hand min, max and granularity to the time input as raw attributes", () => {
    mount("14:30", {
      attrs: { min: "09:00", max: "18:00", granularity: "minutes" },
    });

    const attributes = input()!.props.attrs as Record<string, unknown>;
    expect(attributes).not.toHaveProperty("min");
    expect(attributes).not.toHaveProperty("max");
    expect(attributes).not.toHaveProperty("granularity");
    expect(input()!.props.granularity).toBe("minute");
  });

  it("lets passthrough set the granularity, over attrs", () => {
    mount("14:30", {
      attrs: { granularity: "hour" },
      passthrough: { granularity: "second" },
    });

    expect(input()!.props.granularity).toBe("second");
  });
});
