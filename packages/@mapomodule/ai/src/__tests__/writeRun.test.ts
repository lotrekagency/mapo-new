import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, createRouter, toWebHandler } from "h3";
import { createStorage, prefixStorage } from "unstorage";
import type { Storage } from "unstorage";
import memoryDriver from "unstorage/drivers/memory";
import { MAPO_AI_WRITE_PROMPT_VERSION } from "../runtime/server/prompts/base";
import { readAuditRecord } from "../runtime/server/run/audit";
import type { MapoAiAuditRecord } from "../runtime/server/run/audit";
import type { MapoAiSourceContext } from "../runtime/server/run/run";
import { createSealedStorage } from "../runtime/server/storage/sealed";
import { MAPO_AI_GATEWAY_PATH } from "../runtime/shared/gateway";
import { mapoAiFieldsSchema } from "../runtime/shared/fill";
import type {
  MapoAiRunPreviewResponse,
  MapoAiRunResponse,
  MapoAiWriteRequest,
} from "../runtime/shared/gateway";

const SECRET = "search-test-secret-0123456789-abcdefghijk";
const runPath = `${MAPO_AI_GATEWAY_PATH}/run`;
const previewPath = `${MAPO_AI_GATEWAY_PATH}/run/preview`;

/** The users of the fake backend, by the value of their session cookie. */
const USERS: Record<string, Record<string, unknown>> = {
  editor: {
    id: 2,
    username: "editor",
    is_superuser: false,
    all_permissions: ["view_event", "add_event", "change_event"],
    groups: ["editors"],
  },
  reader: {
    id: 4,
    username: "reader",
    is_superuser: false,
    all_permissions: ["view_event"],
    groups: [],
  },
};

type Hook = (...args: unknown[]) => unknown;

const runtime = vi.hoisted(() => {
  const state: {
    config: Record<string, unknown>;
    root: Storage | undefined;
    hooks: Map<string, Hook[]>;
  } = { config: {}, root: undefined, hooks: new Map() };
  return state;
});

vi.mock("nitropack/runtime", async () => {
  const { prefixStorage } = await import("unstorage");
  const root = (): Storage => {
    if (!runtime.root) throw new Error("No root storage in this test");
    return runtime.root;
  };
  return {
    useRuntimeConfig: () => runtime.config,
    useStorage: (base = "") => (base ? prefixStorage(root(), base) : root()),
    useNitroApp: () => ({
      localFetch: (_url: string, init?: RequestInit) => fakeBackend(init),
      hooks: {
        callHook: async (name: string, ...args: unknown[]) => {
          for (const hook of runtime.hooks.get(name) ?? []) await hook(...args);
        },
      },
    }),
  };
});

function fakeBackend(init?: RequestInit): Response {
  const cookie = new Headers(init?.headers).get("cookie") ?? "";
  const session = /(?:^|;\s*)sessionid=([^;]+)/.exec(cookie)?.[1];
  const user = session ? USERS[session] : undefined;
  return user
    ? Response.json(user)
    : Response.json({ detail: "Not signed in" }, { status: 403 });
}

function onHook(name: string, hook: Hook): void {
  runtime.hooks.set(name, [...(runtime.hooks.get(name) ?? []), hook]);
}

/** `run` and its preview on a bare h3 app. Fresh modules each time. */
async function gateway(): Promise<(request: Request) => Promise<Response>> {
  const run = (await import("../runtime/server/routes/run.post")).default;
  const preview = (await import("../runtime/server/routes/run-preview.post"))
    .default;
  const router = createRouter().post(runPath, run).post(previewPath, preview);
  return toWebHandler(createApp().use(router));
}

async function providers() {
  return {
    ...(await import("../runtime/server/providers/registry")),
    ...(await import("../runtime/server/providers/mock")),
  };
}

function post(path: string, body: unknown, session = "editor"): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: `sessionid=${session}`,
    },
    body: JSON.stringify(body),
  });
}

/** An event: a title, a date, a description, a cover, and a key the AI never sees. */
const EVENT_FIELDS = {
  type: "object",
  properties: {
    title: { type: "string", title: "Title" },
    starts: { type: "string", format: "date", title: "Starts" },
    body: { type: "string", title: "Description", format: "html" },
    cover: {
      type: "integer",
      title: "Cover",
      "x-mapo-field": "media",
      "x-mapo-attrs": { mime: "image/*" },
    },
    api_key: { type: "string", title: "API key" },
  },
};

const PAGE = "https://museum.example/night";

function write(
  extra: Partial<MapoAiWriteRequest> = {},
  options: Partial<MapoAiWriteRequest["write"]> = {},
): MapoAiWriteRequest {
  return {
    task: "write",
    entity: { fields: EVENT_FIELDS, label: "Event", model: "event" },
    parts: [],
    instructions:
      "Description: The dome opens on 2 October for families.\nCover: dome at night",
    write: {
      fields: ["body", "cover"],
      record: { title: "Night of the planets", api_key: "sk-of-the-record" },
      ...options,
    },
    ...extra,
  };
}

async function json<T = MapoAiRunResponse>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function auditRecords(): Promise<MapoAiAuditRecord[]> {
  if (!runtime.root) return [];
  const sealed = createSealedStorage({
    storage: prefixStorage(runtime.root, "mapo-ai"),
    secret: SECRET,
  });
  const store = sealed.store("audit");
  const records: MapoAiAuditRecord[] = [];
  for (const key of await store.keys()) {
    const record = await store.get(key, readAuditRecord);
    if (record) records.push(record);
  }
  return records;
}

beforeEach(() => {
  vi.resetModules();
  const root = createStorage();
  root.mount("mapo-ai", memoryDriver());
  runtime.root = root;
  runtime.config = {
    app: { baseURL: "/" },
    public: { mapoCore: { userInfoApi: "/api/profiles/me/" } },
    mapoAi: {
      secret: SECRET,
      admin: {},
      providers: { mock: { timeout: 5 } },
      search: true,
      write: true,
      web: { deny: ["kept-out.example"] },
    },
  };
  runtime.hooks = new Map();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function withConfig(extra: Record<string, unknown>): void {
  runtime.config.mapoAi = { ...(runtime.config.mapoAi as object), ...extra };
}

describe("POST /_mapo/ai/run — write", () => {
  it("writes the texts asked, each fact with its source, from the request and the record", async () => {
    const seen: MapoAiSourceContext[] = [];
    onHook("mapo-ai:source", (context: unknown) => {
      const source = context as MapoAiSourceContext;
      seen.push({ ...source, parts: structuredClone(source.parts) });
    });

    const response = await (await gateway())(post(runPath, write()));

    expect(response.status).toBe(200);
    const answer = await json(response);
    expect(answer).toMatchObject({
      task: "write",
      status: "answered",
      provider: { id: "mock", model: "mock" },
      prompt: MAPO_AI_WRITE_PROMPT_VERSION,
    });
    if (answer.task !== "write" || answer.status !== "answered") return;
    expect(answer).not.toHaveProperty("sources");
    expect(answer.result.fields.body).toMatchObject({
      status: "written",
      value: "The dome opens on 2 October for families.",
      facts: [
        {
          fact: "The dome opens on 2 October for families.",
          source: "material",
          verified: true,
          at: { part: "Request" },
        },
      ],
    });
    expect(answer.result.fields.cover).toEqual({
      status: "library",
      words: "dome at night",
    });
    // The record, through the hooks as "Record": never a secret.
    const parts = seen[0]?.parts ?? [];
    expect(seen[0]?.task).toBe("write");
    expect(parts.map((part) => part.name)).toEqual(["Record"]);
    expect(parts[0]?.text).toContain("Title: Night of the planets");
    expect(JSON.stringify(parts)).not.toContain("sk-of-the-record");
    const [record] = await auditRecords();
    expect(record).toMatchObject({ task: "write", outcome: "answered" });
  });

  it("reads the record whole: a long text, rich text as Markdown, a listed record by its name and no other, a text of several values, a cut said", async () => {
    const seen: MapoAiSourceContext[] = [];
    onHook("mapo-ai:source", (context: unknown) => {
      const source = context as MapoAiSourceContext;
      seen.push({ ...source, parts: structuredClone(source.parts) });
    });
    // Longer than a search is told (300), shorter than the bound (4000).
    const story = "The dome shows the sky of the night as it was. ".repeat(60);
    const intro = "Every night the dome turns. ".repeat(200);
    const fields = mapoAiFieldsSchema([
      { key: "title", type: "text", label: "Title" },
      { key: "intro", type: "textarea", label: "Intro" },
      { key: "story", type: "textarea", label: "Story" },
      { key: "body", type: "editor", label: "Body" },
      {
        key: "venue",
        type: "fks",
        label: "Venue",
        attrs: { endpoint: "/api/venues/", itemText: "name", itemValue: "id" },
      },
      {
        key: "host",
        type: "fks",
        label: "Host",
        attrs: { endpoint: "/api/people/", itemText: "email", itemValue: "id" },
        ai: { list: false },
      },
      {
        key: "keywords",
        type: "text",
        label: "Keywords",
        attrs: { multiple: true },
      },
    ]);
    const request = write(
      {
        entity: {
          fields,
          label: "Event",
          model: "event",
          relationChoices: {
            venue: [{ value: 4, label: "Civic Planetarium" }],
          },
        },
      },
      {
        fields: ["intro"],
        record: {
          title: "Night of the planets",
          story,
          body: "<h2>The dome</h2><p>Open <strong>every</strong> night.</p><ul><li>Families</li></ul>",
          venue: 4,
          // A related record the request does not list: named only by what
          // it carries, which must never reach the provider.
          host: { id: 7, email: "anna@example.com", name: "Anna Rossi" },
          keywords: ["sky", "families"],
          intro,
        },
      },
    );

    const response = await (await gateway())(post(runPath, request));

    expect(response.status).toBe(200);
    const text = seen[0]?.parts[0]?.text ?? "";
    expect(seen[0]?.parts[0]?.name).toBe("Record");
    expect(text).toContain(`Story: ${story.trim()}`);
    expect(text).toContain("## The dome");
    expect(text).toContain("**every**");
    expect(text).toContain("- Families");
    expect(text).toContain("Venue: Civic Planetarium");
    expect(text).not.toContain("Host");
    expect(text).not.toContain("Anna");
    expect(text).toContain("Keywords: sky, families");
    expect(text).toMatch(
      /Intro: Every night the dome turns\. .* … \[cut: \d+ of 5599 characters\]/,
    );
  });

  it("is off where the app or the admins turn it off, and needs the operator's request", async () => {
    const handle = await gateway();

    expect(
      (await handle(post(runPath, write({ instructions: " " })))).status,
    ).toBe(400);
    withConfig({ write: false });
    const off = await handle(post(runPath, write()));
    expect(off.status).toBe(403);
    expect(await off.json()).toMatchObject({ data: { reason: "write-off" } });
    expect((await handle(post(previewPath, write()))).status).toBe(403);
  });

  it("refuses a request that names no field the AI may write", async () => {
    const response = await (
      await gateway()
    )(post(runPath, write({}, { fields: ["api_key", "starts"] })));

    expect(response.status).toBe(422);
  });

  it("searches in the call where the search is on and the request asks it, the pages coming back as sources", async () => {
    const { registerMapoAiMockFixtures } = await providers();
    registerMapoAiMockFixtures([
      {
        name: "night",
        answer: {
          values: { body: "Entry is free.", cover: "" },
          facts: [
            {
              field: "body",
              fact: "free entry",
              source: "search",
              quote: "",
              url: `${PAGE}?utm_source=openai`,
            },
          ],
          library: [],
        },
        search: {
          queries: ["night of the planets museum"],
          results: [
            { url: PAGE, title: "Night of the planets" },
            { url: "https://kept-out.example/night", title: "Kept out" },
          ],
        },
      },
    ]);
    const handle = await gateway();
    const asked = write({ instructions: "Write it. #mock:fixture=night" });

    const searched = await json(
      await handle(
        post(runPath, { ...asked, write: { ...asked.write, search: true } }),
      ),
    );
    const plain = await json(await handle(post(runPath, asked)));

    expect(searched).toMatchObject({
      task: "write",
      sources: [{ url: PAGE, title: "Night of the planets" }],
      usage: { searches: 1 },
    });
    if (searched.task !== "write" || searched.status !== "answered") return;
    expect(searched.sources).toHaveLength(1);
    expect(searched.result.fields.body).toMatchObject({
      facts: [{ source: "search", verified: true }],
    });
    expect(plain).not.toHaveProperty("sources");
    if (plain.task !== "write" || plain.status !== "answered") return;
    expect(plain.result.fields.body).toMatchObject({
      facts: [{ source: "search", verified: false }],
    });
    // Off, the search is not made even when the request asks it.
    withConfig({ search: false });
    const off = await json(
      await handle(
        post(runPath, { ...asked, write: { ...asked.write, search: true } }),
      ),
    );
    expect(off).not.toHaveProperty("sources");
  });

  it("previews what it would send: the request as the operator's layer, the record as a part, the fields asked", async () => {
    const response = await (await gateway())(post(previewPath, write()));

    expect(response.status).toBe(200);
    const preview = await json<MapoAiRunPreviewResponse>(response);
    expect(preview.task).toBe("write");
    expect(preview.operator).toContain("# The operator's request");
    expect(preview.parts).toEqual([
      { name: "Record", chars: expect.any(Number) },
    ]);
    expect(preview.entities[0]?.fields.map((field) => field.key)).toEqual([
      "body",
      "cover",
    ]);
    expect(preview.instructions).toContain(
      `Rules (Mapo, write version ${MAPO_AI_WRITE_PROMPT_VERSION})`,
    );
  });
});
