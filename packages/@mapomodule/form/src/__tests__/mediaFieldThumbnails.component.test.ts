import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h } from "vue";
import type { App, Component, SetupContext } from "vue";

import MapoEnhancedMediaField from "../runtime/components/fields/MapoEnhancedMediaField.vue";
import MapoMediaField from "../runtime/components/fields/MapoMediaField.vue";
import MapoMediaM2mField from "../runtime/components/fields/MapoMediaM2mField.vue";
import type { MediaItem } from "../runtime/types/index.js";

// A media field hands its `attrs.thumbnails` to the previews it draws with
// @mapomodule/uikit's MapoMediaPreview, which then loads the media's
// thumbnail or its whole file; without the attr the preview follows the app.

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

// Tests run in Node without a DOM. A renderer whose nodes are plain objects
// keeps each element's tag and props.
interface HeadlessNode {
  tag: string;
  parent: HeadlessNode | null;
  children: HeadlessNode[];
  props: Record<string, unknown>;
}

const headlessNode = (tag = ""): HeadlessNode => ({
  tag,
  parent: null,
  children: [],
  props: {},
});

const { createApp } = createRenderer<HeadlessNode, HeadlessNode>({
  createElement: (tag) => headlessNode(tag),
  createText: () => headlessNode(),
  createComment: () => headlessNode(),
  setText: () => {},
  setElementText: () => {},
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

// Components the fields use, rendered as nothing. The picker dialog must be
// registered, as @mapomodule/uikit does, or the fields show a notice instead.
const nothing: Component = { render: () => null };
const stubbed = [
  "MapoMediaManagerDialog",
  "MapoMediaUnavailable",
  "UButton",
  "UIcon",
  "UInput",
];

// Stands for uikit's MapoMediaPreview: an element holding the props it got.
const mediaPreviewStub: Component = {
  name: "MapoMediaPreview",
  inheritAttrs: false,
  setup(_props: unknown, { attrs }: SetupContext) {
    return () => h("media-preview", { ...attrs });
  },
};

const all = (node: HeadlessNode): HeadlessNode[] => [
  node,
  ...node.children.flatMap(all),
];

let app: App<HeadlessNode> | undefined;
let root: HeadlessNode;

const previews = () => all(root).filter((node) => node.tag === "media-preview");

const photo = {
  id: 7,
  file: "/media/photo.jpg",
  thumbnail: "/media/thumbnails/photo.png",
  mime_type: "image/jpeg",
} as MediaItem;

// Each field type with a value that shows one preview.
const fields = [
  { type: "media", component: MapoMediaField, value: photo },
  { type: "media-m2m", component: MapoMediaM2mField, value: [photo] },
  {
    type: "enhanced-media",
    component: MapoEnhancedMediaField,
    value: { media: photo, alt: "", caption: "" },
  },
];

function mountField(
  component: Component,
  type: string,
  modelValue: unknown,
  attrs?: Record<string, unknown>,
) {
  root = headlessNode();
  app = createApp({
    render: () =>
      h(component, {
        modelValue,
        descriptor: { key: "image", type, ...(attrs ? { attrs } : {}) },
      }),
  });
  for (const name of stubbed) app.component(name, nothing);
  app.component("MapoMediaPreview", mediaPreviewStub);
  app.mount(root);
}

afterEach(() => {
  app?.unmount();
  app = undefined;
});

describe("media fields and thumbnails", () => {
  it.each(fields)(
    "$type hands `attrs.thumbnails` to its preview",
    ({ component, type, value }) => {
      mountField(component as Component, type, value, { thumbnails: false });

      expect(previews().map((node) => node.props.thumbnails)).toEqual([false]);
    },
  );

  it.each(fields)(
    "$type leaves the choice to the app without the attr",
    ({ component, type, value }) => {
      mountField(component as Component, type, value);

      expect(previews()).toHaveLength(1);
      expect(previews()[0]?.props.thumbnails).toBeUndefined();
    },
  );
});
