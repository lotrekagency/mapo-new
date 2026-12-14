import { describe, expect, it, vi } from "vitest";
import type { AnyFieldDescriptor } from "@mapomodule/form/types";
import { MapoAiFillAnswerError } from "../runtime/shared/fill";
import type { MapoAiFillForm } from "../runtime/shared/fill";
import { readMapoAiFillSession } from "../runtime/shared/fillSession";
import {
  MAPO_AI_LIBRARY_REF,
  MapoAiWriteAnswerError,
  mapoAiWritableFields,
  mapoAiWriteCheckLines,
  mapoAiWriteRequest,
  previewMapoAiWrite,
  readMapoAiWriteResponse,
  readMapoAiWrittenMeta,
  runMapoAiWrite,
} from "../runtime/shared/write";

/** An event: texts of every kind, a cover, tags, a date, and a notice the AI never writes. */
const EVENT: AnyFieldDescriptor[] = [
  { key: "title", type: "text", label: "Title" },
  { key: "excerpt", type: "textarea", label: "Excerpt" },
  { key: "body", type: "editor", label: "Body" },
  { key: "cover", type: "media", label: "Cover", attrs: { mime: "image/*" } },
  { key: "tags", type: "combobox", label: "Tags", attrs: { multiple: true } },
  { key: "starts", type: "date", label: "Starts" },
  { key: "notice", type: "textarea", label: "Notice", ai: { write: false } },
];

const BASE = {
  provider: { id: "mock", model: "mock" },
  prompt: 1,
  usage: { inputTokens: 100, outputTokens: 40 },
};

/** An answer of `run` to a request of `write`, with `fields` as its outcomes. */
function written(
  fields: Record<string, unknown>,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    task: "write",
    status: "answered",
    result: { readable: true, fields, warnings: [] },
    ...BASE,
    ...extra,
  };
}

/** A form of plain keys, empty unless `values` holds them. */
function form(values: Record<string, unknown> = {}): MapoAiFillForm {
  return {
    pathOf: (key) => key,
    read: (path) => values[path],
  };
}

const EXCERPT = {
  status: "written",
  value: "An evening at the museum to look at the sky.",
  facts: [
    {
      fact: "The evening is on 2 October.",
      source: "material",
      quote: "2 October",
      verified: true,
      at: { part: "programme.pdf", page: 2 },
    },
    {
      fact: "The museum opened in 1998.",
      source: "knowledge",
      url: "https://wiki.example/museum",
      verified: false,
    },
  ],
  checks: {
    unsourced: ["20 euro"],
    tooLong: { chars: 68, max: 60 },
    copied: [{ words: 31, part: "museum.example" }],
  },
};

describe("the request of write", () => {
  it("is a fill's with the task, the fields once each, the record's plain values when asked and the search", () => {
    const request = mapoAiWriteRequest({
      fields: EVENT,
      source: [
        { kind: "text", text: "  " },
        { kind: "text", name: "programme.pdf", text: "2 October" },
      ],
      instructions: "Three paragraphs for families.",
      provider: { id: "mock", model: "mock" },
      write: {
        fields: ["excerpt", "body", "excerpt"],
        record: true,
        search: true,
      },
      record: {
        title: "Night of the planets",
        tags: ["sky"],
        secret: { a: 1 },
      },
    });

    expect(request).toMatchObject({
      task: "write",
      existing: false,
      instructions: "Three paragraphs for families.",
      provider: { id: "mock", model: "mock" },
      write: {
        fields: ["excerpt", "body"],
        record: {
          title: "Night of the planets",
          tags: ["sky"],
          secret: { a: 1 },
        },
        search: true,
      },
    });
    // A blank part goes nowhere: the request and the record are material.
    expect(request.parts).toEqual([
      { kind: "text", name: "programme.pdf", text: "2 October" },
    ]);
  });

  it("sends the record in the form's language: a translatable text as the form shows it, the others whole", () => {
    const fields: AnyFieldDescriptor[] = [
      { key: "title", type: "text", label: "Title", translatable: true },
      { key: "body", type: "editor", label: "Body", translatable: true },
      { key: "booking", type: "url", label: "Booking", synci18n: true },
      { key: "venue", type: "fks", label: "Venue" },
    ];
    const notes = "x".repeat(25_000);

    const request = mapoAiWriteRequest({
      fields,
      source: "",
      language: "it",
      instructions: "Un sommario.",
      write: { fields: ["body"], record: true },
      record: {
        title: "",
        translations: {
          it: {
            title: "La notte dei pianeti",
            body: "<p>Testo</p>",
            booking: "https://museo.example/it",
          },
          en: { title: "The night of the planets" },
        },
        venue: 4,
        speakers: [{ name: "Anna" }],
        notes,
      },
    });

    // Every language but the form's stays home, and so does a list of
    // objects; a text keeps 20,000 characters, which the gateway cuts.
    expect(request.write.record).toEqual({
      title: "La notte dei pianeti",
      body: "<p>Testo</p>",
      booking: "https://museo.example/it",
      venue: 4,
      notes: "x".repeat(20_000),
    });
  });

  it("sends no record and no search unless asked", () => {
    const request = mapoAiWriteRequest({
      fields: EVENT,
      source: "",
      instructions: "A summary.",
      write: { fields: ["excerpt"] },
      record: { title: "Night of the planets" },
    });

    expect(request.write).toEqual({ fields: ["excerpt"] });
    expect(request.parts).toEqual([]);
  });
});

describe("the answer of write, read as outside data", () => {
  it("makes each text written a value that waits, never verified, with its facts and checks beside it", () => {
    const answer = readMapoAiWriteResponse(
      written(
        {
          excerpt: EXCERPT,
          body: {
            status: "written",
            value: "<p>The dome at night.</p>",
            media: true,
            facts: [],
            checks: {},
          },
          cover: { status: "library", words: "  planetarium\n night " },
          title: { status: "empty" },
        },
        {
          sources: [
            { url: "https://museum.example/night", title: "The night" },
            { url: "javascript:alert(1)" },
          ],
        },
      ),
    );

    expect(answer?.status).toBe("answered");
    if (answer?.status !== "answered" || answer.task !== "write") return;
    expect(answer.result.fields.excerpt).toEqual({
      status: "filled",
      value: EXCERPT.value,
      verified: false,
      quotes: [],
    });
    expect(answer.result.fields.body).toMatchObject({ media: true });
    expect(answer.result.fields.title).toEqual({ status: "empty" });
    expect(answer.result.fields).not.toHaveProperty("cover");
    expect(answer.written.excerpt).toEqual({
      facts: [
        {
          fact: "The evening is on 2 October.",
          source: "material",
          quote: "2 October",
          verified: true,
          at: { part: "programme.pdf", page: 2 },
        },
        {
          fact: "The museum opened in 1998.",
          source: "knowledge",
          url: "https://wiki.example/museum",
          verified: false,
        },
      ],
      checks: EXCERPT.checks,
    });
    expect(answer.library).toEqual({ cover: "planetarium night" });
    expect(answer.sources).toEqual([
      { url: "https://museum.example/night", title: "The night" },
    ]);
  });

  it("leaves out a fact or a check it cannot read, and a key that would reach a prototype", () => {
    const answer = readMapoAiWriteResponse(
      written({
        excerpt: {
          status: "written",
          value: "A text.",
          facts: [
            { fact: "No source.", verified: true },
            { fact: "  ", source: "material" },
            { fact: "A link.", source: "search", url: "ftp://files.example" },
            "not a fact",
          ],
          checks: {
            unsourced: [3, "12"],
            tooLong: { chars: -1, max: 60 },
            copied: [{ words: "31" }, { words: 25 }],
          },
        },
        ["__proto__"]: { status: "written", value: "x", facts: [], checks: {} },
      }),
    );

    if (answer?.status !== "answered" || answer.task !== "write") {
      throw new Error("Not an answer of write");
    }
    expect(answer.written.excerpt).toEqual({
      facts: [{ fact: "A link.", source: "search", verified: false }],
      checks: { unsourced: ["12"], copied: [{ words: 25 }] },
    });
    expect(Object.getPrototypeOf(answer.written)).toBe(Object.prototype);
  });

  it("reads a refusal, and nothing that is no answer of write", () => {
    expect(
      readMapoAiWriteResponse({
        task: "write",
        status: "refused",
        refusal: "No.",
        ...BASE,
      }),
    ).toMatchObject({ task: "write", status: "refused", refusal: "No." });
    expect(readMapoAiWriteResponse(written({}, { task: "fill" }))).toBe(
      undefined,
    );
    expect(readMapoAiWriteResponse("an answer")).toBe(undefined);
  });
});

describe("runMapoAiWrite", () => {
  it("posts the request to run and plans each text as a value to confirm, with what write says of it", async () => {
    const post = vi.fn(async () => written({ excerpt: EXCERPT }));

    const answer = await runMapoAiWrite(
      {
        fields: EVENT,
        source: "",
        instructions: "A summary.",
        write: { fields: ["excerpt"], record: true },
        record: { title: "Night" },
        form: form(),
      },
      { post },
    );

    expect(post).toHaveBeenCalledWith(
      "/_mapo/ai/run",
      expect.objectContaining({
        task: "write",
        write: { fields: ["excerpt"], record: { title: "Night" } },
      }),
      { signal: undefined },
    );
    expect(answer.entries).toHaveLength(1);
    expect(answer.entries[0]).toMatchObject({
      key: "excerpt",
      action: "confirm",
      written: { checks: { tooLong: { chars: 68, max: 60 } } },
    });
  });

  it("makes a media field's words for the library a medium that waits for the operator's pick", async () => {
    const fields: AnyFieldDescriptor[] = [
      ...EVENT,
      { key: "gallery", type: "media-m2m", label: "Gallery" },
    ];
    const post = vi.fn(async () =>
      written({
        cover: { status: "library", words: "planetarium night" },
        gallery: { status: "library", words: "dome" },
        missing: { status: "library", words: "no such field" },
      }),
    );

    const answer = await runMapoAiWrite(
      {
        fields,
        source: "",
        instructions: "A cover.",
        write: { fields: ["cover", "gallery"] },
        form: form(),
      },
      { post },
    );

    const byKey = Object.fromEntries(
      answer.entries.map((entry) => [entry.key, entry]),
    );
    expect(Object.keys(byKey).sort()).toEqual(["cover", "gallery"]);
    expect(byKey.cover).toMatchObject({
      action: "confirm",
      outcome: {
        status: "filled",
        value: MAPO_AI_LIBRARY_REF,
        verified: false,
        media: true,
      },
      written: { facts: [], checks: {}, library: "planetarium night" },
    });
    expect(byKey.gallery?.outcome).toMatchObject({
      value: [MAPO_AI_LIBRARY_REF],
    });
  });

  it("rejects an answer it cannot read", async () => {
    const post = vi.fn(async () => ({ task: "write" }));

    await expect(
      runMapoAiWrite(
        {
          fields: EVENT,
          source: "",
          instructions: "A summary.",
          write: { fields: ["excerpt"] },
          form: form(),
        },
        { post },
      ),
    ).rejects.toBeInstanceOf(MapoAiWriteAnswerError);
  });
});

describe("previewMapoAiWrite", () => {
  it("asks run/preview with the request of write, and reads its answer", async () => {
    const post = vi.fn(async () => ({
      task: "write",
      provider: { id: "mock", model: "mock" },
      prompt: 1,
      instructions: "Rules",
      operator: "A summary.",
      parts: [{ name: "Record", chars: 27 }],
      entities: [],
    }));

    const preview = await previewMapoAiWrite(
      {
        fields: EVENT,
        source: "",
        instructions: "A summary.",
        write: { fields: ["excerpt"], record: true },
        record: { title: "Night" },
      },
      { post },
    );

    expect(post).toHaveBeenCalledWith(
      "/_mapo/ai/run/preview",
      expect.objectContaining({ task: "write" }),
      { signal: undefined },
    );
    expect(preview).toMatchObject({ task: "write", operator: "A summary." });
  });

  it("rejects an answer that is no preview", async () => {
    const post = vi.fn(async () => ({ task: "write" }));

    await expect(
      previewMapoAiWrite(
        {
          fields: EVENT,
          source: "",
          instructions: "A summary.",
          write: { fields: ["excerpt"] },
        },
        { post },
      ),
    ).rejects.toBeInstanceOf(MapoAiFillAnswerError);
  });
});

describe("mapoAiWritableFields", () => {
  it("lists the texts of one value and the media fields, in the form's order, never one with write: false", () => {
    const keys = mapoAiWritableFields({ fields: EVENT }).map(
      (field) => field.key,
    );

    expect(keys).toEqual(["title", "excerpt", "body", "cover"]);
  });

  it("reads write: false and the limits from the backend's schema too", () => {
    const fields = mapoAiWritableFields({
      fields: EVENT,
      schema: {
        type: "object",
        properties: {
          excerpt: { type: "string", maxLength: 60 },
          title: { type: "string", "x-mapo-ai": { write: false } },
        },
      },
    });

    expect(fields.map((field) => field.key)).toEqual([
      "excerpt",
      "body",
      "cover",
    ]);
    expect(fields[0]?.constraints.maxLength).toBe(60);
  });
});

describe("mapoAiWriteCheckLines", () => {
  const t = (key: string, params: Record<string, unknown> = {}) =>
    `${key} ${JSON.stringify(params)}`;

  it("writes a line for each check that found something, naming five items at most", () => {
    const lines = mapoAiWriteCheckLines(
      {
        unsourced: ["1", "2", "3", "4", "5", "6"],
        tooLong: { chars: 68, max: 60 },
        tooShort: { chars: 12, min: 40 },
        placeholders: ["[DATE]"],
        copied: [{ words: 31, part: "museum.example" }, { words: 26 }],
      },
      t,
    );

    expect(lines).toEqual([
      'mapo.ai.fill.written.unsourced {"items":"1, 2, 3, 4, 5"}',
      'mapo.ai.fill.written.tooLong {"chars":68,"max":60}',
      'mapo.ai.fill.written.tooShort {"chars":12,"min":40}',
      'mapo.ai.fill.written.placeholders {"items":"[DATE]"}',
      'mapo.ai.fill.written.copied {"words":31,"part":"museum.example"}',
      'mapo.ai.fill.written.copiedMaterial {"words":26}',
    ]);
    expect(mapoAiWriteCheckLines({}, t)).toEqual([]);
  });
});

describe("a text written in a kept session", () => {
  it("comes back with its facts and checks, read as outside data", () => {
    const session = readMapoAiFillSession({
      format: 4,
      rounds: 1,
      answers: [
        { round: 1, provider: { id: "mock", model: "mock" }, prompt: 1, at: 1 },
      ],
      fields: [
        {
          key: "excerpt",
          path: "excerpt",
          outcome: {
            status: "filled",
            value: "A text.",
            verified: false,
            quotes: [],
          },
          action: "confirm",
          replaces: false,
          shown: true,
          applied: false,
          undoable: false,
          round: 1,
          written: {
            facts: [
              { fact: "On 2 October.", source: "material", verified: true },
              "x",
            ],
            checks: { placeholders: ["[DATE]"], tooLong: "long" },
          },
          writes: [],
        },
      ],
    });

    expect(session?.fields[0]?.written).toEqual({
      facts: [{ fact: "On 2 October.", source: "material", verified: true }],
      checks: { placeholders: ["[DATE]"] },
    });
    expect(readMapoAiWrittenMeta("not meta")).toBe(undefined);
    expect(
      readMapoAiWrittenMeta({ library: "  planetarium\n night ", facts: [] }),
    ).toEqual({ facts: [], checks: {}, library: "planetarium night" });
  });
});
