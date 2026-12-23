import { afterEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h, nextTick, shallowRef } from "vue";
import type { App, Component, SetupContext } from "vue";

import MapoMediaPreview from "../runtime/components/MapoMediaPreview.vue";
import type { MediaItem } from "../runtime/types/media";

// Which file a preview loads: the thumbnail of an image, the file otherwise or
// when the thumbnail does not load, or when the app or the prop turn
// thumbnails off.

// The app's `mapo.uikit.media`, as the module forwards it.
const appMedia = vi.hoisted(() => ({
  thumbnails: undefined as boolean | undefined,
}));
vi.mock("#app", () => ({
  useRuntimeConfig: () => ({ public: { mapoMedia: appMedia } }),
}));

// Tests run in Node without a DOM. A renderer whose nodes are plain objects
// keeps each element's tag and props, so the tests can read `src` and call
// the error listener. `brokenImages` makes every image look like one the
// browser has already failed to load before the component mounted.
interface HeadlessNode {
  tag: string;
  parent: HeadlessNode | null;
  children: HeadlessNode[];
  props: Record<string, unknown>;
  complete?: boolean;
  naturalWidth?: number;
}

let brokenImages = false;

const headlessNode = (tag = ""): HeadlessNode => {
  const node: HeadlessNode = { tag, parent: null, children: [], props: {} };
  const isBrokenImage = brokenImages && tag === "img";
  if (isBrokenImage) Object.assign(node, { complete: true, naturalWidth: 0 });
  return node;
};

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

const iconStub: Component = {
  name: "UIcon",
  setup(_props: unknown, { attrs }: SetupContext) {
    return () => h("i", attrs);
  },
};

const modified = "2026-12-01T10:00:00Z";
const version = `?v=${encodeURIComponent(modified)}`;

const media = (overrides: Partial<MediaItem> = {}): MediaItem => ({
  id: 1,
  file: "/media/photo.jpg",
  thumbnail: "/media/thumbnails/photo_thumb.jpg",
  mime_type: "image/jpeg",
  title: "Photo",
  alt_text: "",
  description: "",
  size: 1000,
  created: modified,
  modified,
  ...overrides,
});

const all = (node: HeadlessNode): HeadlessNode[] => [
  node,
  ...node.children.flatMap(all),
];
const element = (tag: string) => all(root).find((node) => node.tag === tag);
const imageSrc = () => element("img")?.props.src;

let app: App<HeadlessNode> | undefined;
let root: HeadlessNode;
const shown = shallowRef<MediaItem>(media());

function mountPreview(item: MediaItem, props: Record<string, unknown> = {}) {
  shown.value = item;
  root = headlessNode();
  app = createApp({
    render: () =>
      h(MapoMediaPreview as Component, { media: shown.value, ...props }),
  });
  app.component("UIcon", iconStub);
  app.mount(root);
}

async function failImage() {
  const onError = element("img")?.props.onError as () => void;
  onError();
  await nextTick();
}

afterEach(() => {
  app?.unmount();
  app = undefined;
  brokenImages = false;
  appMedia.thumbnails = undefined;
});

describe("MapoMediaPreview", () => {
  // The bug it fixes: every preview loaded the whole file.
  it("loads the thumbnail of an image", () => {
    mountPreview(media());

    expect(imageSrc()).toBe(`/media/thumbnails/photo_thumb.jpg${version}`);
  });

  it("loads the file of an image without a thumbnail", () => {
    mountPreview(media({ thumbnail: null }));

    expect(imageSrc()).toBe(`/media/photo.jpg${version}`);
  });

  it("falls back to the file when the thumbnail does not load", async () => {
    mountPreview(media());

    await failImage();
    expect(imageSrc()).toBe(`/media/photo.jpg${version}`);

    // The file failing too leaves it there: no loop between the two.
    await failImage();
    expect(imageSrc()).toBe(`/media/photo.jpg${version}`);
  });

  it("falls back for a thumbnail that failed before it mounted", async () => {
    brokenImages = true;
    mountPreview(media());
    await nextTick();

    expect(imageSrc()).toBe(`/media/photo.jpg${version}`);
  });

  it("tries the thumbnail of the next media after a failed one", async () => {
    mountPreview(media());
    await failImage();

    shown.value = media({ id: 2, thumbnail: "/media/thumbnails/other.jpg" });
    await nextTick();

    expect(imageSrc()).toBe(`/media/thumbnails/other.jpg${version}`);
  });

  it("loads the file of an image when the prop turns thumbnails off", () => {
    mountPreview(media(), { thumbnails: false });

    expect(imageSrc()).toBe(`/media/photo.jpg${version}`);
  });

  it("loads the file of an image when the app turns thumbnails off", () => {
    appMedia.thumbnails = false;
    mountPreview(media());

    expect(imageSrc()).toBe(`/media/photo.jpg${version}`);
  });

  it("follows the prop over the app", () => {
    appMedia.thumbnails = false;
    mountPreview(media(), { thumbnails: true });

    expect(imageSrc()).toBe(`/media/thumbnails/photo_thumb.jpg${version}`);
  });

  // A media field without `attrs.thumbnails` passes the prop with no value.
  it("follows the app when the prop is given no value", () => {
    appMedia.thumbnails = false;
    mountPreview(media(), { thumbnails: undefined });

    expect(imageSrc()).toBe(`/media/photo.jpg${version}`);
  });

  it("loads the file of a video", () => {
    mountPreview(media({ file: "/media/clip.mp4", mime_type: "video/mp4" }));

    expect(element("img")).toBeUndefined();
    expect(element("video")?.props.src).toBe(`/media/clip.mp4${version}`);
  });
});
