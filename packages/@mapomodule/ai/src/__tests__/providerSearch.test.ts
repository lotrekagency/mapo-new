import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JSONSchema } from "@mapomodule/utils";
import { createAnthropicProvider } from "../runtime/server/providers/anthropic";
import { createOpenAiProvider } from "../runtime/server/providers/openai";
import {
  searchDomainsOf,
  searchFoundOf,
  searchResultOf,
} from "../runtime/server/providers/search";
import { MapoAiProviderError } from "../runtime/server/providers/types";
import type {
  MapoAiProviderRequest,
  MapoAiProviderSearch,
} from "../runtime/server/providers/types";
import { fakeServer, json, providerRequest, streamed } from "./servers";
import type { Served } from "./servers";

/** The answer of a call that finds pages: the pages the model proposes. */
const PAGES_SCHEMA: JSONSchema = {
  type: "object",
  properties: {
    pages: {
      type: "array",
      items: {
        type: "object",
        properties: { url: { type: "string" }, why: { type: "string" } },
        required: ["url", "why"],
        additionalProperties: false,
      },
    },
  },
  required: ["pages"],
  additionalProperties: false,
};

const FESTIVAL = "https://festival.example/autumn-2026";
const PRESS = "https://news.example/autumn-festival";
const PAGES = {
  pages: [{ url: FESTIVAL, why: "The festival's own page." }],
};

/** A call that searches, as the gateway asks it. */
function searchRequest(
  model: string,
  search: MapoAiProviderSearch = { maxSearches: 3 },
): MapoAiProviderRequest {
  return {
    ...providerRequest({ model, source: "Record\ntitle: Autumn festival" }),
    task: "search",
    schema: PAGES_SCHEMA,
    search,
  };
}

const SSE = { headers: { "content-type": "text/event-stream" } };

/** A stream of the events given. */
function events(...values: Record<string, unknown>[]): Response {
  return streamed(
    values
      .map(
        (value) =>
          `event: ${String(value.type)}\ndata: ${JSON.stringify(value)}\n\n`,
      )
      .join(""),
    SSE,
    48,
  );
}

/** A new address for each provider: they remember the parameters a model refused. */
let servers = 0;
function anthropic(answers: Record<string, Served[]>) {
  servers += 1;
  const server = fakeServer(answers);
  const provider = createAnthropicProvider({
    baseURL: `https://search-${servers}.test/v1`,
    apiKey: "sk-ant-test-key",
    fetch: server.fetch,
  });
  return { provider, ...server };
}
function openai(answers: Record<string, Served[]>) {
  servers += 1;
  const server = fakeServer(answers);
  const provider = createOpenAiProvider({
    baseURL: `https://search-${servers}.test/v1`,
    apiKey: "sk-test-key",
    fetch: server.fetch,
  });
  return { provider, ...server };
}

/** The body of a call, as a record. */
function bodyOf(call: { body: unknown } | undefined): Record<string, unknown> {
  const body = call?.body;
  if (typeof body !== "object" || body === null) throw new Error("No body");
  return body as Record<string, unknown>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

// ─── Anthropic ───────────────────────────────────────────────────────────────

const MESSAGES = "/v1/messages";
const OPUS = "claude-opus-5-5";

/**
 * A turn that searches twice: a query in pieces and a whole one, a list of
 * pages with an address that is not of the web and the same page twice,
 * a search that failed, and the answer after the searches.
 */
function searchingTurn(
  stop = "end_turn",
  answer = JSON.stringify(PAGES),
): Response {
  return events(
    {
      type: "message_start",
      message: { model: OPUS, usage: { input_tokens: 1200, output_tokens: 1 } },
    },
    {
      type: "content_block_start",
      index: 0,
      content_block: { type: "text", text: "" },
    },
    {
      type: "content_block_delta",
      index: 0,
      delta: { type: "text_delta", text: "I'll search for the festival. " },
    },
    { type: "content_block_stop", index: 0 },
    {
      type: "content_block_start",
      index: 1,
      content_block: {
        type: "server_tool_use",
        id: "srvtoolu_1",
        name: "web_search",
        input: {},
      },
    },
    {
      type: "content_block_delta",
      index: 1,
      delta: { type: "input_json_delta", partial_json: '{"query": "Autumn ' },
    },
    {
      type: "content_block_delta",
      index: 1,
      delta: { type: "input_json_delta", partial_json: 'festival 2026"}' },
    },
    { type: "content_block_stop", index: 1 },
    {
      type: "content_block_start",
      index: 2,
      content_block: {
        type: "web_search_tool_result",
        tool_use_id: "srvtoolu_1",
        content: [
          {
            type: "web_search_result",
            url: FESTIVAL,
            title: "Autumn  festival\n2026",
            page_age: "October 2, 2026",
            encrypted_content: "EqgfCio",
          },
          {
            type: "web_search_result",
            url: "javascript:alert(1)",
            title: "Not a page",
          },
          {
            type: "web_search_result",
            url: `${FESTIVAL}#program`,
            title: "Program",
          },
        ],
      },
    },
    { type: "content_block_stop", index: 2 },
    {
      type: "content_block_start",
      index: 3,
      content_block: {
        type: "server_tool_use",
        id: "srvtoolu_2",
        name: "web_search",
        input: { query: "autumn festival press" },
      },
    },
    { type: "content_block_stop", index: 3 },
    {
      type: "content_block_start",
      index: 4,
      content_block: {
        type: "web_search_tool_result",
        tool_use_id: "srvtoolu_2",
        content: [{ type: "web_search_result", url: PRESS, title: "Press" }],
      },
    },
    { type: "content_block_stop", index: 4 },
    {
      type: "content_block_start",
      index: 5,
      content_block: {
        type: "web_search_tool_result",
        tool_use_id: "srvtoolu_3",
        content: {
          type: "web_search_tool_result_error",
          error_code: "max_uses_exceeded",
        },
      },
    },
    { type: "content_block_stop", index: 5 },
    {
      type: "content_block_start",
      index: 6,
      content_block: { type: "text", text: "" },
    },
    {
      type: "content_block_delta",
      index: 6,
      delta: { type: "text_delta", text: answer },
    },
    { type: "content_block_stop", index: 6 },
    {
      type: "message_delta",
      delta: { stop_reason: stop },
      usage: {
        output_tokens: 300,
        server_tool_use: { web_search_requests: 2 },
      },
    },
    { type: "message_stop" },
  );
}

describe("the anthropic provider's web search", () => {
  it("says it searches", () => {
    expect(anthropic({}).provider.capabilities.search).toBe(true);
  });

  it("gives the model the web search, capped, with the answer's schema in the prompt", async () => {
    const { provider, calls } = anthropic({ [MESSAGES]: [searchingTurn()] });
    const request = searchRequest(OPUS, {
      maxSearches: 3,
      blockedDomains: ["kept-out.example"],
    });

    await provider.run(request);

    const body = bodyOf(calls[0]);
    expect(body.tools).toEqual([
      {
        type: "web_search_20250305",
        name: "web_search",
        max_uses: 3,
        blocked_domains: ["kept-out.example"],
      },
    ]);
    // No grammar with the search: the schema is in the prompt.
    expect(body.output_config).toEqual({ effort: "low" });
    expect(JSON.stringify(body.system)).toContain("The answer's JSON schema");
    expect(calls).toHaveLength(1);
  });

  it("searches only the operator's site when one is given, without the kept-out list", async () => {
    const { provider, calls } = anthropic({ [MESSAGES]: [searchingTurn()] });

    await provider.run(
      searchRequest(OPUS, {
        maxSearches: 2,
        allowedDomains: ["festival.example"],
        blockedDomains: ["kept-out.example"],
      }),
    );

    expect(bodyOf(calls[0]).tools).toEqual([
      {
        type: "web_search_20250305",
        name: "web_search",
        max_uses: 2,
        allowed_domains: ["festival.example"],
      },
    ]);
  });

  it("reads the queries and the pages from the search's blocks, and the searches from the usage", async () => {
    const { provider } = anthropic({ [MESSAGES]: [searchingTurn()] });

    const answer = await provider.run(searchRequest(OPUS));

    expect(answer).toEqual({
      status: "answered",
      output: PAGES,
      usage: { inputTokens: 1200, outputTokens: 300, searches: 2 },
      search: {
        queries: ["Autumn festival 2026", "autumn festival press"],
        results: [
          {
            url: FESTIVAL,
            title: "Autumn festival 2026",
            date: "October 2, 2026",
          },
          { url: PRESS, title: "Press" },
        ],
        searches: 2,
      },
    });
  });

  it("keeps the pages found when Anthropic pauses the turn, with what the model wrote", async () => {
    const { provider, calls } = anthropic({
      [MESSAGES]: [searchingTurn("pause_turn", "")],
    });

    const answer = await provider.run(searchRequest(OPUS));

    expect(calls).toHaveLength(1);
    expect(answer.status).toBe("answered");
    if (answer.status !== "answered") return;
    expect(answer.output).toBe("I'll search for the festival. ");
    expect(answer.search?.results.map((page) => page.url)).toEqual([
      FESTIVAL,
      PRESS,
    ]);
  });

  it("keeps the searches a call made before its stream broke", async () => {
    const turn = searchingTurn();
    const text = (await turn.text()).replace(
      /event: content_block_start\ndata: \{"type":"content_block_start","index":6[\s\S]*$/,
      `event: error\ndata: ${JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } })}\n\n`,
    );
    const { provider } = anthropic({
      [MESSAGES]: [
        streamed(
          text.replace(
            '"output_tokens":1}}}',
            '"output_tokens":1,"server_tool_use":{"web_search_requests":2}}}}',
          ),
          SSE,
        ),
      ],
    });

    const thrown = await provider.run(searchRequest(OPUS)).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(thrown).toBeInstanceOf(MapoAiProviderError);
    expect((thrown as MapoAiProviderError).usage?.searches).toBe(2);
  });

  it("gives no search, nor its blocks, to a call without one", async () => {
    const { provider, calls } = anthropic({ [MESSAGES]: [searchingTurn()] });

    const answer = await provider.run(providerRequest({ model: OPUS }));

    expect(bodyOf(calls[0])).not.toHaveProperty("tools");
    expect(answer).not.toHaveProperty("search");
  });
});

// ─── OpenAI ──────────────────────────────────────────────────────────────────

const RESPONSES = "/v1/responses";
const GPT = "gpt-6.1-sol";

/**
 * A response that searched twice and opened a page, with the answer in a
 * block of code and the citations of two pages.
 */
function searchedResponse(): Response {
  const answer = `Here are the pages:\n\`\`\`json\n${JSON.stringify(PAGES)}\n\`\`\``;
  return events(
    { type: "response.output_text.delta", delta: answer },
    {
      type: "response.completed",
      response: {
        status: "completed",
        usage: { input_tokens: 5000, output_tokens: 400 },
        output: [
          {
            type: "web_search_call",
            status: "completed",
            action: {
              type: "search",
              query: "Autumn festival 2026",
              sources: [
                { type: "url", url: FESTIVAL },
                { type: "url", url: "ftp://files.example/program" },
              ],
            },
          },
          {
            type: "web_search_call",
            status: "completed",
            action: { type: "open_page", url: FESTIVAL },
          },
          {
            type: "web_search_call",
            status: "completed",
            action: {
              type: "search",
              queries: ["autumn festival press", "Autumn festival 2026"],
              sources: [{ type: "url", url: `${FESTIVAL}#program` }],
            },
          },
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: answer,
                annotations: [
                  {
                    type: "url_citation",
                    url: FESTIVAL,
                    title: "Autumn festival",
                  },
                  { type: "url_citation", url: PRESS, title: "Press" },
                ],
              },
            ],
          },
        ],
      },
    },
  );
}

describe("the openai provider's web search", () => {
  it("says it searches", () => {
    expect(openai({}).provider.capabilities.search).toBe(true);
  });

  it("gives the model the web search with its sites and cap, and the schema in the prompt instead of text.format", async () => {
    const { provider, calls } = openai({ [RESPONSES]: [searchedResponse()] });

    await provider.run(
      searchRequest(GPT, {
        maxSearches: 4,
        allowedDomains: ["festival.example"],
      }),
    );

    const body = bodyOf(calls[0]);
    expect(body.tools).toEqual([
      {
        type: "web_search",
        filters: { allowed_domains: ["festival.example"] },
      },
    ]);
    expect(body.include).toEqual(["web_search_call.action.sources"]);
    expect(body.max_tool_calls).toBe(4);
    expect(body).not.toHaveProperty("text");
    expect(JSON.stringify(body.input)).toContain("The answer's JSON schema");
    expect(body.store).toBe(false);
  });

  it("reads the queries, the pages and the searches from the response, and the titles from the citations", async () => {
    const { provider } = openai({ [RESPONSES]: [searchedResponse()] });

    const answer = await provider.run(searchRequest(GPT));

    expect(answer).toEqual({
      status: "answered",
      output: PAGES,
      usage: { inputTokens: 5000, outputTokens: 400, searches: 2 },
      search: {
        queries: ["Autumn festival 2026", "autumn festival press"],
        results: [
          { url: FESTIVAL, title: "Autumn festival" },
          { url: PRESS, title: "Press" },
        ],
        searches: 2,
      },
    });
  });

  it("asks again without max_tool_calls when the model does not take it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { provider, calls } = openai({
      [RESPONSES]: [
        json(
          { error: { message: "Unknown parameter: 'max_tool_calls'." } },
          400,
        ),
        searchedResponse(),
      ],
    });

    const answer = await provider.run(searchRequest(GPT));

    expect(answer.status).toBe("answered");
    expect(bodyOf(calls[1])).not.toHaveProperty("max_tool_calls");
    expect(bodyOf(calls[1]).tools).toBeDefined();
  });

  it("keeps the structured outputs, and no tool, for a call without a search", async () => {
    const { provider, calls } = openai({ [RESPONSES]: [searchedResponse()] });

    const answer = await provider.run(providerRequest({ model: GPT }));

    const body = bodyOf(calls[0]);
    expect(body).not.toHaveProperty("tools");
    expect(body).not.toHaveProperty("include");
    expect(body).toHaveProperty("text.format.type", "json_schema");
    expect(answer).not.toHaveProperty("search");
  });
});

// ─── The mock ────────────────────────────────────────────────────────────────

describe("the mock's web search", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  async function mockWithFixture() {
    const mock = await import("../runtime/server/providers/mock");
    mock.registerMapoAiMockFixtures([
      {
        name: "festival",
        answer: PAGES,
        search: {
          queries: ["Autumn festival 2026", "autumn festival press"],
          results: [
            { url: FESTIVAL, title: "Autumn festival", date: "2026-10-02" },
            { url: "https://www.news.example/autumn", title: "Press" },
          ],
        },
      },
    ]);
    return mock.mockProvider;
  }

  function mockRequest(search?: MapoAiProviderSearch): MapoAiProviderRequest {
    const asked = {
      ...providerRequest({ model: "mock", source: "#mock:fixture=festival" }),
      task: "search" as const,
      schema: PAGES_SCHEMA,
    };
    return search ? { ...asked, search } : asked;
  }

  it("finds its fixture's pages, a search for each query", async () => {
    const provider = await mockWithFixture();

    const answer = await provider.run(mockRequest({ maxSearches: 5 }));

    expect(provider.capabilities.search).toBe(true);
    expect(answer).toMatchObject({
      status: "answered",
      output: PAGES,
      usage: { searches: 2 },
      search: {
        queries: ["Autumn festival 2026", "autumn festival press"],
        searches: 2,
      },
    });
    expect(answer.search?.results).toHaveLength(2);
  });

  it("finds the fixture a search's words name, outside the record", async () => {
    const provider = await mockWithFixture();
    const asked = mockRequest({ maxSearches: 5 });
    const request: MapoAiProviderRequest = {
      ...asked,
      parts: [{ kind: "text", text: "Title: Autumn festival" }],
      prompt: {
        ...asked.prompt,
        input:
          'Search for these words first: "Autumn festival #mock:fixture=festival".\n\nTitle: Autumn festival',
      },
    };

    const answer = await provider.run(request);

    expect(answer).toMatchObject({ status: "answered", output: PAGES });
    expect(answer.search?.results).toHaveLength(2);
  });

  it("keeps to the call's sites and cap", async () => {
    const provider = await mockWithFixture();

    const only = await provider.run(
      mockRequest({ maxSearches: 1, allowedDomains: ["festival.example"] }),
    );
    const without = await provider.run(
      mockRequest({ maxSearches: 5, blockedDomains: ["news.example"] }),
    );

    expect(only.search).toEqual({
      queries: ["Autumn festival 2026"],
      results: [
        { url: FESTIVAL, title: "Autumn festival", date: "2026-10-02" },
      ],
      searches: 1,
    });
    expect(without.search?.results.map((page) => page.url)).toEqual([FESTIVAL]);
  });

  it("finds nothing without a fixture, and searches nothing without a search", async () => {
    const mock = await import("../runtime/server/providers/mock");
    const plain = {
      ...providerRequest({ model: "mock", source: "Record\ntitle: Nothing" }),
      task: "search" as const,
      schema: PAGES_SCHEMA,
    };

    const found = await mock.mockProvider.run({
      ...plain,
      search: { maxSearches: 3 },
    });
    const filled = await mock.mockProvider.run(
      providerRequest({ model: "mock" }),
    );

    expect(found).toMatchObject({
      status: "answered",
      output: { pages: [] },
      search: { queries: [], results: [], searches: 1 },
    });
    expect(filled).not.toHaveProperty("search");
    expect(filled.usage).not.toHaveProperty("searches");
  });

  it("refuses a fixture whose search has no results", async () => {
    const mock = await import("../runtime/server/providers/mock");

    expect(() =>
      mock.registerMapoAiMockFixtures([
        {
          name: "broken",
          answer: PAGES,
          search: {} as { results: [] },
        },
      ]),
    ).toThrow(/search without its results/);
  });
});

// ─── What the providers share ────────────────────────────────────────────────

describe("the search's shared reading", () => {
  it("tells a provider only the operator's site when there is one, else the kept-out hosts, a hundred at most", () => {
    const many = Array.from({ length: 120 }, (_, n) => `site-${n}.example`);

    expect(
      searchDomainsOf({
        maxSearches: 1,
        allowedDomains: ["one.example"],
        blockedDomains: ["two.example"],
      }),
    ).toEqual({ allowed: ["one.example"] });
    expect(
      searchDomainsOf({ maxSearches: 1, blockedDomains: many }).blocked,
    ).toHaveLength(100);
    expect(searchDomainsOf({ maxSearches: 1, allowedDomains: [] })).toEqual({});
  });

  it("reads a page only with an address of the web, without credentials", () => {
    expect(searchResultOf("https://a.example/p", " A\ntitle ", "2026")).toEqual(
      {
        url: "https://a.example/p",
        title: "A title",
        date: "2026",
      },
    );
    expect(searchResultOf("http://a.example")).toEqual({
      url: "http://a.example/",
    });
    for (const url of [
      "javascript:alert(1)",
      "data:text/html,x",
      "https://user:pass@a.example/",
      "not an address",
      42,
      `https://a.example/${"x".repeat(2100)}`,
    ]) {
      expect(searchResultOf(url)).toBeUndefined();
    }
  });

  it("keeps each query and each page once, the first title and date given, and whole searches", () => {
    const found = searchFoundOf({
      queries: ["a", " a ", 3, "b", ""],
      results: [
        searchResultOf("https://a.example/p#one"),
        undefined,
        searchResultOf("https://a.example/p#two", "A", "2026"),
        searchResultOf("https://b.example/", "B"),
      ],
      searches: 2.5,
    });

    expect(found).toEqual({
      queries: ["a", "b"],
      results: [
        { url: "https://a.example/p#one", title: "A", date: "2026" },
        { url: "https://b.example/", title: "B" },
      ],
      searches: 0,
    });
  });

  it("keeps a page once when a citation adds utm_ parameters to its address", () => {
    const found = searchFoundOf({
      queries: [],
      results: [
        searchResultOf("https://a.example/p?id=1&q=a%20b"),
        searchResultOf("https://b.example/"),
        searchResultOf("https://a.example/p?id=1&q=a+b&utm_source=openai", "A"),
        searchResultOf("https://b.example/?UTM_Medium=x#top", "B"),
        searchResultOf("https://a.example/p?id=2&utm_source=openai", "Two"),
      ],
      searches: 1,
    });

    expect(found.results).toEqual([
      { url: "https://a.example/p?id=1&q=a%20b", title: "A" },
      { url: "https://b.example/", title: "B" },
      { url: "https://a.example/p?id=2&utm_source=openai", title: "Two" },
    ]);
  });

  it("keeps fifty pages and twenty queries at most", () => {
    const found = searchFoundOf({
      queries: Array.from({ length: 30 }, (_, n) => `query ${n}`),
      results: Array.from({ length: 60 }, (_, n) =>
        searchResultOf(`https://site.example/${n}`),
      ),
      searches: 3,
    });

    expect(found.queries).toHaveLength(20);
    expect(found.results).toHaveLength(50);
    expect(found.searches).toBe(3);
  });
});
