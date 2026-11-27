import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, createRouter, toWebHandler } from "h3";
import { createStorage, prefixStorage } from "unstorage";
import type { Storage } from "unstorage";
import memoryDriver from "unstorage/drivers/memory";
import { linkRulesOf } from "../runtime/server/links/rules";
import { composeMapoAiSearchPrompt } from "../runtime/server/prompts/compose";
import { readAuditRecord } from "../runtime/server/run/audit";
import type { MapoAiAuditRecord } from "../runtime/server/run/audit";
import { readRunOptions } from "../runtime/server/run/options";
import type { MapoAiSourceContext } from "../runtime/server/run/run";
import { searchRecordOf } from "../runtime/server/search/record";
import {
  keptOutDomains,
  pagesOf,
  searchModeOf,
  siteOf,
} from "../runtime/server/search/search";
import { createSealedStorage } from "../runtime/server/storage/sealed";
import { buildAiEntity } from "../runtime/shared/entity";
import { MAPO_AI_GATEWAY_PATH } from "../runtime/shared/gateway";
import type {
  MapoAiSearchRequest,
  MapoAiSearchResponse,
} from "../runtime/shared/gateway";

const SECRET = "search-test-secret-0123456789-abcdefghijk";
const searchPath = `${MAPO_AI_GATEWAY_PATH}/search`;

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

/** The search route on a bare h3 app. Fresh modules each time. */
async function gateway(): Promise<(request: Request) => Promise<Response>> {
  const search = (await import("../runtime/server/routes/search.post")).default;
  const router = createRouter().post(searchPath, search);
  return toWebHandler(createApp().use(router));
}

async function providers() {
  return {
    ...(await import("../runtime/server/providers/registry")),
    ...(await import("../runtime/server/providers/mock")),
  };
}

function searchRequest(body: unknown, session = "editor"): Request {
  return new Request(`http://localhost${searchPath}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: `sessionid=${session}`,
    },
    body: JSON.stringify(body),
  });
}

/** An event: a title, a place, a date, a status, a description, and a key the AI never sees. */
const EVENT_FIELDS = {
  type: "object",
  properties: {
    title: { type: "string", title: "Title" },
    place: { type: "string", title: "Place", description: "The venue." },
    starts: { type: "string", format: "date", title: "Starts" },
    status: {
      type: "string",
      title: "Status",
      oneOf: [
        { const: "draft", title: "Draft" },
        { const: "live", title: "Published" },
      ],
    },
    body: { type: "string", title: "Description", format: "html" },
    api_key: { type: "string", title: "API key" },
  },
};

const FESTIVAL = "https://festival.example/autumn-2026";
const PRESS = "https://news.example/autumn-festival";
const KEPT_OUT = "https://kept-out.example/autumn";

function body(
  record: Record<string, unknown>,
  extra: Partial<MapoAiSearchRequest> = {},
): MapoAiSearchRequest {
  return {
    entity: { fields: EVENT_FIELDS, label: "Event", model: "event" },
    record,
    ...extra,
  };
}

const RECORD = {
  title: "Autumn festival #mock:fixture=festival",
  status: "live",
  api_key: "sk-secret-of-the-record",
  body: "<p>Music &amp; <b>food</b></p>",
};

async function json(response: Response): Promise<MapoAiSearchResponse> {
  return (await response.json()) as MapoAiSearchResponse;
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

/** The fixture of the festival: what the mock's search finds, and the pages its model proposes. */
async function festival(answer: unknown = undefined) {
  const { registerMapoAiMockFixtures } = await providers();
  registerMapoAiMockFixtures([
    {
      name: "festival",
      answer: answer ?? {
        pages: [
          { url: "https://invented.example/", why: "Not returned." },
          { url: `${FESTIVAL}#program`, why: "  The festival's\nown page. " },
          { url: KEPT_OUT, why: "Kept out by the app." },
          { url: PRESS, why: "x".repeat(400) },
          { url: FESTIVAL, why: "The same page again." },
        ],
      },
      search: {
        queries: ["Autumn festival 2026", "autumn festival press"],
        results: [
          { url: FESTIVAL, title: "Autumn festival", date: "2026-10-02" },
          { url: PRESS, title: "Press" },
          { url: KEPT_OUT, title: "Kept out" },
          { url: "http://festival.example:8080/admin", title: "Odd port" },
        ],
      },
    },
  ]);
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

describe("POST /_mapo/ai/search — when it answers", () => {
  it("answers 401 without a session", async () => {
    const response = await (
      await gateway()
    )(
      new Request(`http://localhost${searchPath}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body(RECORD)),
      }),
    );

    expect(response.status).toBe(401);
  });

  it("is off unless the app turns it on, and off with links off or without searches", async () => {
    await festival();
    const handle = await gateway();
    const cases: Record<string, unknown>[] = [
      { search: false },
      { search: "nonsense" },
      { readers: { link: false } },
      { limits: { searchesPerCall: 0 } },
      { limits: { findsPerUserPerMinute: 0 } },
      { limits: { pagesPerFind: 0 } },
      { web: { deny: ["*"] } },
    ];
    for (const extra of cases) {
      withConfig(extra);
      const response = await handle(searchRequest(body(RECORD)));
      expect(response.status, JSON.stringify(extra)).toBe(403);
      expect(await response.json()).toMatchObject({
        data: { reason: "search-off" },
      });
      withConfig({
        search: true,
        readers: {},
        limits: {},
        web: { deny: ["kept-out.example"] },
      });
    }
    withConfig({ search: "pages" });
    expect((await handle(searchRequest(body(RECORD)))).status).toBe(200);
  });

  it("refuses a provider that does not search, and the permission the record asks", async () => {
    const { registerMapoAiProvider } = await providers();
    registerMapoAiProvider({
      id: "acme",
      capabilities: {
        structuredOutput: "json",
        pdf: false,
        images: false,
        streaming: false,
        tools: false,
      },
      run: () => Promise.reject(new Error("never called")),
    });
    withConfig({
      providers: { mock: { timeout: 5 }, acme: { models: ["acme-1"] } },
    });
    await festival();
    const handle = await gateway();

    const acme = await handle(
      searchRequest(body(RECORD, { provider: { id: "acme" } })),
    );
    expect(acme.status).toBe(403);
    expect(await acme.json()).toMatchObject({ data: { reason: "no-search" } });
    expect((await handle(searchRequest(body(RECORD), "reader"))).status).toBe(
      403,
    );
    expect(await auditRecords()).toEqual([]);
  });
});

describe("POST /_mapo/ai/search — what it finds", () => {
  it("proposes the pages the search returned, in the model's order, once each, with why, and the queries", async () => {
    await festival();

    const response = await (await gateway())(searchRequest(body(RECORD)));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const answer = await json(response);
    expect(answer).toMatchObject({
      status: "found",
      provider: { id: "mock", model: "mock" },
      prompt: 2,
      queries: ["Autumn festival 2026", "autumn festival press"],
      usage: { searches: 2 },
    });
    if (answer.status !== "found") return;
    expect(answer.pages).toEqual([
      {
        url: FESTIVAL,
        title: "Autumn festival",
        date: "2026-10-02",
        why: "The festival's own page.",
      },
      { url: PRESS, title: "Press", why: "x".repeat(300) },
    ]);
  });

  it("gives the search's own pages, without why, when the model's answer names none", async () => {
    await festival("this is not JSON");

    const answer = await json(
      await (
        await gateway()
      )(searchRequest(body(RECORD))),
    );

    expect(answer.status).toBe("found");
    if (answer.status !== "found") return;
    expect(answer.pages).toEqual([
      { url: FESTIVAL, title: "Autumn festival", date: "2026-10-02" },
      { url: PRESS, title: "Press" },
    ]);
  });

  it("proposes at most the pages limits.pagesPerFind says", async () => {
    withConfig({ limits: { pagesPerFind: 1 } });
    await festival();

    const answer = await json(
      await (
        await gateway()
      )(searchRequest(body(RECORD))),
    );

    expect(answer.status).toBe("found");
    if (answer.status !== "found") return;
    expect(answer.pages.map((page) => page.url)).toEqual([FESTIVAL]);
  });

  it("proposes nothing when the model finds no page about the record", async () => {
    await festival({ pages: [] });

    const answer = await json(
      await (
        await gateway()
      )(searchRequest(body(RECORD))),
    );

    expect(answer).toMatchObject({ status: "found", pages: [] });
  });

  it("searches only the operator's site, refuses one that is no host and one the app keeps out", async () => {
    await festival();
    const handle = await gateway();

    const only = await json(
      await handle(
        searchRequest(body(RECORD, { site: "https://festival.example/" })),
      ),
    );
    expect(
      only.status === "found" && only.pages.map((page) => page.url),
    ).toEqual([FESTIVAL]);
    for (const site of [
      "festival.example:8080",
      "*.example",
      "localhost",
      "a b",
    ]) {
      expect(
        (await handle(searchRequest(body(RECORD, { site })))).status,
        site,
      ).toBe(400);
    }
    expect(
      (await handle(searchRequest(body(RECORD, { site: "kept-out.example" }))))
        .status,
    ).toBe(403);
  });

  it("audits the call with its searches, never a query, a page or a value", async () => {
    await festival();

    await (
      await gateway()
    )(searchRequest(body(RECORD)));

    const [record] = await auditRecords();
    expect(record).toMatchObject({
      task: "search",
      entities: [{ label: "Event", model: "event" }],
      provider: { id: "mock", model: "mock" },
      outcome: "answered",
      usage: { searches: 2 },
    });
    const written = JSON.stringify(record);
    for (const word of ["Autumn", "festival.example", "Music"]) {
      expect(written).not.toContain(word);
    }
  });

  it("counts against a limit of its own", async () => {
    withConfig({ limits: { findsPerUserPerMinute: 1 } });
    await festival();
    const handle = await gateway();

    expect((await handle(searchRequest(body(RECORD)))).status).toBe(200);
    const second = await handle(searchRequest(body(RECORD)));
    expect(second.status).toBe(429);
    expect(second.headers.get("retry-after")).toMatch(/^\d+$/);
  });
});

describe("POST /_mapo/ai/search — what leaves the server", () => {
  it("sends the values of the fields the AI may see through the source hooks, never a secret", async () => {
    await festival();
    const seen: MapoAiSourceContext[] = [];
    onHook("mapo-ai:source", (context: unknown) => {
      const source = context as MapoAiSourceContext;
      seen.push({ ...source, parts: structuredClone(source.parts) });
      source.parts = source.parts.map((part) => ({
        ...part,
        text: part.text.replace("Published", "[status]"),
      }));
    });

    const response = await (await gateway())(searchRequest(body(RECORD)));

    expect(response.status).toBe(200);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ task: "search", preview: false });
    const text = seen[0]?.parts.map((part) => part.text).join("\n") ?? "";
    expect(text).toContain("Title: Autumn festival");
    expect(text).toContain("Status: Published");
    expect(text).toContain("Description: Music & food");
    expect(text).not.toContain("sk-secret-of-the-record");
    expect(text).not.toContain("API key");
  });

  it("stops the call with a 500 when a source hook throws, before any count or audit", async () => {
    await festival();
    onHook("mapo-ai:source", () => {
      throw new Error("the barrier broke");
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const response = await (await gateway())(searchRequest(body(RECORD)));

    expect(response.status).toBe(500);
    expect(await auditRecords()).toEqual([]);
  });

  it("needs words, a value or a hint to search for", async () => {
    await festival();
    const handle = await gateway();

    expect((await handle(searchRequest(body({ api_key: "x" })))).status).toBe(
      422,
    );
    expect(
      (await handle(searchRequest(body({}, { query: "   " })))).status,
    ).toBe(422);
    const found = await json(
      await handle(
        searchRequest(
          body({}, { query: "Autumn festival #mock:fixture=festival" }),
        ),
      ),
    );
    expect(found.status).toBe("found");
    if (found.status === "found") {
      expect(found.pages.map((page) => page.url)).toEqual([FESTIVAL, PRESS]);
    }
    expect(
      (await handle(searchRequest(body(RECORD, { query: "q".repeat(301) }))))
        .status,
    ).toBe(400);
    expect(
      (
        await handle(
          searchRequest(
            body(
              {},
              { instructions: "The autumn festival #mock:fixture=festival" },
            ),
          ),
        )
      ).status,
    ).toBe(200);
  });

  it("refuses instructions longer than the limit, and a body that is not a search", async () => {
    withConfig({ limits: { maxInstructionsChars: 5 } });
    const handle = await gateway();

    expect(
      (await handle(searchRequest(body(RECORD, { instructions: "too long" }))))
        .status,
    ).toBe(413);
    expect(
      (await handle(searchRequest({ entity: { label: "x" }, record: {} })))
        .status,
    ).toBe(400);
    expect((await handle(searchRequest({ record: {} }))).status).toBe(400);
  });
});

describe("the search's parts", () => {
  const entity = buildAiEntity({ fields: EVENT_FIELDS });

  it("tells the simple values of the fields the AI may see, a choice by its label, and lists the empty ones", () => {
    const record = searchRecordOf(entity, {
      title: "Autumn festival",
      status: "live",
      body: "<p>Music &amp; food</p>",
      api_key: "secret",
      starts: "",
      ["__proto__"]: { polluted: true },
    });

    expect(record.text).toBe(
      "Title: Autumn festival\nStatus: Published\nDescription: Music & food",
    );
    expect(record.toFind).toEqual([
      { name: "Place", description: "The venue." },
      { name: "Starts" },
    ]);
  });

  it("cuts a value at 300 characters and the record at 4000", () => {
    const long = searchRecordOf(entity, { title: "a".repeat(1000) });
    expect(long.text.length).toBeLessThanOrEqual("Title: ".length + 300);

    const fields = Object.fromEntries(
      Array.from({ length: 40 }, (_, n) => [
        `f${n}`,
        { type: "string", title: `Field ${n}` },
      ]),
    );
    const wide = buildAiEntity({
      fields: { type: "object", properties: fields },
    });
    const values = Object.fromEntries(
      Array.from({ length: 40 }, (_, n) => [`f${n}`, "v".repeat(290)]),
    );
    expect(searchRecordOf(wide, values).text.length).toBeLessThanOrEqual(4000);
  });

  it("composes the prompt from the search's rules, the record between marks and the fields to find, without the app's rules", () => {
    const prompt = composeMapoAiSearchPrompt({
      parts: [{ kind: "text", name: "Record", text: "Title: Autumn festival" }],
      toFind: [{ name: "Place", description: "The venue." }],
      entity: { label: "Event" },
      query: "  Autumn festival\n 2026 ",
      operator: "On the city's site",
      site: "festival.example",
      language: "it",
      maxSearches: 3,
      maxPages: 8,
      mark: "m",
    });

    expect(prompt.version).toBe(2);
    expect(prompt.instructions).toContain("Rules (Mapo, search version 2)");
    expect(prompt.instructions).toContain("at most 3 times");
    expect(prompt.instructions).toContain("at most 8");
    expect(prompt.instructions).toContain(
      "When the operator gives words to search for, search for them first",
    );
    const words =
      '# What the operator searches for\n\nSearch for these words first: "Autumn festival 2026".';
    expect(prompt.input).toContain(words);
    expect(prompt.input.indexOf(words)).toBeLessThan(
      prompt.input.indexOf("On the city's site"),
    );
    expect(prompt.instructions).toContain('A record of "Event".');
    expect(prompt.input).toContain("On the city's site");
    expect(prompt.input).toContain("Search only the site festival.example.");
    expect(prompt.input).toContain(
      '<<<record m name="Record">>>\nTitle: Autumn festival\n<<<end m>>>',
    );
    expect(prompt.input).toContain("- Place: The venue.");
  });

  it("keeps the pages the link reader would read, on the site when there is one", () => {
    const rules = linkRulesOf({ allow: [], deny: ["kept-out.example"] });
    const found = {
      queries: [],
      results: [
        { url: FESTIVAL },
        { url: KEPT_OUT },
        { url: "https://user:pw@festival.example/" },
        { url: "https://www.festival.example/other" },
      ],
      searches: 1,
    };

    expect(pagesOf(undefined, found, rules).map((page) => page.url)).toEqual([
      FESTIVAL,
      "https://www.festival.example/other",
    ]);
    expect(
      pagesOf(
        { pages: [{ url: FESTIVAL, why: 3 }] },
        found,
        rules,
        "festival.example",
      ),
    ).toEqual([{ url: FESTIVAL }]);
    const many = {
      queries: [],
      results: Array.from({ length: 12 }, (_, n) => ({
        url: `https://site.example/${n}`,
      })),
      searches: 1,
    };
    expect(pagesOf("unreadable", many, rules)).toHaveLength(8);
    expect(pagesOf("unreadable", many, rules, undefined, 3)).toHaveLength(3);
  });

  it("keeps a page the model names with a citation's utm_ parameters, at the address the search returned", () => {
    const rules = linkRulesOf({ allow: [], deny: [] });
    const found = {
      queries: [],
      results: [{ url: FESTIVAL, title: "Autumn festival" }],
      searches: 1,
    };

    expect(
      pagesOf(
        { pages: [{ url: `${FESTIVAL}?utm_source=openai`, why: "Its page." }] },
        found,
        rules,
      ),
    ).toEqual([{ url: FESTIVAL, title: "Autumn festival", why: "Its page." }]);
  });

  it("reads the operator's site as a host, and the kept-out hosts as domains a provider takes", () => {
    const rules = linkRulesOf({
      allow: [],
      deny: [
        "kept-out.example",
        "*.ads.example",
        "localhost:3000",
        "10.0.0.1",
        "[::1]",
      ],
    });

    expect(siteOf(" HTTPS://Festival.Example/ ", rules)).toBe(
      "festival.example",
    );
    expect(siteOf("   ", rules)).toBeUndefined();
    expect(keptOutDomains(rules)).toEqual(["kept-out.example", "ads.example"]);
  });

  it("says where the search is on, from the options", () => {
    const options = (value: Record<string, unknown>) =>
      readRunOptions(value, () => {});

    expect(searchModeOf(options({}))).toBeUndefined();
    expect(searchModeOf(options({ search: true }))).toBe("all");
    expect(searchModeOf(options({ search: "true" }))).toBe("all");
    expect(searchModeOf(options({ search: "pages" }))).toBe("pages");
    expect(
      searchModeOf(options({ search: true, readers: { link: false } })),
    ).toBeUndefined();
  });

  it("reads the pages a search proposes, 8 by default and 20 at most", () => {
    const warnings: string[] = [];
    const read = (limits: Record<string, unknown>) =>
      readRunOptions({ search: true, limits }, (message) =>
        warnings.push(message),
      ).limits.pagesPerFind;

    expect(read({})).toBe(8);
    expect(read({ pagesPerFind: 5 })).toBe(5);
    expect(read({ pagesPerFind: 50 })).toBe(20);
    expect(read({ pagesPerFind: "many" })).toBe(0);
    expect(warnings).toEqual([
      "mapo.ai.limits.pagesPerFind is more than 20, the most pages a search proposes, so it is 20.",
      "mapo.ai.limits.pagesPerFind is not a whole number from 0, so it is 0.",
    ]);
  });

  it("warns about a search option it cannot read, and keeps it off", () => {
    const warnings: string[] = [];

    const read = readRunOptions({ search: "always" }, (message) =>
      warnings.push(message),
    );

    expect(read.search).toBe(false);
    expect(warnings).toEqual([
      'mapo.ai.search is not true, false or "pages", so the search is off.',
    ]);
  });
});
