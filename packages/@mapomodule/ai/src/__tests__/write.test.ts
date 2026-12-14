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
  mapoAiWrittenPieces,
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

/** A contract with a title of 200, an excerpt of 40 to 300 with both hints, and a body. */
function writerContract(): AiWriteContract {
  const entity = buildAiEntity({
    fields: mapoAiFieldsSchema([
      { key: "title", type: "text", label: "Title", required: true },
      {
        key: "excerpt",
        type: "textarea",
        label: "Excerpt",
        ai: {
          hint: "In the source's own words.",
          writeHint: "Two sentences for families.",
        },
      },
      { key: "body", type: "editor", label: "Body" },
    ]),
    schema: {
      type: "object",
      properties: {
        title: { type: "string", maxLength: 200 },
        excerpt: { type: "string", maxLength: 300, minLength: 40 },
      },
    },
  });
  return compileWriteContract({ entity, label: "Event" }, [
    "title",
    "excerpt",
    "body",
  ]);
}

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
      items: {
        properties: Record<
          string,
          { enum?: string[]; items?: { enum?: string[] } }
        >;
      };
    };
    // One fact, with every text that states it.
    expect(facts.items.properties.fields?.items?.enum).toEqual([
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

  it("describes each text for a writer: its job, a length to aim at, its language, never an extractor's rule", () => {
    const contract = writerContract();
    const description = (wire: string): string =>
      String(
        contract.schema.properties?.values?.properties?.[wire]?.description,
      );

    const title = description("title");
    expect(title).toContain("One line of plain text, no line break");
    expect(title).toContain("At most 200 characters: stay well below it.");
    expect(title).toContain(
      "Write it in the language of the operator's request.",
    );
    expect(title).toContain("The operator asked for it: write it.");
    for (const wire of ["title", "excerpt", "body"]) {
      expect(description(wire)).not.toContain(
        "when the source does not give it",
      );
      expect(description(wire)).not.toContain("rather than guess");
      expect(description(wire)).not.toContain("to reach a minimum");
    }
    // The hint for Write takes the place of the hint for Extract.
    const excerpt = description("excerpt");
    expect(excerpt).toContain("Two sentences for families.");
    expect(excerpt).not.toContain("In the source's own words.");
    expect(excerpt).toContain("one to three complete sentences");
    expect(excerpt).toContain("At least 40 characters.");
    const body = description("body");
    expect(body).toContain('"## " and "### " headings');
    expect(body).toContain("about 250 to 500 words");
  });

  it("reads write: false and a hint for Write on a descriptor and in a schema", () => {
    expect(aiOptionsFrom({ write: false, hint: " Short. " })).toEqual({
      hint: "Short.",
      write: false,
    });
    expect(aiOptionsFrom({ writeHint: " For families. ", hint: "" })).toEqual({
      writeHint: "For families.",
    });
    // The kind of a text only: never one that is no text.
    expect(aiOptionsFrom({ kind: "html" })).toEqual({ kind: "html" });
    expect(aiOptionsFrom({ kind: "number" })).toEqual({});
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
    const hinted = buildAiEntity({
      schema: {
        type: "object",
        properties: {
          summary: { type: "string", "x-mapo-ai": { writeHint: "One line." } },
        },
      },
    });
    expect(hinted.fields[0]?.writeHint).toBe("One line.");
    // An app's own rich text editor, a string on the backend, declared rich text.
    const editor = buildAiEntity({
      schema: {
        type: "object",
        properties: { body: { type: "string" }, count: { type: "number" } },
      },
      fields: mapoAiFieldsSchema([
        { key: "body", type: "my-editor", label: "Body", ai: { kind: "html" } },
        { key: "count", type: "number", label: "Count", ai: { kind: "html" } },
      ]),
    });
    expect(editor.fields.map((field) => [field.key, field.kind])).toEqual([
      ["body", "html"],
      ["count", "number"],
    ]);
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
    // Words of three letters or more: the digits and "on", "at", "an" are not counted.
    expect(body.checks.copied).toEqual([{ words: 27, part: "programme.pdf" }]);
    expect(result.fields.cover).toEqual({
      status: "library",
      words: "dome at night",
    });
  });

  it("keeps the headings of rich text, and a text shorter than its field needs, with its check", () => {
    const result = sanitizeWriteAnswer(
      writerContract(),
      {
        values: {
          title: "Night of the planets",
          excerpt: "Too short.",
          body: "## The dome\nIt opens at night.\n\n**What to bring**\nA coat.",
        },
        facts: [],
      },
      material(),
    );

    const body = result.fields.body;
    if (body?.status !== "written") throw new Error("no body");
    expect(body.value).toBe(
      "<h2>The dome</h2><p>It opens at night.</p><p><strong>What to bring</strong></p><p>A coat.</p>",
    );
    const excerpt = result.fields.excerpt;
    if (excerpt?.status !== "written") throw new Error("no excerpt");
    expect(excerpt.checks.tooShort).toEqual({ chars: 10, min: 40 });
  });

  it("counts a fact of one text for every text that repeats it, and mends a line break written as \\\\n", () => {
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: {
          title: "",
          excerpt: "Open since 1998.",
          body: "- One\\n- Two, since 1998",
          cover: "",
        },
        facts: [
          {
            field: "body",
            fact: "The museum opened in 1998.",
            source: "knowledge",
            quote: "",
            url: "https://wiki.example/museum",
          },
        ],
      },
      material(),
    );

    const excerpt = result.fields.excerpt;
    if (excerpt?.status !== "written") throw new Error("no excerpt");
    expect(excerpt.checks.unsourced).toBeUndefined();
    const body = result.fields.body;
    if (body?.status !== "written") throw new Error("no body");
    expect(body.value).toBe("<ul><li>One</li><li>Two, since 1998</li></ul>");
  });

  it("leaves a backslash and an n alone in a text whose line breaks are real", () => {
    const written = "Save it in C:\\new.\nThen open it.";
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: { title: "", excerpt: written, body: "", cover: "" },
        facts: [],
      },
      material(),
    );

    const excerpt = result.fields.excerpt;
    if (excerpt?.status !== "written") throw new Error("no excerpt");
    expect(excerpt.value).toBe(written);
  });

  it("lists a fact once for every text that states it; only a number no fact declares is unsourced", () => {
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: {
          title: "",
          excerpt: "Open since 1998, 40 seats.",
          body: "The museum opened in 1998.",
          cover: "",
        },
        facts: [
          {
            fields: ["excerpt", "body"],
            fact: "The museum opened in 1998.",
            source: "knowledge",
            quote: "",
            url: "",
          },
        ],
      },
      material(),
    );

    const excerpt = result.fields.excerpt;
    const body = result.fields.body;
    if (excerpt?.status !== "written" || body?.status !== "written")
      throw new Error("no texts");
    // What the model knows, with no address: shown as such, never verified.
    const known = {
      fact: "The museum opened in 1998.",
      source: "knowledge",
      verified: false,
    };
    expect(excerpt.facts).toEqual([known]);
    expect(body.facts).toEqual([known]);
    // 1998 is declared; 40 is not, so the excerpt waits for a look.
    expect(excerpt.checks.unsourced).toEqual(["40"]);
    expect(body.checks.unsourced).toBeUndefined();
  });

  it("lets no fact from the material back a number when its quote is not in the material", () => {
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: {
          title: "",
          excerpt: "Tickets cost 25 euro.",
          body: "",
          cover: "",
        },
        facts: [
          {
            fields: ["excerpt"],
            fact: "Tickets cost 25 euro.",
            source: "material",
            quote: "tickets cost 25 euro",
            url: "",
          },
        ],
      },
      material(),
    );

    const excerpt = result.fields.excerpt;
    if (excerpt?.status !== "written") throw new Error("no excerpt");
    expect(excerpt.facts).toMatchObject([
      { source: "material", verified: false },
    ]);
    // The model says the material gives it, and the material does not.
    expect(excerpt.checks.unsourced).toEqual(["25"]);
  });

  it("takes a provider's citation out of a text, a page of the search as its fact, and gives a link to such a page", () => {
    const page = "https://museum.example/night";
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: {
          title: "",
          excerpt: `The dome opens at night. ([museum.example](${page}?utm_source=openai))`,
          body: `See [the night](${page}) ([other.example](https://other.example/x)).`,
          cover: "",
        },
        facts: [],
      },
      { ...material(), searched: [page] },
    );

    const excerpt = result.fields.excerpt;
    if (excerpt?.status !== "written") throw new Error("no excerpt");
    expect(excerpt.value).toBe("The dome opens at night.");
    expect(excerpt.facts).toEqual([
      {
        fact: "museum.example",
        source: "search",
        url: `${page}?utm_source=openai`,
        verified: true,
      },
    ]);
    const body = result.fields.body;
    if (body?.status !== "written") throw new Error("no body");
    // The citation of a page no search returned goes too, with no fact.
    expect(body.value).toBe(`<p>See <a href="${page}">the night</a>.</p>`);
    expect(body.checks.unsourced).toBeUndefined();
  });

  it("keeps a link in parentheses in a call that did not search: it is the model's, no provider's citation", () => {
    const written =
      "Book online ([the tickets](https://museum.example/tickets)).";
    const result = sanitizeWriteAnswer(
      contract,
      {
        values: { title: "", excerpt: written, body: "", cover: "" },
        facts: [],
      },
      material(),
    );

    const excerpt = result.fields.excerpt;
    if (excerpt?.status !== "written") throw new Error("no excerpt");
    expect(excerpt.value).toBe(written);
    expect(excerpt.facts).toEqual([]);
    // A link no source gives: the operator looks at it.
    expect(excerpt.checks.unsourced).toEqual([
      "https://museum.example/tickets",
    ]);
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
  it("marks what the checks flag as they read it: a number by its value, never a part of another, nor in an address or a list's numbering", () => {
    const text =
      "1. Since 2025, tickets at 1'200 euro, 25 seats, -5 degrees.\n2. See https://a.example/25 and [Name], 1452-1519.";
    const pieces = mapoAiWrittenPieces(
      text,
      ["25", "1200", "-5", "1519", "1", "https://a.example/25"],
      ["[Name]"],
    );

    expect(pieces.map((piece) => piece.text).join("")).toBe(text);
    expect(
      pieces.filter((piece) => piece.flagged).map((piece) => piece.text),
    ).toEqual(["1'200", "25", "-5", "https://a.example/25", "[Name]", "1519"]);
    expect(mapoAiWrittenPieces("No flags.")).toEqual([
      { text: "No flags.", flagged: false },
    ]);
  });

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

  it("reads a range, a time and a date as a reader does, and the digits of an address as none", () => {
    const material = {
      texts: ["Opening 2026-10-02 at 21:00. Call 080 555 1234."],
      parts: [],
    };
    const lived = [
      { fact: "Leonardo lived from 1452 to 1519.", sourced: true },
    ];

    // A range is no minus sign, and the fact gives both years.
    expect(
      unsourcedIn("Leonardo (1452-1519) drew it.", [], lived, material),
    ).toEqual([]);
    // The ISO date of the material gives the day and the year; a time its hour.
    expect(
      unsourcedIn(
        "On 2 October 2026, at 21, call 080 555-1234.",
        [],
        [],
        material,
      ),
    ).toEqual([]);
    expect(
      unsourcedIn(
        "Doors at 21:00; see https://museum.example/2027/tickets",
        [],
        [],
        material,
      ),
    ).toEqual([]);
    // A list's numbering is no number; a time no source gives still is.
    expect(
      unsourcedIn("1. Bring a coat\n2. Arrive at 20:30", [], [], material),
    ).toEqual(["20", "30"]);
    expect(unsourcedIn("It was -5 degrees.", [], [], material)).toEqual(["-5"]);
  });

  it("finds placeholders, never a link's text", () => {
    expect(
      placeholdersIn(
        "Dear [Name], see [the programme](https://a.example) — Lorem ipsum, TBD, {{date}}.",
      ),
    ).toEqual(["[Name]", "{{date}}", "Lorem ipsum", "TBD"]);
    // An editor's brackets and the numeral thirty are no gaps.
    expect(
      placeholdersIn("The XXX century [sic], as [1] says […]: [Name] xxx XXXX"),
    ).toEqual(["[Name]", "xxx", "XXXX"]);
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
      "List in `facts` the facts a reader could check",
    );
    expect(prompt.instructions).toContain("You write the texts of a record of");
    // An editor's rules: the request is followed, the readers come first.
    expect(prompt.instructions).toContain(
      "The operator's request says what to write: follow it",
    );
    expect(prompt.instructions).toContain(
      "You write for the people who read the site",
    );
    expect(prompt.instructions).toContain("No clichés and no empty praise");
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

describe("the effort of write", () => {
  it("is medium for a cloud provider unless the app sets one, and its default for what it cannot read", () => {
    const warnings: string[] = [];
    const read = (writeEffort: unknown) =>
      readRunOptions({ providers: { openai: { writeEffort } } }, (message) =>
        warnings.push(message),
      ).providers.openai;

    expect(read(undefined)).toMatchObject({
      effort: "low",
      writeEffort: "medium",
    });
    expect(read("high")).toMatchObject({ writeEffort: "high" });
    expect(read("max")).toMatchObject({ writeEffort: "medium" });
    expect(warnings).toEqual([
      'mapo.ai.providers.openai.writeEffort is not "low", "medium" or "high", so it is "medium".',
    ]);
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
