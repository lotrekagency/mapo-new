import { describe, expect, it } from "vitest";
import { fieldsToJsonSchema } from "@mapomodule/form/runtime/utils/fieldsToJsonSchema";
import type { JSONSchema } from "@mapomodule/utils";
import { buildAiEntity } from "../runtime/shared/entity";
import type { BuildAiEntityOptions } from "../runtime/shared/entity";
import {
  AI_CONTRACT_FORMAT_VERSION,
  compileFillContract,
} from "../runtime/shared/contract";
import type {
  AiContractMedium,
  AiFillContract,
} from "../runtime/shared/contract";
import { sanitizeFillAnswer } from "../runtime/shared/sanitize";
import { planMapoAiFill, readModelValue } from "../runtime/shared/fill";
import type { AiFieldOutcome } from "../runtime/shared/sanitize";
import {
  mapoAiMediaKindsOf,
  mediaPlaceholdersOf,
  withMediaPlaceholders,
} from "../runtime/shared/media";
import { composeMapoAiPrompt } from "../runtime/server/prompts/compose";
import {
  mapoAiPreselected,
  readMapoAiRunPreview,
  readMapoAiStatus,
  summarizeMapoAiFill,
} from "../runtime/shared/magicFill";
import { expectPortable } from "./portable";

type Fields = Parameters<typeof fieldsToJsonSchema>[0];

/** A page with media fields of every shape, a file, rich text and a text. */
const PAGE: Fields = [
  { key: "title", type: "text", label: "Title" },
  { key: "body", type: "editor", label: "Body" },
  { key: "cover", type: "media", label: "Cover", attrs: { mime: "image/*" } },
  { key: "gallery", type: "media-m2m", label: "Gallery" },
  {
    key: "video",
    type: "enhanced-media",
    label: "Video",
    attrs: { mime: "video/*" },
  },
  { key: "attachment", type: "file", label: "Attachment" },
];

const MEDIA: AiContractMedium[] = [
  {
    ref: "M1",
    kind: "image",
    alt: "La cupola di notte",
    caption: "Foto di A. Rossi",
    part: "museo.example/notte",
    name: "cupola.jpg",
  },
  { ref: "M2", kind: "document", name: "programma.pdf" },
  { ref: "M3", kind: "image", name: "telescopio.png" },
];

const kindsOf = (media: readonly AiContractMedium[]) => [
  ...new Set(media.map((medium) => medium.kind)),
];

function entityOf(
  fields: Fields,
  options: BuildAiEntityOptions = {},
  schema?: JSONSchema,
) {
  return buildAiEntity(
    { fields: fieldsToJsonSchema(fields), ...(schema ? { schema } : {}) },
    options,
  );
}

function contractOf(media: readonly AiContractMedium[] = MEDIA) {
  return compileFillContract({
    entity: entityOf(PAGE, { mediaKinds: kindsOf(media) }),
    ...(media.length ? { media } : {}),
  });
}

function propertyOf(contract: AiFillContract, wire: string): JSONSchema {
  const values = contract.schema.properties?.values;
  const property = values?.properties?.[wire];
  if (!property) throw new Error(`No property ${wire}`);
  return property;
}

/** The answer of a provider: every field empty but the ones given. */
function answerOf(
  contract: AiFillContract,
  values: Record<string, unknown>,
  evidence: unknown[] = [],
) {
  const blank = Object.fromEntries(
    contract.entity.fields.map((field) => [
      field.wire,
      field.multiple ? [] : "",
    ]),
  );
  return { values: { ...blank, ...values }, evidence };
}

describe("mapoAiMediaKindsOf", () => {
  it("reads the kinds a media field takes from its mime", () => {
    expect(mapoAiMediaKindsOf(undefined)).toEqual([
      "image",
      "video",
      "audio",
      "document",
    ]);
    expect(mapoAiMediaKindsOf("image/*")).toEqual(["image"]);
    expect(mapoAiMediaKindsOf("video/mp4, image/png")).toEqual([
      "image",
      "video",
    ]);
    expect(mapoAiMediaKindsOf("application/pdf")).toEqual(["document"]);
    expect(mapoAiMediaKindsOf("text/*")).toEqual([]);
  });
});

describe("buildAiEntity — media fields", () => {
  it("leaves every media field alone when the source gives no media, as before", () => {
    const entity = entityOf(PAGE);

    expect(entity.fields.map((field) => field.key)).toEqual(["title", "body"]);
    expect(entity.skipped).toEqual([
      { key: "cover", fieldType: "media", label: "Cover", reason: "media" },
      {
        key: "gallery",
        fieldType: "media-m2m",
        label: "Gallery",
        reason: "media",
      },
      {
        key: "video",
        fieldType: "enhanced-media",
        label: "Video",
        reason: "media",
      },
      {
        key: "attachment",
        fieldType: "file",
        label: "Attachment",
        reason: "media",
      },
    ]);
  });

  it("lets a media field pick a medium of a kind it takes, and never a file", () => {
    const entity = entityOf(PAGE, { mediaKinds: ["image", "document"] });

    const byKey = Object.fromEntries(
      entity.fields.map((field) => [field.key, field]),
    );
    expect(byKey.cover).toMatchObject({
      kind: "media",
      multiple: false,
      media: { shape: "one", kinds: ["image"] },
    });
    expect(byKey.gallery).toMatchObject({
      kind: "media",
      multiple: true,
      media: { shape: "many", kinds: ["image", "video", "audio", "document"] },
    });
    // No video in the source, and a file is never filled.
    expect(entity.skipped.map(({ key, reason }) => [key, reason])).toEqual([
      ["video", "media"],
      ["attachment", "media"],
    ]);
  });

  it("keeps a media field out when any declaration calls it a file, on either side", () => {
    const schema: JSONSchema = {
      type: "object",
      properties: { cover: { type: "string", format: "binary" } },
    };
    const options = { mediaKinds: ["image" as const] };

    const backendFile = entityOf(
      [{ key: "cover", type: "media" }],
      options,
      schema,
    );
    const formFile = buildAiEntity(
      {
        fields: {
          type: "object",
          properties: {
            cover: {
              type: "object",
              "x-mapo-field": "media",
              allOf: [{ format: "binary" }],
            },
          },
        },
      },
      options,
    );

    expect(backendFile.skipped).toMatchObject([
      { key: "cover", reason: "media" },
    ]);
    expect(formFile.skipped).toMatchObject([{ key: "cover", reason: "media" }]);
  });

  it("keeps a text field out when only the backend calls it a medium", () => {
    const schema: JSONSchema = {
      type: "object",
      properties: { cover: { type: "string", "x-mapo-field": "media" } },
    };

    const entity = entityOf(
      [{ key: "cover", type: "text" }],
      {
        mediaKinds: ["image"],
      },
      schema,
    );

    expect(entity.skipped).toMatchObject([{ key: "cover", reason: "media" }]);
  });

  it("lets the media fields of a list's items pick too", () => {
    const entity = entityOf(
      [
        {
          key: "blocks",
          type: "repeater",
          fields: [
            { key: "title", type: "text" },
            { key: "image", type: "media", attrs: { mime: "image/*" } },
          ],
        },
      ] as Fields,
      { mediaKinds: ["image"] },
    );

    const blocks = entity.fields.find((field) => field.key === "blocks");
    expect(blocks?.items?.fields.map(({ key, kind }) => [key, kind])).toEqual([
      ["title", "string"],
      ["image", "media"],
    ]);
  });
});

describe("compileFillContract — media", () => {
  it("asks each media field for a reference among the media of the kinds it takes", () => {
    const contract = contractOf();
    expectPortable(contract.schema);

    expect(contract.version).toBe(AI_CONTRACT_FORMAT_VERSION);
    expect(AI_CONTRACT_FORMAT_VERSION).toBe(5);
    expect(contract.media).toEqual(MEDIA);
    const cover = propertyOf(contract, "cover");
    expect(cover).toMatchObject({ type: "string", enum: ["", "M1", "M3"] });
    expect(cover.description).toContain(
      "The reference of the medium of the source that belongs here",
    );
    expect(cover.description).toContain("an image");
    const gallery = propertyOf(contract, "gallery");
    expect(gallery).toMatchObject({
      type: "array",
      items: { type: "string", enum: ["M1", "M2", "M3"] },
    });
  });

  it("lets rich text keep the marks of the media, and asks no quote for a medium", () => {
    const contract = contractOf();

    const body = contract.entity.fields.find((field) => field.key === "body");
    expect(body?.marks).toEqual(["M1", "M2", "M3"]);
    expect(propertyOf(contract, "body").description).toContain(
      "as its mark: ![alt](M3)",
    );
    const quoted = contract.schema.properties?.evidence?.items?.properties
      ?.field?.enum as string[] | undefined;
    expect(quoted).toEqual(["title", "body"]);
  });

  it("compiles the same contract as before for a source without media", () => {
    const before = compileFillContract({ entity: entityOf(PAGE) });

    expect(contractOf([])).toEqual(before);
    expect(before.media).toBeUndefined();
  });
});

describe("sanitizeFillAnswer — media", () => {
  it("keeps a reference the field lists, never verified, and drops the others", () => {
    const contract = contractOf();

    const result = sanitizeFillAnswer(
      contract,
      answerOf(contract, { cover: "M3", gallery: ["M1", "M9", "M1", "M2"] }, [
        { field: "cover", quote: "telescopio", where: "" },
      ]),
      { source: "Il telescopio e la cupola." },
    );

    expect(result.fields.cover).toMatchObject({
      status: "filled",
      value: "M3",
      verified: false,
    });
    expect(result.fields.gallery).toMatchObject({
      status: "filled",
      value: ["M1", "M2"],
      verified: false,
    });
  });

  it("discards a reference of a kind the field does not take", () => {
    const contract = contractOf();

    const result = sanitizeFillAnswer(
      contract,
      answerOf(contract, { cover: "M2" }),
    );

    expect(result.fields.cover).toMatchObject({
      status: "discarded",
      reason: "not-listed",
    });
  });

  it("writes a placeholder where rich text keeps a medium's mark, and leaves out any other image", () => {
    const contract = contractOf();

    const result = sanitizeFillAnswer(
      contract,
      answerOf(contract, {
        body: 'La cupola ![La "cupola" <di> notte](M1) si apre. ![x](M7) ![y](https://a.example/y.jpg)',
      }),
    );

    const body = result.fields.body;
    if (body?.status !== "filled") throw new Error(body?.status);
    expect(body.value).toBe(
      '<p>La cupola <img data-mapo-ai-media="M1" alt="La &quot;cupola&quot; &lt;di&gt; notte"> si apre.  </p>',
    );
    expect(mediaPlaceholdersOf(String(body.value))).toEqual(["M1"]);
    expect(withMediaPlaceholders(String(body.value))).toBe(
      "<p>La cupola  si apre.  </p>",
    );
  });

  it("never takes a placeholder the model writes itself", () => {
    const contract = contractOf();

    const result = sanitizeFillAnswer(
      contract,
      answerOf(contract, {
        body: 'Testo <img data-mapo-ai-media="M1" alt="x"> fine.',
      }),
    );

    const body = result.fields.body;
    if (body?.status !== "filled") throw new Error(body?.status);
    expect(mediaPlaceholdersOf(String(body.value))).toEqual([]);
  });

  it("measures rich text without the placeholders of its media", () => {
    const fields: Fields = [
      { key: "body", type: "editor", attrs: { maxLength: 30 } },
    ];
    const contract = compileFillContract({
      entity: entityOf(fields, { mediaKinds: ["image"] }),
      media: MEDIA,
    });
    const alt = "a".repeat(200);

    const result = sanitizeFillAnswer(
      contract,
      answerOf(contract, { body: `Breve. ![${alt}](M1)` }),
    );

    expect(result.fields.body).toMatchObject({ status: "filled" });
  });
});

describe("planMapoAiFill — media", () => {
  const verified = (
    value: string,
  ): Extract<AiFieldOutcome, { status: "filled" }> => ({
    status: "filled",
    value,
    verified: true,
    quotes: [{ quote: "La cupola si apre", where: "", found: true }],
  });
  const form = {
    pathOf: (key: string) => key,
    read: (path: string) => readModelValue({}, path),
  };

  it("makes verified rich text with media wait for the operator, and lets it go in without", () => {
    // The sanitizer flags rich text with a placeholder (`media`), as the
    // gateway answers it: the plan reads the flag, never the value.
    const [withMedia, without] = planMapoAiFill(
      {
        body: {
          ...verified(
            '<p>La cupola <img data-mapo-ai-media="M1" alt="x"> si apre.</p>',
          ),
          media: true,
        },
        summary: verified("<p>La cupola si apre.</p>"),
      },
      form,
    );

    expect(withMedia?.action).toBe("confirm");
    expect(without?.action).toBe("apply");
  });
});

describe("composeMapoAiPrompt — media", () => {
  it("lists the media after the source's parts, between marks, each text on its line", () => {
    const contract = contractOf([
      ...MEDIA,
      {
        ref: "M4",
        kind: "image",
        alt: 'Riga uno\nRiga "due"',
        name: "notte.webp",
      },
    ]);

    const prompt = composeMapoAiPrompt({
      contract,
      parts: [{ kind: "text", text: "La cupola ![La cupola di notte](M1)." }],
      mark: "abc",
    });

    expect(prompt.input).toContain(
      [
        "<<<media abc>>>",
        'M1 · image · file "cupola.jpg" · alt "La cupola di notte" · caption "Foto di A. Rossi" · in "museo.example/notte"',
        'M2 · document · file "programma.pdf"',
        'M3 · image · file "telescopio.png"',
        'M4 · image · file "notte.webp" · alt "Riga uno\\nRiga \\"due\\""',
        "<<<end abc>>>",
      ].join("\n"),
    );
    expect(prompt.input.indexOf("<<<media abc>>>")).toBeGreaterThan(
      prompt.input.indexOf("<<<end abc>>>"),
    );
  });

  it("writes no media block without media", () => {
    const prompt = composeMapoAiPrompt({
      contract: contractOf([]),
      parts: [{ kind: "text", text: "Testo." }],
      mark: "abc",
    });

    expect(prompt.input).not.toContain("<<<media");
  });
});

describe("the media of an answer, for the page", () => {
  const BLOCKS: Fields = [
    {
      key: "blocks",
      type: "repeater",
      fields: [
        { key: "title", type: "text" },
        { key: "image", type: "media", attrs: { mime: "image/*" } },
      ],
    },
  ] as Fields;

  it("marks a value that names media, a media field's and rich text's with a placeholder", () => {
    const contract = contractOf();

    const result = sanitizeFillAnswer(
      contract,
      answerOf(contract, {
        cover: "M1",
        gallery: ["M1"],
        body: "La cupola ![x](M1).",
        title: "La notte",
      }),
    );

    expect(result.fields.cover).toMatchObject({ media: true });
    expect(result.fields.gallery).toMatchObject({ media: true });
    expect(result.fields.body).toMatchObject({ media: true });
    expect(result.fields.title).not.toHaveProperty("media");
  });

  it("verifies an item by its values besides its media, and never an item of media alone", () => {
    const contract = compileFillContract({
      entity: entityOf(BLOCKS, { mediaKinds: ["image"] }),
      media: MEDIA,
    });
    const item = (title: string, image: string) => ({
      title,
      image,
      evidence: title ? [{ field: "title", quote: title, where: "" }] : [],
    });

    const result = sanitizeFillAnswer(
      contract,
      answerOf(contract, {
        blocks: [item("La notte dei pianeti", "M1"), item("", "M3")],
      }),
      { source: "La notte dei pianeti, al museo." },
    );

    const blocks = result.fields.blocks;
    if (blocks?.status !== "filled") throw new Error(blocks?.status);
    expect(blocks.items?.map((one) => one.verified)).toEqual([true, false]);
    expect(blocks.items?.[0]?.fields.image).toMatchObject({ media: true });
    // A list whose items name media never goes in by itself.
    const [entry] = planMapoAiFill(
      { blocks },
      {
        pathOf: (key: string) => key,
        read: (path: string) => readModelValue({}, path),
      },
    );
    expect(entry?.action).toBe("confirm");
  });

  it("leaves out a media field in an object or in a list inside a list's items", () => {
    const nested = entityOf(
      [
        {
          key: "blocks",
          type: "repeater",
          fields: [
            { key: "title", type: "text" },
            {
              key: "slides",
              type: "repeater",
              fields: [{ key: "image", type: "media" }],
            },
          ],
        },
      ] as Fields,
      { mediaKinds: ["image"] },
    );
    const inObject = buildAiEntity(
      {
        schema: {
          type: "object",
          properties: {
            card: {
              type: "object",
              properties: {
                caption: { type: "string" },
                image: { type: "object", "x-mapo-field": "media" },
              },
            },
          },
        },
      },
      { mediaKinds: ["image"] },
    );

    const blocks = nested.fields.find((field) => field.key === "blocks");
    expect(blocks?.items?.fields.map((field) => field.key)).toEqual(["title"]);
    expect(blocks?.items?.skipped).toMatchObject([
      { key: "slides", reason: "media" },
    ]);
    expect(inObject.fields.map((field) => field.key)).toEqual(["card.caption"]);
    expect(inObject.skipped).toMatchObject([
      { key: "card.image", reason: "media" },
    ]);
  });

  it("lists a value with media to fill or replace, never without proof, and ticks it by its media", () => {
    const summary = summarizeMapoAiFill([
      {
        key: "cover",
        path: "cover",
        action: "confirm",
        replaces: false,
        shown: true,
        applied: false,
        outcome: {
          status: "filled",
          value: "M1",
          verified: false,
          quotes: [],
          media: true,
        },
      },
    ]);

    expect(summary.unproven).toEqual([]);
    expect(summary.toFill).toMatchObject([{ path: "cover", media: true }]);
    expect(mapoAiPreselected(summary)).toEqual([]);
  });

  it("reads the media of a preview and the folder of the uploads in status", () => {
    expect(
      readMapoAiRunPreview({
        task: "fill",
        provider: { id: "mock", model: "mock" },
        prompt: 1,
        instructions: "",
        parts: [],
        entities: [],
        media: [
          { ref: "M1", kind: "image", name: "a.jpg", url: "https://a/a.jpg" },
          { ref: "X", kind: "image" },
        ],
      })?.media,
    ).toEqual([{ ref: "M1", kind: "image", name: "a.jpg" }]);
    expect(
      readMapoAiStatus({
        contract: 3,
        allowed: true,
        admin: false,
        mediaFolder: 12,
      })?.mediaFolder,
    ).toBe(12);
    expect(
      readMapoAiStatus({
        contract: 3,
        allowed: true,
        admin: false,
        mediaFolder: null,
      }),
    ).toHaveProperty("mediaFolder", null);
  });
});
