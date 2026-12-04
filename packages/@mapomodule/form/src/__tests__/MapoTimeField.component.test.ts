import { afterEach, describe, expect, it } from "vitest";
import { createRenderer, h } from "vue";
import type { App, Component } from "vue";
import { Time } from "@internationalized/date";

import MapoTimeField from "../runtime/components/fields/MapoTimeField.vue";
import type { DateDescriptor } from "../runtime/types/index.js";

// The time field: what it shows from the stored value, what it stores from the
// input, and its clock. `UInputTime` is a stand-in that keeps the props it is
// given and reports a change through `onChange`.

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
  props: ["modelValue", "hourCycle", "highlight"],
  emits: ["update:modelValue"],
  setup:
    (props, { emit }) =>
    () =>
      h("input-time", {
        value: props.modelValue,
        hourCycle: props.hourCycle,
        highlight: props.highlight,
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
  options: { passthrough?: Record<string, unknown>; errors?: string[] } = {},
) {
  root = headlessNode("root");
  emitted = [];
  const descriptor: DateDescriptor = {
    key: "start_time",
    type: "time",
    passthrough: options.passthrough,
  };
  const host: Component = {
    render: () =>
      h(MapoTimeField, {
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
});
