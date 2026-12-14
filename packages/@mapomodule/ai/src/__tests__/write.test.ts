import { describe, expect, it } from "vitest";
import type { AnyFieldDescriptor } from "@mapomodule/form/types";
import { composeMapoAiPrompt } from "../runtime/server/prompts/compose";
import { readRunOptions } from "../runtime/server/run/options";
import { MAPO_AI_WRITE_PROMPT_VERSION } from "../runtime/server/prompts/base";
import { compileWriteContract } from "../runtime/shared/contract";
import type {
  AiContractMedium,
  AiWriteContract,
} from "../runtime/shared/contract";
import { aiOptionsFrom } from "../runtime/shared/dialect";
import { buildAiEntity } from "../runtime/shared/entity";
import { mapoAiFieldsSchema } from "../runtime/shared/fill";
import { mapoAiMediaKindsOf } from "../runtime/shared/media";
import { sanitizeWriteAnswer } from "../runtime/shared/sanitize";
import {
  copiedIn,
  placeholdersIn,
  unsourcedIn,
} from "../runtime/shared/writeChecks";
import { expectPortable } from "./portable";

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

/** The backend's limits: the excerpt takes 60 characters. */
const BACKEND = {
  type: "object",
  properties: { excerpt: { type: "string", maxLength: 60 } },
};

const MEDIA: AiContractMedium[] = [
  { ref: "M1", kind: "image", alt: "The dome at night", name: "dome.jpg" },
];

function contractOf(
  keys: readonly string[],
  media: readonly AiContractMedium[] = [],
): AiWriteContract {
  const entity = buildAiEntity(
    { fields: mapoAiFieldsSchema(EVENT), schema: BACKEND },
    { mediaKinds: mapoAiMediaKindsOf(undefined) },
  );
  return compileWriteContract(
    { entity, label: "Event", ...(media.length ? { media } : {}) },
    keys,
  );
}

const MATERIAL = [
  {
    name: "Record",
    text: "Title: Night of the planets\nStarts: 2026-10-02",
  },
  {
    name: "programme.pdf",
    text: "The observatory opens its dome on 2 October 2026 at 21:00. Entry is free for families with children under twelve, and the guided tour lasts about an hour and a half under the open sky.",
  },
];

function material() {
  return {
    source: MATERIAL.map((part) => part.text).join("\n\n"),
    parts: MATERIAL,
  };
}

describe("compileWriteContract", () => {
  it("asks only the texts and media fields named that the AI may write, without quotes", () => {
    const contract = contractOf(
      ["title", "excerpt", "body", "cover", "tags", "starts", "notice"],
      MEDIA,
    );

    expect(contract.task).toBe("write");
    expect(contract.entity.evidence).toBe(false);
    expect(contract.entity.fields.map((field) => field.key)).toEqual([
      "title",
      "excerpt",
      "body",
      "cover",
    ]);
    expect(contract.library.map((field) => field.key)).toEqual(["cover"]);
    expect(contract.media).toEqual(MEDIA);
    expectPortable(contract.schema);
    const properties = contract.schema.properties ?? {};
    expect(Object.keys(properties)).toEqual(["values", "facts", "library"]);
    const facts = properties.facts as {
      items: { properties: Record<string, { enum?: string[] }> };
    };
    expect(facts.items.properties.field?.enum).toEqual([
      "title",
      "excerpt",
      "body",
    ]);
    expect(facts.items.properties.source?.enum).toEqual([
      "material",
      "search",
      "knowledge",
    ]);
  });

  it("asks a media field for the library alone when the source has no medium of its kind", () => {
    const contract = contractOf(["cover"]);

    expect(contract.entity.fields).toEqual([]);
    expect(contract.library).toMatchObject([
      { key: "cover", wire: "cover", choices: [] },
    ]);
    expectPortable(contract.schema);
    expect(Object.keys(contract.schema.properties ?? {})).toEqual([
      "values",
      "library",
    ]);
  });

  it("refuses to compile when no field named may be written", () => {
    expect(() => contractOf(["notice", "tags", "starts"])).toThrow(
      "The AI may write none of the fields asked.",
    );
  });

  it("reads write: false on a descriptor and in a schema", () => {
    expect(aiOptionsFrom({ write: false, hint: " Short. " })).toEqual({
      hint: "Short.",
      write: false,
    });
    expect(aiOptionsFrom({ write: true })).toEqual({});
    const entity = buildAiEntity({
      schema: {
        type: "object",
        properties: {
          notice: { type: "string", "x-mapo-ai": { write: false } },
        },
      },
    });
    expect(entity.fields[0]?.unwritable).toBe(true);
  });
});

describe("sanitizeWriteAnswer", () => {
  const contract = contractOf(["title", "excerpt", "body", "cover"], MEDIA);

  it("keeps each text written, with its facts checked against their sources", () => {
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: {
          title: "A night under the dome",
          excerpt: "",
          body: "The dome opens on **2 October 2026** at 21:00.\n\n![The dome](M1)",
          cover: "M1",
        },
        facts: [
          {
            field: "body",
            fact: "2 October 2026",
            source: "material",
            quote: "on 2 October 2026 at 21:00",
            url: "",
          },
          {
            field: "body",
            fact: "free entry",
            source: "search",
            quote: "",
            url: "https://museum.example/night?utm_source=openai",
          },
          {
            field: "body",
            fact: "opened in 1998",
            source: "knowledge",
            quote: "",
            url: "https://encyclopedia.example/observatory",
          },
          {
            field: "body",
            fact: "a fact without a found quote",
            source: "material",
            quote: "words nobody wrote",
            url: "",
          },
          {
            field: "notice",
            fact: "x",
            source: "material",
            quote: "",
            url: "",
          },
        ],
        library: [],
      },
      {
        ...material(),
        request: "Write the evening for families.",
        searched: ["https://museum.example/night"],
      },
    );

    expect(result.readable).toBe(true);
    expect(result.fields.title).toMatchObject({
      status: "written",
      value: "A night under the dome",
      facts: [],
      checks: {},
    });
    expect(result.fields.excerpt).toEqual({ status: "empty" });
    const body = result.fields.body;
    expect(body).toMatchObject({ status: "written", media: true });
    if (body?.status !== "written") return;
    expect(body.value).toContain("<strong>2 October 2026</strong>");
    expect(body.facts).toEqual([
      {
        fact: "2 October 2026",
        source: "material",
        quote: "on 2 October 2026 at 21:00",
        verified: true,
        at: { part: "programme.pdf" },
      },
      {
        fact: "free entry",
        source: "search",
        url: "https://museum.example/night?utm_source=openai",
        verified: true,
      },
      {
        fact: "opened in 1998",
        source: "knowledge",
        url: "https://encyclopedia.example/observatory",
        verified: false,
      },
      {
        fact: "a fact without a found quote",
        source: "material",
        quote: "words nobody wrote",
        verified: false,
      },
    ]);
    expect(body.checks).toEqual({});
    expect(result.fields.cover).toMatchObject({
      status: "filled",
      value: "M1",
      verified: false,
      media: true,
    });
    expect(result.warnings).toContainEqual({
      kind: "unknown-field",
      path: "$.facts[4]",
      field: "notice",
    });
  });

  it("flags, never changes: a text too long, numbers and links without a source, placeholders, a copied passage", () => {
    const copied =
      "The observatory opens its dome on 2 October 2026 at 21:00. Entry is free for families with children under twelve, and the guided tour lasts about an hour and a half under the open sky.";
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: {
          title: "",
          excerpt:
            "Tickets cost 20 euros: see https://tickets.example/night [link]",
          body: copied,
          cover: "",
        },
        facts: [],
        library: [{ field: "cover", words: " dome  at night " }],
      },
      material(),
    );

    const excerpt = result.fields.excerpt;
    expect(excerpt?.status).toBe("written");
    if (excerpt?.status !== "written") return;
    expect(excerpt.value).toContain("20 euros");
    expect(excerpt.checks).toEqual({
      unsourced: ["20", "https://tickets.example/night"],
      tooLong: { chars: 63, max: 60 },
      placeholders: ["[link]"],
    });
    const body = result.fields.body;
    if (body?.status !== "written") throw new Error("no body");
    expect(body.checks.copied).toEqual([{ words: 36, part: "programme.pdf" }]);
    expect(result.fields.cover).toEqual({
      status: "library",
      words: "dome at night",
    });
  });

  it("reads nothing it cannot use: no values, a fact of another shape, a text that is no text", () => {
    expect(sanitizeWriteAnswer(contract, "nope").readable).toBe(false);
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: { title: 42, excerpt: "", body: "", cover: "M9" },
        facts: [{ field: "body", fact: "x", source: "rumour" }],
        library: "cover",
      },
      material(),
    );
    expect(result.fields.title).toMatchObject({
      status: "discarded",
      reason: "format",
    });
    expect(result.fields.cover).toMatchObject({ status: "discarded" });
    expect(result.warnings).toEqual(
      expect.arrayContaining([
        { kind: "unexpected-shape", path: "$.facts[0]" },
        { kind: "unexpected-shape", path: "$.library" },
      ]),
    );
  });
});

describe("the checks of a written text", () => {
  it("names the numbers and links no source gives, a sourced fact's counting", () => {
    expect(
      unsourcedIn(
        "Since 1998, tickets at 1.200 dollars; see https://a.example/x.",
        ["https://a.example/x"],
        [{ fact: "since 1998", url: "https://wiki.example/o", sourced: true }],
        { texts: ["It costs 1200 dollars."], parts: [] },
      ),
    ).toEqual(["https://a.example/x"]);
  });

  it("finds placeholders, never a link's text", () => {
    expect(
      placeholdersIn(
        "Dear [Name], see [the programme](https://a.example) — Lorem ipsum, TBD, {{date}}.",
      ),
    ).toEqual(["[Name]", "{{date}}", "Lorem ipsum", "TBD"]);
  });

  it("finds a passage of 25 words or more the same as a part", () => {
    const words = Array.from({ length: 30 }, (_, n) => `word${n}`).join(" ");
    expect(
      copiedIn(`New words. ${words} and more.`, [
        { name: "page", text: `Before. ${words}. After.` },
      ]),
    ).toEqual([{ words: 30, part: "page" }]);
    expect(
      copiedIn(words.split(" ").slice(0, 24).join(" "), [{ text: words }]),
    ).toEqual([]);
  });

  it("reads the material once for every text an answer checks, with the same results", () => {
    const words = Array.from({ length: 40 }, (_, at) => `word${at}`);
    const parts = [
      { name: "page", text: words.join(" ") },
      { name: "short", text: "Too short to copy from." },
    ];
    const first = words.slice(0, 30).join(" ");
    const last = words.slice(10, 40).join(" ");

    expect(copiedIn(first, parts)).toEqual([{ words: 30, part: "page" }]);
    expect(copiedIn(last, parts)).toEqual([{ words: 30, part: "page" }]);
    expect(copiedIn("Other words entirely.", parts)).toEqual([]);
    // Numbers read from the same texts once count for every text.
    const material = { texts: ["Opens at 21, costs 12."], parts: [] };
    expect(unsourcedIn("At 21, for 12 and 40.", [], [], material)).toEqual([
      "40",
    ]);
    expect(unsourcedIn("Doors at 21.", [], [], material)).toEqual([]);
  });
});

describe("the prompt of write", () => {
  it("has its own rules and version, the request as layer 5 and the material", () => {
    const contract = contractOf(["body"]);
    const prompt = composeMapoAiPrompt({
      contract,
      parts: [{ kind: "text", name: "Record", text: "Title: Night" }],
      operator: "  Three paragraphs for families.  ",
      mark: "m",
    });

    expect(prompt.version).toBe(MAPO_AI_WRITE_PROMPT_VERSION);
    expect(prompt.instructions).toContain(
      `# Rules (Mapo, write version ${MAPO_AI_WRITE_PROMPT_VERSION})`,
    );
    expect(prompt.instructions).toContain(
      "you list it in `facts` with its source",
    );
    expect(prompt.instructions).toContain("You write the texts of a record of");
    expect(prompt.input).toContain(
      "# The operator's request\n\nWhat to write:",
    );
    expect(prompt.input).toContain("Three paragraphs for families.");
    expect(prompt.input).toContain("# The material");
    expect(prompt.input).toContain(
      'The part named "Record" holds what the record holds now',
    );
    expect(prompt.input).toContain(
      '<<<source m name="Record">>>\nTitle: Night\n<<<end m>>>',
    );
    // Without the record, nothing says what it would be.
    const without = composeMapoAiPrompt({
      contract,
      parts: [{ kind: "text", name: "Testo", text: "The dome opens." }],
      operator: "Three paragraphs.",
      mark: "m",
    });
    expect(without.input).not.toContain('The part named "Record"');
  });
});

describe("the option of write", () => {
  it("is off by default, on with true, and off with what it cannot read", () => {
    const warnings: string[] = [];
    const read = (write: unknown) =>
      readRunOptions({ write }, (message) => warnings.push(message)).write;

    expect(read(undefined)).toBe(false);
    expect(read(true)).toBe(true);
    expect(read("true")).toBe(true);
    expect(read("false")).toBe(false);
    expect(read(false)).toBe(false);
    expect(read("yes")).toBe(false);
    expect(warnings).toEqual([
      "mapo.ai.write is not true or false, so writing texts is off.",
    ]);
    expect(
      readRunOptions({ instructions: { write: "Warm." } }, () => {})
        .instructions.write,
    ).toBe("Warm.");
  });
});
