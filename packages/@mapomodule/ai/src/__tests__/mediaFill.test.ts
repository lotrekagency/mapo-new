import { describe, expect, it } from "vitest";
import {
  holdsMapoAiMediumSource,
  joinMapoAiSources,
  mapoAiLibraryLabel,
  mapoAiMediaFieldValue,
  mapoAiMediaFields,
  mapoAiMediaKindOfName,
  mapoAiMediaRefsOf,
  mapoAiMediumHtml,
  mapoAiMediumName,
  mapoAiMediumSource,
  MAPO_AI_LIBRARY_TEXT,
  mapoAiLibraryText,
  mapoAiMediumTitle,
  mapoAiRunMedia,
  readMapoAiMediaSession,
  resolveMapoAiMediaHtml,
} from "../runtime/shared/mediaFill";
import type { MapoAiLibraryMedium } from "../runtime/shared/mediaFill";
import type { MapoAiMediaCandidate } from "../runtime/shared/media";

const candidate = (
  ref: string,
  url: string,
  extra: Partial<MapoAiMediaCandidate> = {},
): MapoAiMediaCandidate => ({
  ref,
  url,
  kind: "image",
  ticket: `ticket-${url}`,
  ...extra,
});

const ITEM: MapoAiLibraryMedium = {
  id: 7,
  file: "https://cdn.example/media/cupola.jpg",
  title: "La cupola",
  alt_text: "La cupola di notte",
  description: "",
  mime_type: "image/jpeg",
};

describe("mapoAiMediumName", () => {
  it("names a medium after the last part of its address, decoded", () => {
    expect(
      mapoAiMediumName("https://a.example/img/la%20cupola.jpg?w=800"),
    ).toBe("la cupola.jpg");
    expect(mapoAiMediumName("https://a.example/")).toBeUndefined();
    expect(mapoAiMediumName("not an address")).toBeUndefined();
  });
});

describe("joinMapoAiSources", () => {
  it("numbers the media of every source in order and writes their marks under the new references", () => {
    const joined = joinMapoAiSources([
      {
        parts: [{ kind: "text", text: "Vedi https://a.example/foto.jpg" }],
        media: [candidate("M1", "https://a.example/foto.jpg")],
      },
      {
        parts: [
          {
            kind: "text",
            text: "La cupola ![La cupola](M1) e il ![Telescopio](M2).",
            name: "museo.html",
          },
        ],
        media: [
          candidate("M1", "https://museo.example/cupola.jpg", {
            alt: "La cupola",
            part: "museo.html",
          }),
          candidate("M2", "https://museo.example/telescopio.png", {
            alt: "Telescopio",
          }),
        ],
      },
    ]);

    expect(joined.media.map(({ ref, url }) => [ref, url])).toEqual([
      ["M1", "https://a.example/foto.jpg"],
      ["M2", "https://museo.example/cupola.jpg"],
      ["M3", "https://museo.example/telescopio.png"],
    ]);
    expect(joined.parts[1]?.text).toBe(
      "La cupola ![La cupola](M2) e il ![Telescopio](M3).",
    );
    expect(joined.media[1]).toMatchObject({
      alt: "La cupola",
      part: "museo.html",
      name: "cupola.jpg",
      ticket: "ticket-https://museo.example/cupola.jpg",
    });
    expect(joined.leftOut).toBe(0);
  });

  it("keeps one medium for an address two sources name, the first's texts and the next's where the first has none", () => {
    const joined = joinMapoAiSources([
      {
        parts: [{ kind: "text", text: "![](M1)" }],
        media: [candidate("M1", "https://a.example/x.jpg")],
      },
      {
        parts: [{ kind: "text", text: "![Una x](M1)" }],
        media: [
          candidate("M1", "https://a.example/x.jpg", {
            alt: "Una x",
            caption: "Didascalia",
          }),
        ],
      },
    ]);

    expect(joined.media).toHaveLength(1);
    expect(joined.media[0]).toMatchObject({
      ref: "M1",
      alt: "Una x",
      caption: "Didascalia",
    });
    expect(joined.parts.map((part) => part.text)).toEqual([
      "![](M1)",
      "![Una x](M1)",
    ]);
  });

  it("leaves out the media past the limit, with their marks, and a mark of no medium", () => {
    const joined = joinMapoAiSources(
      [
        {
          parts: [{ kind: "text", text: "A ![](M1) B ![](M2) C ![](M9) D" }],
          media: [
            candidate("M1", "https://a.example/1.jpg"),
            candidate("M2", "https://a.example/2.jpg"),
          ],
        },
      ],
      1,
    );

    expect(joined.media.map((medium) => medium.ref)).toEqual(["M1"]);
    expect(joined.leftOut).toBe(1);
    expect(joined.parts[0]?.text).toBe("A ![](M1) B C D");
  });

  it("makes an operator's medium a candidate, after the media of the sources before it", () => {
    const joined = joinMapoAiSources([
      {
        parts: [{ kind: "text", text: "Testo" }],
        media: [candidate("M1", "https://a.example/1.jpg")],
      },
      { parts: [], local: { id: 4, name: "locandina.pdf", kind: "document" } },
    ]);

    expect(joined.media[1]).toEqual({
      ref: "M2",
      kind: "document",
      name: "locandina.pdf",
      local: 4,
    });
  });
});

describe("mapoAiRunMedia", () => {
  it("tells run a medium's reference, kind, texts and file's name, never its address, ticket or file", () => {
    const [joined] = joinMapoAiSources([
      {
        parts: [],
        media: [
          candidate("M1", "https://a.example/foto.jpg", {
            alt: "Alt",
            caption: "Cap",
            part: "p",
          }),
        ],
      },
    ]).media;

    expect(
      mapoAiRunMedia(
        joined ? [joined, { ...joined, ref: "M2", local: 3 }] : [],
      ),
    ).toEqual([
      {
        ref: "M1",
        kind: "image",
        alt: "Alt",
        caption: "Cap",
        part: "p",
        name: "foto.jpg",
      },
      {
        ref: "M2",
        kind: "image",
        alt: "Alt",
        caption: "Cap",
        part: "p",
        name: "foto.jpg",
      },
    ]);
  });
});

describe("mapoAiMediumTitle", () => {
  it("titles a medium with the source's caption, else its alternative text, else its file's name", () => {
    const base = { ref: "M1", kind: "image" as const, name: "la-cupola.jpg" };

    expect(mapoAiMediumTitle({ ...base, caption: " Cap ", alt: "Alt" })).toBe(
      "Cap",
    );
    expect(mapoAiMediumTitle({ ...base, alt: "Alt" })).toBe("Alt");
    expect(mapoAiMediumTitle(base)).toBe("la-cupola");
  });

  it("keeps the title within the 200 characters a library keeps, at a word", () => {
    const words = "La cupola dell'osservatorio vista dal cortile ".repeat(6);
    const title = mapoAiMediumTitle({
      ref: "M1",
      kind: "image",
      caption: words,
    });

    expect(title.length).toBeLessThanOrEqual(MAPO_AI_LIBRARY_TEXT);
    expect(title.endsWith("…")).toBe(true);
    expect(title.slice(0, -1)).toBe(title.slice(0, -1).trimEnd());
    expect(words.startsWith(title.slice(0, -1))).toBe(true);
    expect(mapoAiLibraryText("x".repeat(250))).toHaveLength(
      MAPO_AI_LIBRARY_TEXT,
    );
  });

  it("counts characters as the library does, and never cuts one in half", () => {
    const text = `${"x".repeat(MAPO_AI_LIBRARY_TEXT - 2)}${"🏛".repeat(10)}`;
    const cut = mapoAiLibraryText(text);
    const chars = Array.from(cut);

    expect(chars).toHaveLength(MAPO_AI_LIBRARY_TEXT);
    expect(chars.at(-2)).toBe("🏛");
    expect(cut.endsWith("…")).toBe(true);
    expect(mapoAiLibraryText("🏛".repeat(MAPO_AI_LIBRARY_TEXT))).toBe(
      "🏛".repeat(MAPO_AI_LIBRARY_TEXT),
    );
  });
});

describe("the source line", () => {
  it("writes where a medium came from, and finds only that very address on a line of its own", () => {
    const url = "https://museo.example/img/cupola.jpg";
    const line = mapoAiMediumSource(url);

    expect(line).toBe(`Source: ${url}`);
    expect(holdsMapoAiMediumSource(`Foto.\n${line}\n`, url)).toBe(true);
    expect(holdsMapoAiMediumSource(`${line}?w=800`, url)).toBe(false);
    expect(holdsMapoAiMediumSource(`Fonte: ${url}`, url)).toBe(false);
    expect(holdsMapoAiMediumSource(undefined, url)).toBe(false);
  });
});

describe("rich text with the library's media", () => {
  it("puts an image where its placeholder was, any other medium as a link, every attribute escaped", () => {
    expect(mapoAiMediumHtml(ITEM, { kind: "image", alt: 'Il "Duomo"' })).toBe(
      '<img src="https://cdn.example/media/cupola.jpg" alt="Il &quot;Duomo&quot;">',
    );
    expect(
      mapoAiMediumHtml(
        { ...ITEM, file: "/media/programma.pdf" },
        { kind: "document", name: "programma.pdf" },
      ),
    ).toBe('<a href="/media/programma.pdf">La cupola di notte</a>');
    expect(
      mapoAiMediumHtml(
        { ...ITEM, file: "javascript:alert(1)" },
        { kind: "image" },
      ),
    ).toBe("");
  });

  it("writes no address a browser would read as another host's", () => {
    const addresses = [
      "/\\evil.example/cupola.jpg",
      "\\\\evil.example/cupola.jpg",
      "/\t/evil.example/cupola.jpg",
      "/media/cupola\n.jpg",
    ];

    for (const file of addresses) {
      expect(mapoAiMediumHtml({ ...ITEM, file }, { kind: "image" })).toBe("");
    }
    expect(
      mapoAiMediumHtml(
        { ...ITEM, file: "/media/cupola.jpg" },
        { kind: "image" },
      ),
    ).toBe('<img src="/media/cupola.jpg" alt="La cupola di notte">');
  });

  it("waits while a medium is not in the library, and leaves out one left out", () => {
    const html =
      '<p>A <img data-mapo-ai-media="M1" alt="x"> B <img data-mapo-ai-media="M2" alt="y"></p>';

    expect(
      resolveMapoAiMediaHtml(html, (ref) =>
        ref === "M1" ? "<img>" : undefined,
      ),
    ).toBeUndefined();
    expect(
      resolveMapoAiMediaHtml(html, (ref) =>
        ref === "M1" ? '<img src="a">' : null,
      ),
    ).toBe('<p>A <img src="a"> B </p>');
  });
});

describe("mapoAiMediaFieldValue", () => {
  const picked = [{ item: ITEM, medium: { alt: "Alt", caption: "Cap" } }];

  it("gives a media field the medium, an enhanced one with the source's texts", () => {
    expect(mapoAiMediaFieldValue("one", picked, null)).toBe(ITEM);
    expect(mapoAiMediaFieldValue("enhanced", picked, null)).toEqual({
      media: ITEM,
      alt: "Alt",
      caption: "Cap",
    });
    expect(mapoAiMediaFieldValue("one", [], null)).toBeUndefined();
  });

  it("adds media to a list after those it holds, each once, and nothing when it holds them all", () => {
    const other = { ...ITEM, id: 8 };

    expect(
      mapoAiMediaFieldValue(
        "many",
        [...picked, { item: other, medium: {} }, { item: other, medium: {} }],
        [{ id: 3, file: "x" }],
      ),
    ).toEqual([{ id: 3, file: "x" }, ITEM, other]);
    expect(mapoAiMediaFieldValue("many", picked, [ITEM])).toBeUndefined();
  });
});

describe("mapoAiMediaFields", () => {
  it("finds the media fields of the record and of its lists' items, with their templates", () => {
    expect(
      mapoAiMediaFields([
        { key: "cover", type: "media" },
        { key: "title", type: "text" },
        {
          key: "blocks",
          type: "repeater",
          fields: [{ key: "image", type: "media" }],
          attrs: {
            templates: {
              gallery: { fields: [{ key: "photos", type: "media-m2m" }] },
            },
          },
        },
      ]),
    ).toEqual([
      { path: "cover", shape: "one" },
      { path: "blocks.*.image", shape: "one" },
      { path: "blocks.*.photos", shape: "many", template: "gallery" },
    ]);
  });

  it("reads the references of a value, and the title of a medium a field holds", () => {
    expect(mapoAiMediaRefsOf(["M1", "M2", "M1", "x"])).toEqual(["M1", "M2"]);
    expect(mapoAiMediaRefsOf("M3")).toEqual(["M3"]);
    expect(mapoAiLibraryLabel(ITEM)).toBe("La cupola");
    expect(mapoAiLibraryLabel({ media: { ...ITEM, title: "" } })).toBe(
      "cupola.jpg",
    );
    expect(mapoAiLibraryLabel({ id: 1 })).toBeUndefined();
  });

  it("tells a medium's kind by its file's name", () => {
    expect(mapoAiMediaKindOfName("Locandina.PDF")).toBe("document");
    expect(mapoAiMediaKindOfName("foto.webp")).toBe("image");
    expect(mapoAiMediaKindOfName("note.txt")).toBeUndefined();
  });
});

describe("readMapoAiMediaSession", () => {
  it("reads what a draft kept of the media, and leaves out what is not", () => {
    const read = readMapoAiMediaSession({
      rounds: {
        "1": [
          {
            ref: "M1",
            kind: "image",
            url: "https://a.example/1.jpg",
            ticket: "t",
            alt: "A",
          },
          { ref: "M2", kind: "image", local: 4, name: "foto.jpg" },
          { ref: "X", kind: "image" },
          { ref: "M3", kind: "program" },
          { ref: "M4", kind: "image", url: "javascript:x", ticket: "t" },
        ],
        zero: [],
      },
      uploaded: [
        { id: 9, title: "A", file: "https://cdn/1.jpg", saved: false },
        { id: "nine", file: "x" },
      ],
      folder: { id: 12, name: "Eventi" },
    });

    expect(read).toEqual({
      rounds: {
        "1": [
          {
            ref: "M1",
            kind: "image",
            alt: "A",
            url: "https://a.example/1.jpg",
            ticket: "t",
          },
          { ref: "M2", kind: "image", name: "foto.jpg", local: 4 },
          { ref: "M4", kind: "image" },
        ],
      },
      uploaded: [
        { id: 9, title: "A", file: "https://cdn/1.jpg", saved: false },
      ],
      folder: { id: 12, name: "Eventi" },
    });
    expect(readMapoAiMediaSession("no")).toBeUndefined();
  });
});
