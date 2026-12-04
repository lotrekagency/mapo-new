import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h } from "vue";
import type { App, Component } from "vue";
import {
  CalendarDate,
  Time,
  getLocalTimeZone,
  today,
} from "@internationalized/date";

import MapoDateTimeField from "../runtime/components/fields/MapoDateTimeField.vue";
import type { DateDescriptor } from "../runtime/types/index.js";

// The datetime field: what its trigger and its time input show, how a change
// of the time or of the date is merged into the stored value, its bounds and
// its units. The Nuxt UI components are stand-ins; the popover renders its
// trigger and its content at once.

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

/** A stand-in that keeps its model and reports a change through `onChange`. */
const modelStub = (type: string, extraProps: string[] = []): Component => ({
  props: ["modelValue", ...extraProps],
  emits: ["update:modelValue"],
  setup:
    (props, { emit }) =>
    () =>
      h(type, {
        ...props,
        value: props.modelValue,
        onChange: (value: unknown) => emit("update:modelValue", value),
      }),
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
  UIcon: { render: () => h("icon") },
  UCalendar: modelStub("calendar", ["minValue", "maxValue"]),
  UInputTime: modelStub("input-time", [
    "hourCycle",
    "granularity",
    "locale",
    "minValue",
    "maxValue",
  ]),
  UInput: modelStub("number-input"),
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
  const descriptor: DateDescriptor = {
    key: "published_at",
    type: "datetime",
    attrs,
  };
  const host: Component = {
    render: () =>
      h(MapoDateTimeField, {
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
const triggerLabel = () => textOf(find("button")!).trim();
const timeInput = () => find("input-time");
const timeShown = () => timeInput()!.props.value as Time | undefined;

function changeTime(value: unknown) {
  (timeInput()!.props.onChange as (value: unknown) => void)(value);
}

function changeDate(value: unknown) {
  (find("calendar")!.props.onChange as (value: unknown) => void)(value);
}

afterEach(() => {
  app?.unmount();
  app = undefined;
  i18n.locale.value = "en";
});

describe("MapoDateTimeField", () => {
  it("writes the date in the trigger the Italian way, the time on 24 hours", () => {
    i18n.locale.value = "it";
    mount("2026-12-04T14:30:00");

    expect(triggerLabel()).toBe("04/12/2026 14:30");
  });

  it("writes the date in the trigger the English way", () => {
    mount("2026-12-04T14:30:00");

    expect(triggerLabel()).toBe("12/04/2026 14:30");
  });

  it("shows the placeholder in the trigger when there is no value", () => {
    mount(null);

    expect(triggerLabel()).toBe("mapo.dateField.selectDateTime");
  });

  it("edits the time with a time input on 24 hours, not with number inputs", () => {
    mount("2026-12-04T14:30:00");

    expect(timeShown()).toBeInstanceOf(Time);
    expect(timeShown()).toMatchObject({ hour: 14, minute: 30 });
    expect(timeInput()!.props.hourCycle).toBe(24);
    expect(find("number-input")).toBeUndefined();
  });

  it("shows an empty time input when there is no value", () => {
    mount(null);

    expect(timeShown()).toBeUndefined();
  });

  it("keeps the date when the time changes", () => {
    mount("2026-12-04T14:30:00");

    changeTime(new Time(9, 5));

    expect(emitted).toEqual(["2026-12-04T09:05:00"]);
  });

  it("puts a time set before any date on today's date", () => {
    mount(null);

    changeTime(new Time(9, 5));

    expect(emitted).toEqual([`${today(getLocalTimeZone())}T09:05:00`]);
  });

  it("leaves the stored value as it is while the time is incomplete", () => {
    mount("2026-12-04T14:30:00");

    changeTime(undefined);

    expect(emitted).toEqual([]);
  });

  it("keeps the time when the date changes", () => {
    mount("2026-12-04T14:30:00");

    changeDate(new CalendarDate(2026, 12, 25));

    expect(emitted).toEqual(["2026-12-25T14:30:00"]);
  });

  it("names its clear button, which shows only an icon", () => {
    mount("2026-12-04T14:30:00");

    const clear = all(root).find(
      (node) => node.type === "button" && node.props.icon === "i-lucide-x",
    );
    expect(clear!.props["aria-label"]).toBe("mapo.clear");
  });

  it("shows the local time and stores a UTC instant with tz: utc", () => {
    const stored = new Date("2026-12-04T13:30:00Z");
    mount(stored.toISOString(), { tz: "utc" });

    expect(timeShown()).toMatchObject({
      hour: stored.getHours(),
      minute: stored.getMinutes(),
    });

    changeTime(new Time(9, 5));

    const local = new Date(
      stored.getFullYear(),
      stored.getMonth(),
      stored.getDate(),
      9,
      5,
    );
    expect(emitted).toEqual([local.toISOString()]);
  });

  it("hands the calendar the day, without the time", () => {
    mount("2026-12-31T14:30:00");

    expect(calendar().value).toEqual(new CalendarDate(2026, 12, 31));
    expect(calendar().value).not.toHaveProperty("hour");
  });

  describe("attrs.min and attrs.max", () => {
    const range = { min: "2026-12-01T09:00", max: "2026-12-31T18:00" };

    it("disable the days outside the range", () => {
      mount(null, { min: "2026-12-01T09:00", max: "2026-12-31" });

      expect(calendar().minValue).toEqual(new CalendarDate(2026, 12, 1));
      expect(calendar().maxValue).toEqual(new CalendarDate(2026, 12, 31));
    });

    it("bound the time on the first day", () => {
      mount("2026-12-01T10:00:00", range);

      expect(timeInput()!.props.minValue).toMatchObject({ hour: 9, minute: 0 });
      expect(timeInput()!.props.maxValue).toBeUndefined();
    });

    it("bound the time on the last day", () => {
      mount("2026-12-31T10:00:00", range);

      expect(timeInput()!.props.minValue).toBeUndefined();
      expect(timeInput()!.props.maxValue).toMatchObject({
        hour: 18,
        minute: 0,
      });
    });

    it("leave the time free on the days in between", () => {
      mount("2026-12-15T10:00:00", range);

      expect(timeInput()!.props.minValue).toBeUndefined();
      expect(timeInput()!.props.maxValue).toBeUndefined();
    });

    it("leave the whole last day when max is a day", () => {
      mount("2026-12-31T23:00:00", { max: "2026-12-31" });

      expect(timeInput()!.props.maxValue).toBeUndefined();
    });
  });

  describe("attrs.granularity", () => {
    it("shows, writes and stores the seconds by the second", () => {
      mount("2026-12-04T14:30:45", { granularity: "second" });

      expect(timeInput()!.props.granularity).toBe("second");
      expect(timeShown()).toMatchObject({ hour: 14, minute: 30, second: 45 });
      expect(triggerLabel()).toBe("12/04/2026 14:30:45");

      changeTime(new Time(9, 5, 30));

      expect(emitted).toEqual(["2026-12-04T09:05:30"]);
    });

    it("stores 00 minutes by the hour, when the time or the date changes", () => {
      mount("2026-12-04T14:30:00", { granularity: "hour" });

      changeTime(new Time(9, 5));
      changeDate(new CalendarDate(2026, 12, 25));

      expect(emitted).toEqual(["2026-12-04T09:00:00", "2026-12-25T14:00:00"]);
    });

    it("writes the hour alone in English in the time input", () => {
      i18n.locale.value = "it";
      mount("2026-12-04T14:00:00", { granularity: "hour" });

      expect(timeInput()!.props.locale).toBe("en");
      expect(triggerLabel()).toBe("04/12/2026 14:00");
    });

    it("shows hours and minutes by default, in the app's language", () => {
      mount("2026-12-04T14:30:45");

      expect(timeInput()!.props.granularity).toBe("minute");
      expect(timeInput()!.props.locale).toBeUndefined();
      expect(triggerLabel()).toBe("12/04/2026 14:30");
    });
  });
});
