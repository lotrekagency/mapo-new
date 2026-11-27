import { describe, expect, it, vi } from "vitest";
import type { AnyFieldDescriptor } from "@mapomodule/form/types";
import { readMapoAiStatus } from "../runtime/shared/magicFill";
import {
  MapoAiSearchAnswerError,
  mapoAiPageName,
  mapoAiSearchRequest,
  readMapoAiSearchResponse,
  searchMapoAi,
} from "../runtime/shared/search";

const BASE = {
  provider: { id: "anthropic", model: "claude-sonnet-5-5" },
  prompt: 1,
  usage: { inputTokens: 100, outputTokens: 20, searches: 2 },
  queries: ["autumn festival", "autumn festival", 3, " press  release "],
};

describe("the answer of search, read as outside data", () => {
  it("keeps the pages with an address of the web, each once, at most twenty, their texts on one line and cut", () => {
    const pages = [
      {
        url: "https://festival.example/a",
        title: " Autumn\nfestival ",
        why: "w".repeat(400),
      },
      { url: "javascript:alert(1)", title: "x" },
      { url: "https://user:pw@festival.example/" },
      { url: "https://festival.example/a", title: "again" },
      "not a page",
      { url: 42 },
      ...Array.from({ length: 30 }, (_, n) => ({
        url: `https://site.example/${n}`,
        date: 2026,
      })),
    ];

    const answer = readMapoAiSearchResponse({
      status: "found",
      pages,
      ...BASE,
    });

    expect(answer?.status).toBe("found");
    if (answer?.status !== "found") return;
    expect(answer.pages).toHaveLength(20);
    expect(answer.pages[0]).toEqual({
      url: "https://festival.example/a",
      title: "Autumn festival",
      why: "w".repeat(300),
    });
    expect(answer.pages[1]).toEqual({ url: "https://site.example/0" });
    expect(answer.queries).toEqual(["autumn festival", "press release"]);
    expect(answer.usage).toEqual(BASE.usage);
  });

  it("reads a refusal, and nothing that is not an answer of search", () => {
    expect(
      readMapoAiSearchResponse({ status: "refused", refusal: "No.", ...BASE }),
    ).toMatchObject({ status: "refused", refusal: "No." });
    for (const value of [
      undefined,
      "found",
      { status: "found", ...BASE },
      { status: "found", pages: [], ...BASE, prompt: -1 },
      { status: "found", pages: [], ...BASE, usage: { inputTokens: 1 } },
      { status: "found", pages: [], ...BASE, provider: { id: 1 } },
      { status: "refused", ...BASE },
      { status: "other", pages: [], ...BASE },
    ]) {
      expect(readMapoAiSearchResponse(value)).toBeUndefined();
    }
  });

  it("posts to search, and refuses an answer it cannot read", async () => {
    const post = vi.fn(async () => ({ status: "found", pages: [], ...BASE }));
    const controller = new AbortController();
    const request = { entity: { label: "Event" }, record: {} };

    const answer = await searchMapoAi(
      request,
      { post },
      {
        signal: controller.signal,
      },
    );

    expect(post).toHaveBeenCalledWith("/_mapo/ai/search", request, {
      signal: controller.signal,
    });
    expect(answer.status).toBe("found");
    await expect(
      searchMapoAi(request, { post: async () => ({ nope: true }) }),
    ).rejects.toBeInstanceOf(MapoAiSearchAnswerError);
  });

  it("names a page without a title by its host and path", () => {
    expect(mapoAiPageName("https://museo.example/eventi/notte?x=1")).toBe(
      "museo.example/eventi/notte",
    );
    expect(mapoAiPageName("https://museo.example/")).toBe("museo.example");
  });
});

describe("the request of search for a form", () => {
  const FIELDS: AnyFieldDescriptor[] = [
    { key: "title", type: "text", label: "Title" },
    { key: "seo.title", type: "text" },
  ];

  it("describes the entity as run does, and sends the plain values of the record", () => {
    const request = mapoAiSearchRequest({
      fields: FIELDS,
      schema: { type: "object", properties: {} },
      record: {
        title: "t".repeat(3000),
        count: 3,
        infinite: Number.POSITIVE_INFINITY,
        published: true,
        empty: null,
        seo: {
          title: "SEO",
          deep: { a: { b: { c: { d: { e: "too deep" } } } } },
        },
        tags: ["a", "b"],
        cover: { id: 4 },
        ["__proto__"]: { polluted: true },
        constructor: "no",
      },
      entity: {
        label: "Event",
        model: "event",
        exclude: ["notes"],
        evidence: false,
      },
      existing: true,
      language: "it",
      query: "  Autumn\n  festival  ",
      instructions: "  The 2026 edition ",
      site: "  ",
      provider: { id: "anthropic", model: "claude-sonnet-5-5" },
    });

    expect(request.entity).toMatchObject({
      label: "Event",
      model: "event",
      exclude: ["notes"],
      schema: { type: "object" },
      fields: { type: "object" },
    });
    expect(request.entity).not.toHaveProperty("evidence");
    expect(request.record).toMatchObject({
      title: "t".repeat(2000),
      count: 3,
      published: true,
      empty: null,
      seo: { title: "SEO" },
      cover: { id: 4 },
    });
    expect(request.record).not.toHaveProperty("tags");
    expect(request.record).not.toHaveProperty("infinite");
    expect(request.record).not.toHaveProperty("constructor");
    expect(Object.getPrototypeOf(request.record)).toBe(Object.prototype);
    expect(JSON.stringify(request.record)).not.toContain("too deep");
    expect(request).toMatchObject({
      existing: true,
      language: "it",
      query: "Autumn festival",
      instructions: "The 2026 edition",
      provider: { id: "anthropic", model: "claude-sonnet-5-5" },
    });
    expect(request).not.toHaveProperty("site");
  });

  it("cuts the words to search for at 300 characters, and sends none when they are blank", () => {
    expect(
      mapoAiSearchRequest({
        fields: FIELDS,
        record: {},
        query: "w".repeat(400),
      }).query,
    ).toBe("w".repeat(300));
    expect(
      mapoAiSearchRequest({ fields: FIELDS, record: {}, query: " \n " }),
    ).not.toHaveProperty("query");
  });

  it("sends an empty record for a model that is no object", () => {
    expect(mapoAiSearchRequest({ fields: FIELDS, record: "x" }).record).toEqual(
      {},
    );
  });
});

describe("status, for the web search", () => {
  it("reads where the search is on and the providers that search, nothing it cannot read", () => {
    const status = readMapoAiStatus({
      contract: 3,
      allowed: true,
      admin: false,
      search: "pages",
      providers: [
        { id: "anthropic", models: ["claude-sonnet-5-5"], search: true },
        { id: "ollama", models: ["qwen"], search: "yes" },
      ],
    });

    expect(status?.search).toBe("pages");
    expect(status?.providers).toEqual([
      { id: "anthropic", models: ["claude-sonnet-5-5"], search: true },
      { id: "ollama", models: ["qwen"] },
    ]);
    expect(
      readMapoAiStatus({
        contract: 3,
        allowed: true,
        admin: false,
        search: true,
      })?.search,
    ).toBeUndefined();
  });
});
