import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed, effectScope, ref } from "vue";
import type { EffectScope } from "vue";
import type {
  AnyFieldDescriptor,
  FieldAnnotations,
} from "@mapomodule/form/types";
import { useMapoAiMagicFill } from "../runtime/composables/useMapoAiMagicFill";
import type { MapoAiMagicFillDetail } from "../runtime/composables/useMapoAiMagicFill";
import type {
  MapoAiMediaLibrary,
  MapoAiMediaLookup,
} from "../runtime/composables/magicFillMedia";
import { useMapoAiStatus } from "../runtime/composables/useMapoAiStatus";

const nuxt = vi.hoisted(() => {
  const state: { app: Record<string, unknown> } = { app: {} };
  return state;
});

vi.mock("nuxt/app", () => ({ useNuxtApp: () => nuxt.app }));

function t(key: string, params: Record<string, unknown> = {}): string {
  const values = Object.entries(params).filter(
    ([, value]) => value !== undefined,
  );
  return values.length
    ? `${key} ${JSON.stringify(Object.fromEntries(values))}`
    : key;
}

const STATUS = {
  contract: 3,
  allowed: true,
  admin: false,
  providers: [{ id: "mock", label: "Mock", models: ["mock"] }],
  default: { provider: "mock", models: { fill: "mock", extract: "mock" } },
  limits: {
    perUserPerMinute: 20,
    maxSourceChars: 10_000,
    maxInstructionsChars: 300,
    maxFileBytes: 100_000,
  },
  readers: [
    { id: "html", label: "HTML", extensions: ["html"], types: ["text/html"] },
    { id: "text", label: "Text", extensions: ["txt"], types: ["text/plain"] },
  ],
  links: true,
  media: true,
  mediaFiles: true,
  mediaFolder: 12,
};

const FIELDS: AnyFieldDescriptor[] = [
  { key: "title", type: "text", label: "Title" },
  { key: "body", type: "editor", label: "Body" },
  { key: "cover", type: "media", label: "Cover", attrs: { mime: "image/*" } },
  { key: "gallery", type: "media-m2m", label: "Gallery" },
  {
    key: "poster",
    type: "enhanced-media",
    label: "Poster",
    attrs: { mime: "image/*" },
  },
  {
    key: "blocks",
    type: "repeater",
    label: "Blocks",
    fields: [
      { key: "title", type: "text" },
      { key: "image", type: "media" },
    ],
  } as AnyFieldDescriptor,
];

const PAGE = "https://museo.example/notte";
const CUPOLA = "https://museo.example/img/cupola.jpg";
const TELESCOPIO = "https://museo.example/img/telescopio.png";
const PROGRAMMA = "https://museo.example/programma.pdf";

/** The page of the museum as `read/link` gives it: two images and a document. */
const LINK_ANSWER = {
  status: "read",
  reader: "html",
  url: PAGE,
  parts: [
    {
      kind: "text",
      text: "La cupola ![La cupola di notte](M1) si apre. Il telescopio ![](M2).",
      name: "museo.example/notte",
    },
  ],
  media: [
    {
      ref: "M1",
      url: CUPOLA,
      kind: "image",
      alt: "La cupola di notte",
      caption: "Foto di A. Rossi",
      part: "museo.example/notte",
      ticket: "t-cupola",
    },
    { ref: "M2", url: TELESCOPIO, kind: "image", ticket: "t-telescopio" },
    { ref: "M3", url: PROGRAMMA, kind: "document", ticket: "t-programma" },
  ],
};

const filledMedia = (value: unknown) => ({
  status: "filled",
  value,
  verified: false,
  quotes: [],
  media: true,
});

/** The answer of run for the page: the references are the call's. */
function answerFor(fields: Record<string, unknown>): Record<string, unknown> {
  return {
    task: "fill",
    status: "answered",
    result: { readable: true, fields, warnings: [] },
    provider: { id: "mock", model: "mock" },
    prompt: 1,
    usage: { inputTokens: 10, outputTokens: 5 },
  };
}

type Route = (options: Record<string, unknown>) => unknown;

/** A file of the gateway, as `$mapoFetch.raw` gives one. */
function fileAnswer(name: string, type: string, cleaned = "") {
  return {
    _data: new Blob([`bytes of ${name}`], { type }),
    headers: new Headers({
      "content-type": type,
      "content-disposition": `attachment; filename="${name}"`,
      "x-mapo-ai-media-cleaned": cleaned,
    }),
  };
}

function outcomeAnswer(outcome: Record<string, unknown>) {
  return {
    _data: new Blob([JSON.stringify(outcome)], { type: "application/json" }),
    headers: new Headers({ "content-type": "application/json" }),
  };
}

/** The gateway: JSON routes, and the routes of media through `raw`. */
function gateway(routes: Record<string, Route>, files: Record<string, Route>) {
  const calls: Array<{ path: string; options: Record<string, unknown> }> = [];
  const fetch = vi.fn(
    async (path: string, options: Record<string, unknown>) => {
      calls.push({ path, options });
      const route = routes[path];
      if (!route) throw new Error(`No route ${path}`);
      return route(options);
    },
  );
  const raw = vi.fn(async (path: string, options: Record<string, unknown>) => {
    calls.push({ path, options });
    const route = files[path];
    if (!route) throw new Error(`No file route ${path}`);
    return route(options);
  });
  nuxt.app = { $mapoFetch: Object.assign(fetch, { raw }), $i18n: { t } };
  return calls;
}

/** The media `media` gives, by ticket: the document is refused. */
const MEDIA_ROUTE: Route = (options) => {
  const ticket = (options.body as { ticket: string }).ticket;
  if (ticket === "t-cupola")
    return fileAnswer("cupola.jpg", "image/jpeg", "exif");
  if (ticket === "t-telescopio")
    return fileAnswer("telescopio.png", "image/png");
  return outcomeAnswer({ status: "refused", reason: "pdf-active" });
};

/** A library of the app, in memory. */
function libraryOf(
  options: {
    canAdd?: boolean;
    canDelete?: boolean;
    found?: unknown[];
    confirm?: boolean;
  } = {},
) {
  let next = 100;
  const library = {
    canAdd: () => options.canAdd ?? true,
    canDelete: () => options.canDelete ?? true,
    find: vi.fn(
      async (_search: string, _mime?: string | null): Promise<unknown[]> =>
        options.found ?? [],
    ),
    upload: vi.fn(
      async (payload: {
        file: File;
        title?: string;
        alt_text?: string;
        description?: string;
        folder?: number | null;
      }) => ({
        id: next++,
        file: `https://cdn.example/media/${payload.file.name}`,
        title: payload.title,
        alt_text: payload.alt_text,
        description: payload.description,
        mime_type: payload.file.type,
      }),
    ),
    remove: vi.fn(async (ids: number[]) =>
      ids.map((id) => ({ id, removed: true })),
    ),
    confirm: vi.fn(
      async (_asked: { title: string; message: string }) =>
        options.confirm ?? true,
    ),
  } satisfies MapoAiMediaLibrary;
  return library;
}

/** A library that reads media by id too, as uikit's `getMedia()`: `read` answers for each id. */
function readingLibraryOf(
  read: (id: number) => Omit<MapoAiMediaLookup, "id">,
  options: Parameters<typeof libraryOf>[0] = {},
) {
  return {
    ...libraryOf(options),
    get: vi.fn(async (ids: number[]) =>
      ids.map((id): MapoAiMediaLookup => ({ id, ...read(id) })),
    ),
  } satisfies MapoAiMediaLibrary;
}

/** A medium as the library's detail gives it, from what the session uploaded. */
const uploadedCupola = (extra: Record<string, unknown> = {}) => ({
  id: 100,
  file: "https://cdn.example/media/cupola.jpg",
  title: "Foto di A. Rossi",
  alt_text: "La cupola di notte",
  mime_type: "image/jpeg",
  links: [],
  ...extra,
});

function detail(extra: Partial<MapoAiMagicFillDetail> = {}) {
  return {
    model: ref<Record<string, unknown>>({}),
    fields: computed(() => FIELDS),
    sidebarFields: computed((): AnyFieldDescriptor[] => []),
    annotations: ref<FieldAnnotations>({}),
    metadata: vi.fn(
      async (): Promise<Record<string, unknown> | undefined> => undefined,
    ),
    isNew: computed(() => true),
    currentLang: ref(""),
    readonly: ref(false),
    isBusy: ref(false),
    modelName: computed(() => "Event"),
    permissionModel: computed(() => "event" as string | undefined),
    ...extra,
  } satisfies MapoAiMagicFillDetail;
}

const scopes: EffectScope[] = [];

function mounted<T extends MapoAiMagicFillDetail>(
  form: T,
  library?: MapoAiMediaLibrary,
) {
  const scope = effectScope();
  scopes.push(scope);
  return scope.run(() => useMapoAiMagicFill(form, library ? { library } : {}))!;
}

const flush = async () => {
  for (let round = 0; round < 6; round += 1) {
    await new Promise((resolve) => setTimeout(resolve));
  }
};

/** Reads the museum's page, asks the AI, and lets the media be prepared. */
async function extracted(
  fields: Record<string, unknown>,
  library?: MapoAiMediaLibrary,
  form = detail(),
  texts: Record<string, Record<string, string>> = {},
) {
  // The page's media, with other texts where a test asks for them.
  const answer = {
    ...LINK_ANSWER,
    media: LINK_ANSWER.media.map((one) => ({ ...one, ...texts[one.ref] })),
  };
  const calls = gateway(
    {
      "/_mapo/ai/status": () => STATUS,
      "/_mapo/ai/read/link": () => answer,
      "/_mapo/ai/run": () => answerFor(fields),
    },
    { "/_mapo/ai/media": MEDIA_ROUTE },
  );
  const magic = mounted(form, library);
  await useMapoAiStatus().refresh();
  magic.attachLink(PAGE);
  await flush();
  await magic.extract();
  await flush();
  return { magic, calls, form };
}

beforeEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  nuxt.app = {};
});

describe("Magic Fill — the media of the sources in the call", () => {
  it("names each medium once under the references of the call, never its address or its ticket", async () => {
    const calls = gateway(
      {
        "/_mapo/ai/status": () => STATUS,
        "/_mapo/ai/read/link": () => LINK_ANSWER,
        // The pasted text, read as a text file: its address of a photo.
        "/_mapo/ai/read": () => ({
          status: "read",
          reader: "text",
          parts: [{ kind: "text", text: "x", name: "text.txt" }],
          media: [
            {
              ref: "M1",
              url: "https://altro.example/foto.webp",
              kind: "image",
              ticket: "t-foto",
            },
            { ref: "M2", url: CUPOLA, kind: "image", ticket: "t-c" },
          ],
        }),
        "/_mapo/ai/run": () => answerFor({}),
      },
      {},
    );
    const magic = mounted(detail(), libraryOf());
    await useMapoAiStatus().refresh();
    magic.text.value = "Foto: https://altro.example/foto.webp";
    magic.attachLink(PAGE);
    await flush();

    await magic.extract();

    const run = calls.find((call) => call.path === "/_mapo/ai/run");
    const body = run?.options.body as Record<string, unknown>;
    expect(body.media).toEqual([
      { ref: "M1", kind: "image", name: "foto.webp" },
      // Named first by the pasted text, which has no part: the page adds
      // the texts the text does not give.
      {
        ref: "M2",
        kind: "image",
        alt: "La cupola di notte",
        caption: "Foto di A. Rossi",
        name: "cupola.jpg",
      },
      { ref: "M3", kind: "image", name: "telescopio.png" },
      { ref: "M4", kind: "document", name: "programma.pdf" },
    ]);
    expect(body.parts).toEqual([
      { kind: "text", text: "Foto: https://altro.example/foto.webp" },
      {
        kind: "text",
        text: "La cupola ![La cupola di notte](M2) si apre. Il telescopio ![](M3).",
        name: "museo.example/notte",
      },
    ]);
    expect(JSON.stringify(body)).not.toContain("t-c");
  });
});

describe("Magic Fill — after the answer", () => {
  it("uses a medium the library has from the same address, without fetching it", async () => {
    const inLibrary = {
      id: 5,
      file: "https://cdn.example/media/cupola.jpg",
      title: "La cupola",
      description: `Foto.\nSource: ${CUPOLA}`,
    };
    const library = libraryOf({
      found: [
        { ...inLibrary, id: 4, description: "Source: https://x" },
        inLibrary,
      ],
    });

    const { magic, calls } = await extracted(
      { cover: filledMedia("M1") },
      library,
    );

    expect(library.find).toHaveBeenCalledWith("cupola.jpg", "image/*");
    expect(magic.media.of("cover")).toMatchObject([
      { ref: "M1", status: "in-library", item: { id: 5 } },
    ]);
    expect(calls.some((call) => call.path === "/_mapo/ai/media")).toBe(false);
  });

  it("fetches the others through the gateway, checked and cleaned, and shows a refusal before the choice", async () => {
    const { magic } = await extracted(
      { gallery: filledMedia(["M1", "M2", "M3"]) },
      libraryOf(),
    );

    expect(
      magic.media.of("gallery").map(({ ref, status, reason, cleaned }) => ({
        ref,
        status,
        ...(reason ? { reason } : {}),
        ...(cleaned?.length ? { cleaned } : {}),
      })),
    ).toEqual([
      { ref: "M1", status: "ready", cleaned: ["exif"] },
      { ref: "M2", status: "ready" },
      { ref: "M3", status: "refused", reason: "pdf-active" },
    ]);
    // A refused medium is never ticked; the others are, for a list.
    expect(magic.media.isTicked("gallery", "M1")).toBe(true);
    expect(magic.media.isTicked("gallery", "M3")).toBe(false);
  });

  it("ticks a medium for an empty field once it passed, and never one that would replace a medium or that the user cannot upload", async () => {
    const empty = await extracted({ cover: filledMedia("M1") }, libraryOf());
    const held = await extracted(
      { cover: filledMedia("M1") },
      libraryOf(),
      detail({
        model: ref<Record<string, unknown>>({
          cover: { id: 1, file: "https://cdn.example/old.jpg" },
        }),
      }),
    );
    const readonlyLibrary = await extracted(
      { cover: filledMedia("M1") },
      libraryOf({ canAdd: false }),
    );

    expect(empty.magic.isSelected("cover")).toBe(true);
    expect(held.magic.isSelected("cover")).toBe(false);
    expect(readonlyLibrary.magic.isSelected("cover")).toBe(false);
  });
});

describe("Magic Fill — applying media", () => {
  it("asks once, uploads each medium once with the source's words, into the folder, and puts the library's media in the fields", async () => {
    const library = libraryOf();
    const { magic, form } = await extracted(
      {
        cover: filledMedia("M1"),
        gallery: filledMedia(["M1", "M2"]),
        poster: filledMedia("M2"),
      },
      library,
    );

    magic.applySelected();
    await flush();

    expect(library.confirm).toHaveBeenCalledTimes(1);
    expect(library.confirm.mock.calls[0]?.[0].message).toContain(
      "cupola.jpg, telescopio.png",
    );
    expect(library.upload.mock.calls.map(([payload]) => payload)).toEqual([
      {
        file: expect.any(File),
        title: "Foto di A. Rossi",
        alt_text: "La cupola di notte",
        description: `Source: ${CUPOLA}`,
        folder: 12,
      },
      {
        file: expect.any(File),
        title: "telescopio",
        alt_text: "",
        description: `Source: ${TELESCOPIO}`,
        folder: 12,
      },
    ]);
    const cupola = { id: 100, file: "https://cdn.example/media/cupola.jpg" };
    const telescopio = {
      id: 101,
      file: "https://cdn.example/media/telescopio.png",
    };
    expect(form.model.value.cover).toMatchObject(cupola);
    expect(form.model.value.gallery).toMatchObject([cupola, telescopio]);
    expect(form.model.value.poster).toMatchObject({
      media: telescopio,
      alt: "",
      caption: "",
    });
  });

  it("keeps the texts it uploads within what a library keeps", async () => {
    const library = libraryOf();
    const long = "La cupola dell'osservatorio vista dal cortile ".repeat(6);
    const { magic } = await extracted(
      { cover: filledMedia("M1") },
      library,
      detail(),
      { M1: { caption: long, alt: long } },
    );

    magic.applySelected();
    await flush();

    const [[payload]] = library.upload.mock.calls;
    expect(payload?.title?.length).toBeLessThanOrEqual(200);
    expect(payload?.alt_text?.length).toBeLessThanOrEqual(200);
  });

  it("uploads nothing and writes nothing when the operator does not confirm", async () => {
    const library = libraryOf({ confirm: false });
    const { magic, form } = await extracted(
      { cover: filledMedia("M1") },
      library,
    );

    magic.applySelected();
    await flush();

    expect(library.upload).not.toHaveBeenCalled();
    expect(form.model.value.cover).toBeUndefined();
  });

  it("puts the media of rich text where the source shows them, an image of the library or a link, and none without images", async () => {
    const html =
      '<p>La cupola <img data-mapo-ai-media="M1" alt="La cupola"> e il <img data-mapo-ai-media="M3" alt="programma">.</p>';
    const rich = {
      status: "filled",
      value: html,
      verified: true,
      quotes: [{ quote: "La cupola", where: "", found: true }],
      media: true,
    };
    const library = libraryOf({
      found: [
        {
          id: 9,
          file: "/media/programma.pdf",
          title: "Programma",
          description: `Source: ${PROGRAMMA}`,
        },
      ],
    });
    const { magic, form } = await extracted({ body: rich }, library);
    const without = await extracted({ body: rich }, libraryOf());

    magic.applySelected();
    await flush();
    without.magic.media.applyWithout("body");

    // The document is the library's, the image goes up.
    expect(form.model.value.body).toBe(
      '<p>La cupola <img src="https://cdn.example/media/cupola.jpg" alt="La cupola di notte"> e il <a href="/media/programma.pdf">Programma</a>.</p>',
    );
    expect(without.form.model.value.body).toBe("<p>La cupola  e il .</p>");
  });

  it("uploads the media of a list's items with them", async () => {
    const library = libraryOf();
    const blocks = {
      status: "filled",
      value: [{ title: "Il telescopio", image: "M2" }],
      verified: false,
      quotes: [],
      items: [
        {
          fields: {
            title: {
              status: "filled",
              value: "Il telescopio",
              verified: true,
              quotes: [],
            },
            image: filledMedia("M2"),
          },
          verified: true,
        },
      ],
    };
    const { magic, form } = await extracted({ blocks }, library);

    expect(magic.media.ofItem("blocks", 0)).toMatchObject([
      { ref: "M2", status: "ready" },
    ]);
    // The item's label names it by its words, never by the reference of
    // its medium, which its thumbnail shows.
    const [item] =
      magic.summary.value?.toFill.find((one) => one.key === "blocks")?.list ??
      [];
    expect(item && magic.itemLabelOf("blocks", item)).toBe("Il telescopio");
    magic.applySelected();
    await flush();

    expect(library.upload).toHaveBeenCalledTimes(1);
    expect(form.model.value.blocks).toMatchObject([
      {
        title: "Il telescopio",
        image: { id: 100, file: "https://cdn.example/media/telescopio.png" },
      },
    ]);
  });
});

describe("Magic Fill — the cleaning", () => {
  it("offers on Undo all to delete the media it uploaded, and deletes the ticked ones", async () => {
    const library = libraryOf();
    const { magic } = await extracted({ cover: filledMedia("M1") }, library);
    magic.applySelected();
    await flush();

    magic.undoAll();

    expect(magic.media.cleanup.value).toMatchObject({
      media: [{ id: 100, title: "Foto di A. Rossi", url: CUPOLA }],
      ticked: [100],
      canDelete: true,
    });
    await magic.media.removeCleanup();
    expect(library.remove).toHaveBeenCalledWith([100]);
    expect(magic.media.cleanup.value).toBeUndefined();
  });

  it("offers no medium a rich text the operator kept shows, by its address", async () => {
    const rich = {
      status: "filled",
      value: '<p>La cupola <img data-mapo-ai-media="M1" alt="La cupola"></p>',
      verified: true,
      quotes: [{ quote: "La cupola", where: "", found: true }],
      media: true,
    };
    const library = libraryOf();
    const kept = await extracted({ body: rich }, library);
    kept.magic.applySelected();
    await flush();
    expect(String(kept.form.model.value.body)).toContain(
      "https://cdn.example/media/cupola.jpg",
    );

    // The operator keeps the text: Undo all leaves it, and its image is in use.
    kept.magic.fill.keep("body");
    kept.magic.undoAll();
    expect(kept.form.model.value.body).toContain("cupola.jpg");
    expect(kept.magic.media.cleanup.value).toBeUndefined();

    // A text Undo all takes back leaves its image unused: it is offered.
    const undone = await extracted({ body: rich }, libraryOf());
    undone.magic.applySelected();
    await flush();
    undone.magic.undoAll();
    expect(undone.magic.media.cleanup.value).toMatchObject({
      media: [{ id: 100 }],
    });
  });

  it("says that the media stay when the user cannot delete media, and offers none the record uses", async () => {
    const library = libraryOf({ canDelete: false });
    const { magic, form } = await extracted(
      { cover: filledMedia("M1") },
      library,
    );
    magic.applySelected();
    await flush();
    const cover = form.model.value.cover;

    magic.fill.keep("cover");
    magic.undoAll();
    expect(magic.media.cleanup.value).toBeUndefined();
    expect(form.model.value.cover).toBe(cover);

    magic.media.keepCleanup();
    const other = await extracted({ cover: filledMedia("M1") }, library);
    other.magic.applySelected();
    await flush();
    other.magic.undoAll();
    expect(other.magic.media.cleanup.value).toMatchObject({ canDelete: false });
  });

  it("offers the media of a discarded draft's session", async () => {
    let part:
      | {
          save: () => unknown;
          restore: (data: unknown) => void;
          discard?: (data: unknown) => void;
        }
      | undefined;
    const draft = {
      part: vi.fn((_key: string, given: NonNullable<typeof part>) => {
        part = given;
        return () => undefined;
      }),
      touch: vi.fn(),
    };
    const library = libraryOf();
    const magicForm = detail({ draft });
    const { magic } = await extracted(
      { cover: filledMedia("M1") },
      library,
      magicForm,
    );
    magic.applySelected();
    await flush();
    const saved = part?.save();
    // The draft is discarded on a page loaded again: the record's values
    // are the backend's, without what the session wrote.
    magicForm.model.value = {};

    part?.discard?.(saved);

    const kept = saved as {
      format: number;
      media: { rounds: Record<string, unknown[]>; uploaded: unknown[] };
    };
    expect(kept.format).toBe(4);
    expect(kept.media.rounds["1"]).toHaveLength(3);
    expect(kept.media.rounds["1"]?.[0]).toMatchObject({
      ref: "M1",
      url: CUPOLA,
      ticket: "t-cupola",
    });
    expect(kept.media.uploaded).toMatchObject([
      { id: 100, url: CUPOLA, saved: false },
    ]);
    expect(magic.media.cleanup.value?.media).toMatchObject([{ id: 100 }]);
  });

  /** Uploads the cupola, keeps the session in a draft, and discards it on a page loaded again. */
  async function discardedWith(
    library: MapoAiMediaLibrary,
    tamper: (saved: {
      media: { uploaded: Record<string, unknown>[] };
    }) => void = () => undefined,
  ) {
    let part:
      | {
          save: () => unknown;
          restore: (data: unknown) => void;
          discard?: (data: unknown) => void;
        }
      | undefined;
    const draft = {
      part: vi.fn((_key: string, given: NonNullable<typeof part>) => {
        part = given;
        return () => undefined;
      }),
      touch: vi.fn(),
    };
    const form = detail({ draft });
    const { magic } = await extracted(
      { cover: filledMedia("M1") },
      library,
      form,
    );
    magic.applySelected();
    await flush();
    const saved = structuredClone(part?.save()) as {
      media: { uploaded: Record<string, unknown>[] };
    };
    tamper(saved);
    form.model.value = {};
    part?.discard?.(saved);
    await flush();
    return magic;
  }

  it("reads the media of a discarded draft again, and offers only those the library has, with their file, that no record uses", async () => {
    const offered = readingLibraryOf(() => ({ media: uploadedCupola() }));
    const gone = readingLibraryOf(() => ({ missing: true }));
    const linked = readingLibraryOf(() => ({
      media: uploadedCupola({
        links: [{ model: "event", id: 7, label: "La notte" }],
      }),
    }));
    const unreadable = readingLibraryOf(() => ({ error: "502 Bad Gateway" }));

    const first = await discardedWith(offered);
    const second = await discardedWith(gone);
    const third = await discardedWith(linked);
    const fourth = await discardedWith(unreadable);

    expect(offered.get).toHaveBeenCalledWith([100]);
    expect(first.media.cleanup.value?.media).toMatchObject([{ id: 100 }]);
    // Another session saved it with its record, or someone deleted it:
    // nothing to offer, and nothing deleted.
    expect(second.media.cleanup.value).toBeUndefined();
    expect(third.media.cleanup.value).toBeUndefined();
    // What cannot be checked is never offered for deletion.
    expect(fourth.media.cleanup.value).toBeUndefined();
  });

  it("never offers a medium a draft names by another medium's id", async () => {
    // The draft says the session uploaded medium 5, which is another file.
    const library = readingLibraryOf((id) => ({
      media:
        id === 5
          ? {
              id: 5,
              file: "https://cdn.example/media/contratto.pdf",
              links: [],
            }
          : uploadedCupola(),
    }));

    const magic = await discardedWith(library, (saved) => {
      const [upload] = saved.media.uploaded;
      if (upload) upload.id = 5;
    });

    expect(library.get).toHaveBeenCalledWith([5]);
    expect(magic.media.cleanup.value).toBeUndefined();
  });

  it("knows its upload when the library writes the file relative or signed", async () => {
    const signed = readingLibraryOf(() => ({
      media: uploadedCupola({
        file: "https://cdn.example/media/cupola.jpg?X-Amz-Expires=300&X-Amz-Signature=abc",
      }),
    }));
    const relative = readingLibraryOf(() => ({
      media: uploadedCupola({ file: "/media/cupola.jpg" }),
    }));

    const first = await discardedWith(signed);
    const second = await discardedWith(relative);

    expect(first.media.cleanup.value?.media).toMatchObject([{ id: 100 }]);
    expect(second.media.cleanup.value?.media).toMatchObject([{ id: 100 }]);
  });

  /** A library that reads media by id only when the test lets it answer. */
  function waitingLibrary() {
    const answers: Array<() => void> = [];
    const library = {
      ...libraryOf(),
      get: vi.fn(
        (ids: number[]) =>
          new Promise<MapoAiMediaLookup[]>((resolve) => {
            answers.push(() =>
              resolve(ids.map((id) => ({ id, media: uploadedCupola({ id }) }))),
            );
          }),
      ),
    } satisfies MapoAiMediaLibrary;
    return { library, answers };
  }

  it("offers nothing once Magic Fill goes away while the library answers", async () => {
    const { library, answers } = waitingLibrary();
    const { magic } = await extracted({ cover: filledMedia("M1") }, library);
    magic.applySelected();
    await flush();
    magic.undoAll();
    await flush();
    expect(library.get).toHaveBeenCalledWith([100]);

    // The page goes away before the library answers.
    for (const scope of scopes.splice(0)) scope.stop();
    await flush();
    for (const answer of answers.splice(0)) answer();
    await flush();

    expect(magic.media.cleanup.value).toBeUndefined();
  });

  it("keeps the newer offer when an older one answers after it", async () => {
    const { library, answers } = waitingLibrary();
    const { magic } = await extracted({ cover: filledMedia("M1") }, library);
    magic.applySelected();
    await flush();
    magic.undoAll();
    await flush();
    // A second session, undone before the library answers the first.
    await magic.extract();
    await flush();
    magic.applySelected();
    await flush();
    magic.undoAll();
    await flush();
    expect(library.get.mock.calls).toEqual([[[100]], [[101]]]);

    const [older, newer] = answers.splice(0);
    newer?.();
    await flush();
    older?.();
    await flush();

    expect(magic.media.cleanup.value?.media).toMatchObject([{ id: 101 }]);
  });
});

describe("Magic Fill — the operator's media files", () => {
  it("makes a medium the operator attaches a candidate of the call, checked and cleaned, and uploads the cleaned file", async () => {
    const calls = gateway(
      {
        "/_mapo/ai/status": () => STATUS,
        "/_mapo/ai/read": () => ({ status: "unsupported" }),
        "/_mapo/ai/run": () => answerFor({ cover: filledMedia("M1") }),
      },
      {
        "/_mapo/ai/media/check": () =>
          fileAnswer("locandina.jpg", "image/jpeg", "exif,xmp"),
      },
    );
    const library = libraryOf();
    const form = detail();
    const magic = mounted(form, library);
    await useMapoAiStatus().refresh();
    magic.text.value = "La locandina della serata.";

    magic.attach([new File(["raw"], "locandina.jpg", { type: "image/jpeg" })]);
    await flush();
    await magic.extract();
    await flush();

    expect(magic.files.value).toMatchObject([
      { name: "locandina.jpg", state: "media", kind: "image" },
    ]);
    const run = calls.find((call) => call.path === "/_mapo/ai/run");
    expect((run?.options.body as Record<string, unknown>).media).toEqual([
      { ref: "M1", kind: "image", name: "locandina.jpg" },
    ]);
    expect(magic.media.of("cover")).toMatchObject([
      { ref: "M1", status: "ready", cleaned: ["exif", "xmp"] },
    ]);
    magic.applySelected();
    await flush();
    const [[payload]] = library.upload.mock.calls as unknown as [
      [{ file: File; description?: string }],
    ];
    expect(await payload.file.text()).toBe("bytes of locandina.jpg");
    expect(payload.description).toBeUndefined();
  });

  it("says why the checks refused a file", async () => {
    gateway(
      {
        "/_mapo/ai/status": () => STATUS,
        "/_mapo/ai/read": () => ({ status: "unsupported" }),
      },
      {
        "/_mapo/ai/media/check": () =>
          outcomeAnswer({ status: "refused", reason: "not-image" }),
      },
    );
    const magic = mounted(detail(), libraryOf());
    await useMapoAiStatus().refresh();

    magic.attach([new File(["<html>"], "foto.jpg", { type: "image/jpeg" })]);
    await flush();

    expect(magic.files.value).toMatchObject([
      { state: "refused", reason: "not-image" },
    ]);
  });
});

describe("Magic Fill — the marks and the draft", () => {
  it("names the medium on its field's mark, and applies it through the library", async () => {
    const library = libraryOf();
    const { magic, form } = await extracted(
      { cover: filledMedia("M1") },
      library,
    );

    const mark = form.annotations.value.cover;
    expect(mark?.description).toContain("cupola.jpg");
    expect(mark?.description).toContain("mapo.ai.fill.mediumPicked");
    expect(mark?.description).not.toContain("mapo.ai.fill.notProven");
    const labels = mark?.actions?.map((action) => action.label) ?? [];
    expect(labels).toContain("mapo.apply");
    expect(labels).toContain(
      'mapo.ai.magicFill.media.downloadOne {"name":"cupola.jpg"}',
    );
    mark?.actions?.find((action) => action.label === "mapo.apply")?.onClick();
    await flush();

    expect(library.confirm).toHaveBeenCalledTimes(1);
    expect(form.model.value.cover).toMatchObject({ id: 100 });
    expect(magic.fill.fields.value[0]).toMatchObject({ applied: true });
  });

  it("never writes a value that names media by itself", async () => {
    const rich = {
      status: "filled",
      value: '<p>La cupola <img data-mapo-ai-media="M1" alt="x"></p>',
      verified: true,
      quotes: [{ quote: "La cupola", where: "", found: true }],
      media: true,
    };

    const { form } = await extracted({ body: rich }, libraryOf());

    expect(form.model.value.body).toBeUndefined();
    expect(form.annotations.value.body).toBeDefined();
  });

  it("takes the media of a session back from a draft, and prepares them again", async () => {
    let part:
      | { save: () => unknown; restore: (data: unknown) => void }
      | undefined;
    const draft = {
      part: vi.fn((_key: string, given: NonNullable<typeof part>) => {
        part = given;
        return () => undefined;
      }),
      touch: vi.fn(),
    };
    const first = await extracted(
      { cover: filledMedia("M1") },
      libraryOf(),
      detail({ draft }),
    );
    const saved = part?.save();
    first.magic.fill.close();

    part?.restore(saved);
    await flush();

    expect(first.magic.media.of("cover")).toMatchObject([
      { ref: "M1", status: "ready", source: { url: CUPOLA } },
    ]);
  });
});

describe("Magic Fill — media that failed, calls cancelled, Apply twice", () => {
  it("fetches a medium that failed or expired again when the source, read again, gives a new ticket, and never one the checks refused", async () => {
    let reads = 0;
    const fetched: string[] = [];
    gateway(
      {
        "/_mapo/ai/status": () => STATUS,
        "/_mapo/ai/read/link": () => {
          reads += 1;
          return {
            ...LINK_ANSWER,
            media: LINK_ANSWER.media.map((one) => ({
              ...one,
              ticket: `${one.ticket}-${reads}`,
            })),
          };
        },
        "/_mapo/ai/run": () =>
          answerFor({ gallery: filledMedia(["M1", "M2", "M3"]) }),
      },
      {
        "/_mapo/ai/media": (options) => {
          const ticket = (options.body as { ticket: string }).ticket;
          fetched.push(ticket);
          if (ticket === "t-cupola-1") {
            return outcomeAnswer({ status: "expired" });
          }
          if (ticket === "t-telescopio-1") throw new Error("Network down");
          if (ticket.startsWith("t-cupola")) {
            return fileAnswer("cupola.jpg", "image/jpeg");
          }
          if (ticket.startsWith("t-telescopio")) {
            return fileAnswer("telescopio.png", "image/png");
          }
          return outcomeAnswer({ status: "refused", reason: "pdf-active" });
        },
      },
    );
    const magic = mounted(detail(), libraryOf());
    await useMapoAiStatus().refresh();
    magic.attachLink(PAGE);
    await flush();
    await magic.extract();
    await flush();
    const statuses = () =>
      magic.media.of("gallery").map((medium) => medium.status);
    expect(statuses()).toEqual(["expired", "failed", "refused"]);

    // Extract again, the page not read again: the same tickets, no fetch.
    await magic.extract();
    await flush();
    expect(fetched).toHaveLength(3);

    // The page read again gives new tickets: the answer names the same
    // references, and the media that failed are fetched with them.
    const [link] = magic.links.value;
    if (link) magic.detachLink(link.id);
    magic.attachLink(PAGE);
    await flush();
    await magic.extract();
    await flush();

    expect(statuses()).toEqual(["ready", "ready", "refused"]);
    expect(fetched).toEqual([
      "t-cupola-1",
      "t-telescopio-1",
      "t-programma-1",
      "t-cupola-2",
      "t-telescopio-2",
    ]);
  });

  it("leaves no medium of a call cancelled before its answer to the next call's answer", async () => {
    const answers: Array<(value: unknown) => void> = [];
    const runs: unknown[] = [];
    gateway(
      {
        "/_mapo/ai/status": () => STATUS,
        "/_mapo/ai/read/link": () => LINK_ANSWER,
        "/_mapo/ai/run": () => {
          runs.push(1);
          // The first call's answer comes after the cancel; the second's at once.
          return runs.length === 1
            ? new Promise((resolve) => answers.push(resolve))
            : answerFor({ cover: filledMedia("M1") });
        },
      },
      { "/_mapo/ai/media": MEDIA_ROUTE },
    );
    const magic = mounted(detail(), libraryOf());
    await useMapoAiStatus().refresh();
    magic.attachLink(PAGE);
    await flush();
    const first = magic.extract();
    await flush();
    magic.cancel();
    answers[0]?.(answerFor({ cover: filledMedia("M1") }));
    await first;

    // The second call sends no media: its M1 names none of the page's.
    const [link] = magic.links.value;
    if (link) magic.detachLink(link.id);
    magic.text.value = "La cupola si apre alle nove.";
    await magic.extract();
    await flush();

    expect(magic.fill.fields.value.map((field) => field.path)).toEqual([
      "cover",
    ]);
    expect(magic.media.of("cover")).toEqual([]);
  });

  it("uploads a medium once when Apply is pressed twice before the confirmation", async () => {
    const library = libraryOf();
    const { magic, form } = await extracted(
      { cover: filledMedia("M1") },
      library,
    );

    magic.applySelected();
    magic.applySelected();
    await flush();

    expect(library.confirm).toHaveBeenCalledTimes(1);
    expect(library.upload).toHaveBeenCalledTimes(1);
    expect(form.model.value.cover).toMatchObject({ id: 100 });
  });
});

describe("Magic Fill — a medium reused by its bytes", () => {
  /** The cupola and the telescope as the same bytes, under two addresses. */
  const SAME_BYTES: Route = () => fileAnswer("foto.jpg", "image/jpeg");

  async function reusing(
    library: MapoAiMediaLibrary,
    form = detail(),
  ): Promise<{ magic: ReturnType<typeof mounted>; form: typeof form }> {
    gateway(
      {
        "/_mapo/ai/status": () => STATUS,
        "/_mapo/ai/read/link": () => LINK_ANSWER,
        "/_mapo/ai/run": () =>
          answerFor({ cover: filledMedia("M1"), poster: filledMedia("M2") }),
      },
      { "/_mapo/ai/media": SAME_BYTES },
    );
    const magic = mounted(form, library);
    await useMapoAiStatus().refresh();
    magic.attachLink(PAGE);
    await flush();
    await magic.extract();
    await flush();
    return { magic, form };
  }

  it("puts in the medium the library gave for the upload, its type and alternative text with it", async () => {
    const library = libraryOf();
    const { magic, form } = await reusing(library);

    magic.fill.apply("cover");
    await flush();
    magic.fill.apply("poster");
    await flush();

    expect(library.upload).toHaveBeenCalledTimes(1);
    expect(form.model.value.poster).toMatchObject({
      media: {
        id: 100,
        file: "https://cdn.example/media/foto.jpg",
        mime_type: "image/jpeg",
        alt_text: "La cupola di notte",
      },
    });
  });

  it("reads it whole from the library after a reload, and uploads it again when the library no longer has it", async () => {
    let part:
      | { save: () => unknown; restore: (data: unknown) => void }
      | undefined;
    const draft = {
      part: vi.fn((_key: string, given: NonNullable<typeof part>) => {
        part = given;
        return () => undefined;
      }),
      touch: vi.fn(),
    };
    const whole = {
      id: 100,
      file: "https://cdn.example/media/foto.jpg",
      title: "Foto di A. Rossi",
      alt_text: "La cupola di notte",
      mime_type: "image/jpeg",
      links: [],
    };
    const kept = readingLibraryOf(() => ({ media: whole }));
    const deleted = readingLibraryOf(() => ({ missing: true }));

    for (const library of [kept, deleted]) {
      const { magic } = await reusing(library, detail({ draft }));
      magic.fill.apply("cover");
      await flush();
      // The page is loaded again: the session comes back from the draft.
      const saved = part?.save();
      magic.fill.close();
      part?.restore(saved);
      await flush();
      magic.fill.apply("poster");
      await flush();
    }

    expect(kept.get).toHaveBeenCalledWith([100]);
    expect(kept.upload).toHaveBeenCalledTimes(1);
    expect(deleted.upload).toHaveBeenCalledTimes(2);
  });

  it("uploads it again after a reload when its id names another file, and reads it whole when the file is written another way", async () => {
    let part:
      | { save: () => unknown; restore: (data: unknown) => void }
      | undefined;
    const draft = {
      part: vi.fn((_key: string, given: NonNullable<typeof part>) => {
        part = given;
        return () => undefined;
      }),
      touch: vi.fn(),
    };
    const whole = {
      id: 100,
      file: "https://cdn.example/media/foto.jpg",
      title: "Foto di A. Rossi",
      alt_text: "La cupola di notte",
      mime_type: "image/jpeg",
      links: [],
    };
    const another = readingLibraryOf(() => ({
      media: {
        ...whole,
        file: "https://cdn.example/media/contratto.pdf",
        mime_type: "application/pdf",
      },
    }));
    const signed = readingLibraryOf(() => ({
      media: { ...whole, file: `${whole.file}?X-Amz-Signature=abc` },
    }));
    const relative = readingLibraryOf(() => ({
      media: { ...whole, file: "/media/foto.jpg" },
    }));
    const posters = new Map<MapoAiMediaLibrary, unknown>();

    for (const library of [another, signed, relative]) {
      const { magic, form } = await reusing(library, detail({ draft }));
      magic.fill.apply("cover");
      await flush();
      // The page is loaded again: the session comes back from the draft.
      const saved = part?.save();
      magic.fill.close();
      part?.restore(saved);
      await flush();
      magic.fill.apply("poster");
      await flush();
      posters.set(library, form.model.value.poster);
    }

    // The draft's id names another medium now: it never reaches the record.
    expect(another.upload).toHaveBeenCalledTimes(2);
    expect(posters.get(another)).toMatchObject({ media: { id: 101 } });
    for (const library of [signed, relative]) {
      expect(library.upload).toHaveBeenCalledTimes(1);
      expect(posters.get(library)).toMatchObject({
        media: { id: 100, mime_type: "image/jpeg" },
      });
    }
  });
});

describe("Magic Fill — values that name media where the form cannot take them", () => {
  it("never writes a value with media into a field the form no longer shows as a media field", async () => {
    const fields = ref<AnyFieldDescriptor[]>(FIELDS);
    const form = detail({ fields: computed(() => fields.value) });
    const { magic } = await extracted(
      { cover: filledMedia("M1") },
      libraryOf(),
      form,
    );

    // The form now shows the cover as a text: the AI's reference would go in.
    fields.value = FIELDS.map((field) =>
      field.key === "cover" ? { key: "cover", type: "text" } : field,
    ) as AnyFieldDescriptor[];
    magic.fill.apply("cover");
    await flush();

    expect(form.model.value.cover).toBeUndefined();
  });

  it("reads a placeholder written in a plain text as that text, never as a medium", async () => {
    const placeholder = '<img data-mapo-ai-media="M1" alt="">';
    const blocks = {
      status: "filled",
      value: [{ title: placeholder, image: "M2" }],
      verified: false,
      quotes: [],
      items: [
        {
          fields: {
            title: {
              status: "filled",
              value: placeholder,
              verified: true,
              quotes: [],
            },
            image: filledMedia("M2"),
          },
          verified: true,
        },
      ],
    };
    const title = {
      status: "filled",
      value: placeholder,
      verified: false,
      quotes: [],
    };
    const library = libraryOf();
    const { magic, form } = await extracted({ title, blocks }, library);

    expect(magic.media.of("title")).toEqual([]);
    expect(magic.media.ofItem("blocks", 0).map((one) => one.ref)).toEqual([
      "M2",
    ]);
    magic.fill.apply("title");
    magic.fill.apply("blocks");
    await flush();

    expect(form.model.value.title).toBe(placeholder);
    expect(form.model.value.blocks).toMatchObject([
      { title: placeholder, image: { id: 100 } },
    ]);
  });
});

describe("Magic Fill — a medium of the library for Scrivi", () => {
  /** Media of the library, as uikit's store gives them. */
  const NIGHTS = Array.from({ length: 8 }, (_, at) => ({
    id: 200 + at,
    file: `https://cdn.example/media/notte-${at}.jpg`,
    title: `Notte ${at}`,
    mime_type: "image/jpeg",
  }));

  function writtenAnswer(fields: Record<string, unknown>) {
    return { ...answerFor(fields), task: "write" };
  }

  /** Asks Scrivi for the cover, which the AI gives words for. */
  async function written(
    library: MapoAiMediaLibrary | undefined,
    fields: Record<string, unknown> = {
      cover: { status: "library", words: "planetario  notte" },
    },
    form = detail(),
  ) {
    const calls = gateway(
      {
        "/_mapo/ai/status": () => ({ ...STATUS, write: true }),
        "/_mapo/ai/run": () => writtenAnswer(fields),
      },
      {},
    );
    const magic = mounted(form, library);
    await useMapoAiStatus().refresh();
    await flush();
    magic.write.request.value = "A cover for the evening.";
    await magic.write.write();
    await flush();
    return { magic, calls, form };
  }

  it("searches the library with the AI's words and the field's types, offers six media, none picked", async () => {
    const library = libraryOf({ found: NIGHTS });
    const { magic, form } = await written(library);

    expect(library.find).toHaveBeenCalledWith("planetario notte", "image/*");
    const pick = magic.media.libraryOf("cover");
    expect(pick?.state).toBe("found");
    expect(pick?.items.map((item) => item.id)).toEqual([
      200, 201, 202, 203, 204, 205,
    ]);
    expect(pick?.chosen).toBeUndefined();
    expect(magic.summary.value?.written).toMatchObject([
      { key: "cover", written: { library: "planetario notte" } },
    ]);
    // Nothing is ticked before the operator picks a medium.
    expect(magic.isSelected("cover")).toBe(false);
    // The field's mark says what the AI looks for, and where to pick it.
    expect(form.annotations.value.cover?.description).toContain(
      'mapo.ai.fill.written.library {"words":"planetario notte"}',
    );
  });

  it("puts the medium the operator picks into the field as the library has it, never uploaded, and Restore takes it away", async () => {
    const library = libraryOf({ found: NIGHTS });
    const { magic, form } = await written(library);

    magic.media.pick("cover", 203);
    expect(magic.isSelected("cover")).toBe(true);
    magic.applySelected();
    await flush();

    expect(form.model.value.cover).toEqual(NIGHTS[3]);
    expect(library.upload).not.toHaveBeenCalled();
    expect(library.confirm).not.toHaveBeenCalled();
    magic.fill.restore("cover");
    expect(form.model.value.cover ?? null).toBeNull();
  });

  it("lets a pick go, and adds a medium of a gallery after the field's own", async () => {
    const library = libraryOf({ found: NIGHTS });
    const form = detail();
    form.model.value = { gallery: [NIGHTS[7]] };
    const { magic } = await written(
      library,
      { gallery: { status: "library", words: "cupola" } },
      form,
    );

    magic.media.pick("gallery", 201);
    magic.media.pick("gallery", undefined);
    expect(magic.media.libraryOf("gallery")?.chosen).toBeUndefined();
    magic.media.pick("gallery", 999);
    expect(magic.media.libraryOf("gallery")?.chosen).toBeUndefined();

    magic.media.pick("gallery", 201);
    // The gallery held a medium: the pick would add to it, so it waits for a tick.
    magic.select("gallery", true);
    magic.applySelected();
    await flush();

    expect(form.model.value.gallery).toEqual([NIGHTS[7], NIGHTS[1]]);
  });

  it("searches each word alone, the longest first, when the words together find nothing", async () => {
    const library = libraryOf();
    const titled = (id: number, title: string) => ({
      id,
      file: `https://cdn.example/media/${id}.jpg`,
      title,
      mime_type: "image/jpeg",
    });
    // A library that wants every word in a medium, as DRF's search does.
    library.find.mockImplementation(async (search: string) =>
      [titled(1, "Planetario di notte"), titled(2, "Notte bianca")].filter(
        (item) =>
          search
            .toLowerCase()
            .split(" ")
            .every((word) => item.title.toLowerCase().includes(word)),
      ),
    );

    const { magic } = await written(library, {
      cover: { status: "library", words: "planetario a notte stelle" },
    });

    expect(library.find.mock.calls.map(([search]) => search)).toEqual([
      "planetario a notte stelle",
      "planetario",
      "stelle",
      "notte",
    ]);
    expect(
      magic.media.libraryOf("cover")?.items.map((item) => item.id),
    ).toEqual([1, 2]);
  });

  it("says when the library finds nothing, cannot be searched, or the app has none", async () => {
    const empty = await written(libraryOf({ found: [] }));
    expect(empty.magic.media.libraryOf("cover")).toMatchObject({
      state: "none",
      items: [],
    });

    const broken = libraryOf();
    broken.find.mockRejectedValueOnce(new Error("403 Forbidden"));
    const failed = await written(broken);
    expect(failed.magic.media.libraryOf("cover")).toMatchObject({
      state: "failed",
      reason: "403 Forbidden",
    });

    const none = await written(undefined);
    expect(none.magic.media.libraryOf("cover")).toMatchObject({
      words: "planetario notte",
      state: "off",
    });
  });

  it("keeps the words in the draft, and searches the library again when the session comes back", async () => {
    const library = libraryOf({ found: NIGHTS });
    const { magic } = await written(library);
    const kept = JSON.parse(JSON.stringify(magic.fill.snapshot()));

    const again = detail();
    const restored = mounted(again, library);
    restored.fill.resume(kept);
    await flush();

    expect(restored.fill.fields.value[0]?.written?.library).toBe(
      "planetario notte",
    );
    expect(restored.media.libraryOf("cover")?.state).toBe("found");
    expect(library.find).toHaveBeenCalledTimes(2);
  });
});
