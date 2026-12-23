import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRenderer, h } from "vue";
import type { App, Component, SetupContext } from "vue";
import { createPinia, setActivePinia } from "pinia";
import type { Pinia } from "pinia";

import MapoMediaManager from "../runtime/components/MapoMediaManager.vue";
import { useMediaStore } from "../runtime/stores/media";

// The page size in the page URL: read when the manager mounts, written when
// it changes, left alone with `syncUrl: false` and when the manager unmounts.
const route = vi.hoisted(() => ({ query: {} as Record<string, string> }));
const router = vi.hoisted(() => ({ replace: vi.fn() }));
const crud = vi.hoisted(() => ({ list: vi.fn(), detail: vi.fn() }));

vi.mock("#app", () => ({
  useRuntimeConfig: () => ({ public: {} }),
  useNuxtApp: () => ({}),
  useRoute: () => route,
  useRouter: () => router,
}));
vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("@mapomodule/core/runtime/api/crud", () => ({ useCrud: () => crud }));
vi.mock("@mapomodule/store/runtime/stores/snack", () => ({
  useSnackStore: () => ({ show: vi.fn() }),
}));
vi.mock("@mapomodule/store/runtime/stores/confirm", () => ({
  useConfirmStore: () => ({ ask: vi.fn() }),
}));
vi.mock("@mapomodule/i18n/runtime/composables/useMapoT", () => ({
  useMapoT: () => (key: string) => key,
}));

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

// What each stub got from the manager on its last render, by name.
const received: Record<string, Record<string, unknown>> = {};

const passthrough = (name: string): Component => ({
  name,
  inheritAttrs: false,
  setup(_props: unknown, { slots, attrs }: SetupContext) {
    return () => {
      received[name] = { ...attrs };
      return h("div", null, slots.default?.());
    };
  },
});

const stubs = [
  "MapoMediaFolders",
  "MapoMediaBreadcrumbs",
  "MapoMediaGallery",
  "MapoMediaUploader",
  "MapoMediaEditor",
  "UButton",
  "UInput",
  "UTabs",
];

const settle = () => new Promise((resolve) => setTimeout(resolve));

let app: App<HeadlessNode> | undefined;
let pinia: Pinia;

async function mountManager(props: Record<string, unknown> = {}) {
  app = createApp({ render: () => h(MapoMediaManager as Component, props) });
  app.use(pinia);
  for (const name of stubs) app.component(name, passthrough(name));
  app.mount(headlessNode());
  await settle();
}

beforeEach(() => {
  for (const name of Object.keys(received)) delete received[name];
  pinia = createPinia();
  setActivePinia(pinia);
  route.query = {};
  router.replace.mockReset();
  crud.list.mockReset();
  crud.list.mockResolvedValue({
    media: { items: [], paginator: { page: 1, pages: 1 } },
    folders: [],
    parent_folder: null,
  });
});

afterEach(() => {
  app?.unmount();
  app = undefined;
});

describe("MapoMediaManager page size in the URL", () => {
  it("restores an offered size from the URL", async () => {
    route.query = { page_size: "50" };
    await mountManager();

    expect(useMediaStore().pageSize).toBe(50);
    expect(crud.list).toHaveBeenCalledWith({ page: 1, page_size: 50 });
  });

  it("falls back to the default for a size the library does not offer", async () => {
    route.query = { page_size: "5000" };
    await mountManager();

    expect(crud.list).toHaveBeenCalledWith({ page: 1, page_size: 20 });
  });

  it("writes the size picked, and drops it at the default", async () => {
    route.query = { lang: "it" };
    await mountManager();
    const store = useMediaStore();

    await store.setPageSize(50);
    await settle();
    expect(router.replace).toHaveBeenLastCalledWith({
      query: { lang: "it", page_size: "50" },
    });

    await store.setPageSize(20);
    await settle();
    expect(router.replace).toHaveBeenLastCalledWith({ query: { lang: "it" } });
  });

  it("leaves the URL alone with syncUrl off", async () => {
    route.query = { page_size: "50" };
    await mountManager({ syncUrl: false });
    const store = useMediaStore();
    expect(store.pageSize).toBe(20);

    await store.setPageSize(100);
    await settle();
    expect(router.replace).not.toHaveBeenCalled();
  });

  // `reset()` puts the default back on unmount: the URL of the page the user
  // goes to must not lose its own `page_size` for it.
  it("does not touch the URL when it unmounts", async () => {
    await mountManager();
    const store = useMediaStore();
    await store.setPageSize(50);
    await settle();
    router.replace.mockClear();

    app?.unmount();
    app = undefined;
    await settle();

    expect(store.pageSize).toBe(20);
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("MapoMediaManager thumbnails", () => {
  it("hands `thumbnails` to the gallery and the editor", async () => {
    await mountManager({ thumbnails: false });

    expect(received.MapoMediaGallery?.thumbnails).toBe(false);
    expect(received.MapoMediaEditor?.thumbnails).toBe(false);
  });

  it("leaves the choice to the app without the prop", async () => {
    await mountManager();

    expect(received.MapoMediaGallery).toBeDefined();
    expect(received.MapoMediaGallery?.thumbnails).toBeUndefined();
    expect(received.MapoMediaEditor?.thumbnails).toBeUndefined();
  });
});
