import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer, defineComponent, h } from "vue";
import type { App, Component } from "vue";

import MapoRepeaterItem from "../runtime/components/fields/MapoRepeaterItem.vue";
import type {
  FieldRegistry,
  MediaItem,
  RepeaterDescriptor,
} from "../runtime/types/index.js";

// The thumbnail of a repeater's mini-card is a URL, shown as an image, or a
// media, shown by MapoMediaPreview, which @mapomodule/uikit registers globally
// and which loads the media's thumbnail rather than its whole file.

vi.mock("#app", () => ({ useRuntimeConfig: () => ({ public: {} }) }));
vi.mock("../runtime/composables/useMapoForm.js", async () => {
  const { ref } = await import("vue");
  return {
    injectMapoForm: () => undefined,
    // A repeater item builds a form of its own; its fields are not shown here.
    useMapoForm: () => ({
      readonly: ref(false),
      ctx: { submitted: ref(false) },
    }),
  };
});
vi.mock("../runtime/composables/useFocusMode.js", () => ({
  useFocusMode: () => ({ enter: () => {} }),
}));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../runtime/components/MapoFormField.vue", () => ({
  default: { name: "MapoFormField", render: () => null },
}));

// Tests run in Node without a DOM. A renderer whose nodes are plain objects
// keeps each element's tag and props.
interface HeadlessNode {
  tag: string;
  parent: HeadlessNode | null;
  children: HeadlessNode[];
  props: Record<string, unknown>;
}

const headlessNode = (tag: string): HeadlessNode => ({
  tag,
  parent: null,
  children: [],
  props: {},
});

const { createApp } = createRenderer<HeadlessNode, HeadlessNode>({
  createElement: (tag) => headlessNode(tag),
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

// Nuxt UI components the item uses, rendered as nothing.
const nuxtUiStub: Component = { render: () => null };
const nuxtUiComponents = ["UIcon", "UBadge", "UButton", "UCheckbox", "UInput"];

// Stands for uikit's MapoMediaPreview: an element that shows what it got.
const mediaPreviewStub = defineComponent({
  name: "MapoMediaPreview",
  props: {
    media: { type: Object as () => MediaItem, required: true },
    size: { type: String, default: "md" },
  },
  setup(props) {
    return () =>
      h("media-preview", { "data-media": props.media.id, size: props.size });
  },
});

// The item hands its registry to its own form, which is a stub here.
const registry: FieldRegistry = { mapping: {}, attrs: {}, accessor: {} };

const all = (node: HeadlessNode): HeadlessNode[] => [
  node,
  ...node.children.flatMap(all),
];

let app: App<HeadlessNode> | undefined;
let root: HeadlessNode;

const elements = (tag: string) => all(root).filter((node) => node.tag === tag);

type MiniCard = ReturnType<
  NonNullable<NonNullable<RepeaterDescriptor["attrs"]>["miniCard"]>
>;

/**
 * Mounts an item shrunk to its mini-card, in an app with uikit's preview
 * (`withPreview`) or without it. With no `miniCard`, the item has none.
 */
function mountItem(miniCard: MiniCard | null, withPreview = true) {
  const repeaterDescriptor = {
    key: "slides",
    type: "repeater",
    attrs: {
      compressThreshold: 1,
      ...(miniCard ? { miniCard: () => miniCard } : {}),
    },
  } as RepeaterDescriptor;
  root = headlessNode("root");
  const host: Component = {
    render: () =>
      h(MapoRepeaterItem, {
        item: {},
        fields: [],
        index: 0,
        errorPrefix: "slides.0",
        parentErrors: {},
        languages: [],
        currentLang: "",
        readonly: false,
        registry,
        defaultExpanded: false,
        repeaterDescriptor,
        totalItems: 1,
      }),
  };
  app = createApp(host);
  for (const name of nuxtUiComponents) app.component(name, nuxtUiStub);
  if (withPreview) app.component("MapoMediaPreview", mediaPreviewStub);
  app.mount(root);
}

const media = {
  id: 7,
  file: "https://cdn.example.com/media/hero.jpg",
  thumbnail: "https://cdn.example.com/media/thumbnails/hero.png",
  mime_type: "image/jpeg",
} as MediaItem;

afterEach(() => {
  app?.unmount();
  app = undefined;
  vi.restoreAllMocks();
});

describe("MapoRepeaterItem mini-card thumbnail", () => {
  it("shows a media through MapoMediaPreview, not as an image of its file", () => {
    mountItem({ title: "Hero", thumbnail: media });

    const previews = elements("media-preview");
    expect(previews).toHaveLength(1);
    expect(previews[0]?.props["data-media"]).toBe(7);
    expect(previews[0]?.props.size).toBe("xs");
    expect(elements("img")).toHaveLength(0);
  });

  it("shows a URL as an image", () => {
    mountItem({ title: "Hero", thumbnail: "data:image/png;base64,AAAA" });

    expect(elements("img").map((img) => img.props.src)).toEqual([
      "data:image/png;base64,AAAA",
    ]);
    expect(elements("media-preview")).toHaveLength(0);
  });

  it("shows no image without a thumbnail", () => {
    mountItem({ title: "Hero", thumbnail: null });

    expect(elements("img")).toHaveLength(0);
    expect(elements("media-preview")).toHaveLength(0);
  });

  it("shows no broken image for a media when uikit is missing", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mountItem({ title: "Hero", thumbnail: media }, false);

    expect(elements("img")).toHaveLength(0);
    expect(elements("media-preview")).toHaveLength(0);
  });

  it("looks the preview up only for a repeater with a mini-card", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mountItem(null, false);

    const warnings = warn.mock.calls.map((call) => String(call[0]));
    expect(
      warnings.filter((text) => text.includes("MapoMediaPreview")),
    ).toEqual([]);
  });
});
