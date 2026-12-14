import { afterEach, describe, expect, it, vi } from "vitest";
import { addressMedia } from "../runtime/server/media/find";
import { pdfReader } from "../runtime/server/readers/pdf";
import { readSourceFile } from "../runtime/server/readers/read";
import type { ReadDependencies } from "../runtime/server/readers/read";
import { MapoAiReadRefused } from "../runtime/server/readers/refused";
import type { MapoAiReaderLimits } from "../runtime/server/readers/types";
import type { MapoAiSourcePart } from "../runtime/shared/gateway";
import { readMapoAiReadResponse } from "../runtime/shared/read";
import { pdfOf } from "./pdfFiles";
import type { PdfPage } from "./pdfFiles";

const LIMITS: MapoAiReaderLimits = {
  maxChars: 100_000,
  maxPdfPages: 500,
  pdfSeconds: 30,
};

const HEADER = "Citta di Milano - Programma";

/** Three pages under one header, the first with a link to a photo. */
const PROGRAMME: PdfPage[] = [
  {
    lines: [
      "La notte della cupola",
      HEADER,
      "Sabato 16 gennaio, ore 21.",
      ["Titolo", "Citta", "Anno"],
      ["Notte bianca", "Milano", "2026"],
    ],
    link: "https://museo.example/img/cupola.jpg",
  },
  { lines: [HEADER, "Il telescopio rifrattore del 1886.", "Pagina 2"] },
  { lines: [HEADER, "Contatti: ufficio cultura.", "Pagina 3"] },
];

function file(bytes: Uint8Array, name = "programma.pdf") {
  return { name, type: "application/pdf", bytes };
}

async function read(
  bytes: Uint8Array,
  limits: Partial<MapoAiReaderLimits> = {},
) {
  return pdfReader.read(file(bytes), { ...LIMITS, ...limits });
}

/** The parts of a reading that gives them. */
function partsOf(result: unknown): MapoAiSourcePart[] {
  const parts = (result as { parts?: MapoAiSourcePart[] }).parts;
  return parts ?? [];
}

async function refusalOf(reading: Promise<unknown>) {
  const error = await reading.catch((thrown: unknown) => thrown);
  expect(error).toBeInstanceOf(MapoAiReadRefused);
  return (error as MapoAiReadRefused).answer;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the reader of PDFs", () => {
  it("writes each page under its mark, a table's row on one line, a link as a Markdown link", async () => {
    const [part] = partsOf(await read(pdfOf(PROGRAMME)));

    expect(part?.name).toBe("programma.pdf");
    const text = part?.text ?? "";
    expect(text.indexOf("[Page 1]")).toBe(0);
    expect(text).toContain("[Page 2]\nIl telescopio rifrattore del 1886.");
    expect(text).toContain("[Page 3]");
    expect(text).toContain("Notte bianca Milano 2026");
    expect(text).toContain(
      "[La notte della cupola](https://museo.example/img/cupola.jpg)",
    );
  });

  it("keeps a line a header repeats once", async () => {
    const [part] = partsOf(await read(pdfOf(PROGRAMME)));
    const text = part?.text ?? "";

    expect(text.split(HEADER)).toHaveLength(2);
    // "Pagina 2" and "Pagina 3" are one line for the header's rule, but on
    // two pages only: under three they stay.
    expect(text).toContain("Pagina 2");
    expect(text).toContain("Pagina 3");
  });

  it("takes a page's number for one line, written in words or alone", async () => {
    const pages = (footer: (page: number) => string) =>
      pdfOf(
        [1, 2, 3].map((page) => ({
          lines: [`Testo della pagina ${page}.`, footer(page)],
        })),
      );

    const words = partsOf(await read(pages((page) => `Page ${page} of 3`)));
    const alone = partsOf(await read(pages((page) => `- ${page} -`)));

    expect(words[0]?.text.match(/Page \d of 3/g)).toEqual(["Page 1 of 3"]);
    expect(alone[0]?.text.match(/- \d -/g)).toEqual(["- 1 -"]);
  });

  it("keeps the lines at a page's edge that differ by any other number", async () => {
    const days = pdfOf(
      [1, 2, 3].map((day) => ({
        lines: [
          `Day ${day}`,
          `Il programma del giorno ${day}.`,
          `Total: ${day * 120}`,
        ],
      })),
    );

    const text = partsOf(await read(days))[0]?.text ?? "";

    for (const line of ["Day 1", "Day 2", "Day 3", "Total: 240", "Total: 360"])
      expect(text).toContain(line);
  });

  it("keeps every line of a PDF of two pages", async () => {
    const two = pdfOf([
      { lines: [HEADER, "Prima pagina."] },
      { lines: [HEADER, "Seconda pagina."] },
    ]);

    const text = partsOf(await read(two))[0]?.text ?? "";

    expect(text.split(HEADER)).toHaveLength(3);
  });

  it("gives the address of a medium a link points to as a candidate of the source", async () => {
    const parts = partsOf(await read(pdfOf(PROGRAMME)));

    expect(addressMedia(parts).map((medium) => medium.url)).toEqual([
      "https://museo.example/img/cupola.jpg",
    ]);
  });

  it("reads no metadata", async () => {
    const titled = pdfOf(PROGRAMME, { title: "Un titolo dei metadati" });

    expect(partsOf(await read(titled))[0]?.text).not.toContain(
      "Un titolo dei metadati",
    );
  });

  it("leaves out the pages without text, and says how many", async () => {
    const mixed = pdfOf([
      { lines: ["Una pagina con testo."] },
      { lines: [] },
      { lines: ["7"] },
      { lines: ["Un'altra pagina con testo."] },
    ]);

    const result = await read(mixed);

    expect(result).toMatchObject({ pagesUnread: 2 });
    const text = partsOf(result)[0]?.text ?? "";
    expect(text).toContain("[Page 1]");
    expect(text).toContain("[Page 4]");
    expect(text).not.toContain("[Page 2]");
  });

  it("says a PDF with no text, as a scan, is scanned", async () => {
    expect(
      await refusalOf(read(pdfOf([{ lines: [] }, { lines: [] }]))),
    ).toEqual({ status: "empty", reason: "scanned" });
  });

  it("says a PDF with a password is protected, and one guarding its permissions only too", async () => {
    const asking = pdfOf(PROGRAMME, { encrypt: { user: "segreta" } });
    const permissions = pdfOf(PROGRAMME, { encrypt: { user: "" } });

    expect(await refusalOf(read(asking))).toEqual({
      status: "failed",
      reason: "protected",
    });
    expect(await refusalOf(read(permissions))).toEqual({
      status: "failed",
      reason: "protected",
    });
  });

  it("refuses bytes that are no PDF, whatever the name says", async () => {
    await expect(
      read(new TextEncoder().encode("<html>Not a PDF</html>")),
    ).rejects.toThrow("does not start as a PDF");
  });

  it("stops before reading a PDF of more pages than the limit", async () => {
    expect(await refusalOf(read(pdfOf(PROGRAMME), { maxPdfPages: 2 }))).toEqual(
      { status: "too-long", reason: "pages", chars: 0 },
    );
  });

  it("stops when the reading takes longer than the limit, looked at between pages", async () => {
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => {
      now += 20_000;
      return now;
    });

    const answer = await refusalOf(read(pdfOf(PROGRAMME), { pdfSeconds: 30 }));

    expect(answer).toMatchObject({ status: "too-long", reason: "time" });
  });

  it("stops after the text of one slow page, not only between pages", async () => {
    let now = 0;
    vi.spyOn(Date, "now").mockImplementation(() => {
      now += 20_000;
      return now;
    });
    const one = pdfOf([{ lines: ["Una pagina sola, lenta da leggere."] }]);

    const answer = await refusalOf(read(one, { pdfSeconds: 30 }));

    expect(answer).toMatchObject({ status: "too-long", reason: "time" });
  });

  it("stops as soon as its text is longer than run takes", async () => {
    const answer = await refusalOf(read(pdfOf(PROGRAMME), { maxChars: 40 }));

    expect(answer.status).toBe("too-long");
    expect(answer).not.toHaveProperty("reason");
  });
});

describe("read, with a PDF", () => {
  const DEPS: ReadDependencies = {
    readers: [pdfReader],
    isOn: () => true,
    maxChars: 100_000,
    touchUp: async ({ parts, media }) => ({ parts, media }),
  };

  it("answers the pages it did not read beside the text", async () => {
    const mixed = pdfOf([{ lines: ["Una pagina con testo."] }, { lines: [] }]);

    const answer = await readSourceFile(file(mixed), DEPS);

    expect(answer).toMatchObject({
      status: "read",
      reader: "pdf",
      pagesUnread: 1,
    });
  });

  it("answers a scan, a password and too many pages with their reasons", async () => {
    const scan = await readSourceFile(file(pdfOf([{ lines: [] }])), DEPS);
    const locked = await readSourceFile(
      file(pdfOf(PROGRAMME, { encrypt: { user: "segreta" } })),
      DEPS,
    );
    const long = await readSourceFile(file(pdfOf(PROGRAMME)), {
      ...DEPS,
      pdf: { maxPages: 1, seconds: 30 },
    });

    expect(scan).toEqual({ status: "empty", reader: "pdf", reason: "scanned" });
    expect(locked).toEqual({
      status: "failed",
      reader: "pdf",
      reason: "protected",
    });
    expect(long).toEqual({
      status: "too-long",
      reader: "pdf",
      reason: "pages",
      chars: 0,
    });
  });

  it("reads no PDF when mapo.ai.readers turns it off", async () => {
    const answer = await readSourceFile(file(pdfOf(PROGRAMME)), {
      ...DEPS,
      isOn: (id) => id !== "pdf",
    });

    expect(answer).toEqual({ status: "unsupported" });
  });
});

describe("read's answer in the browser, with a PDF's facts", () => {
  it("keeps the pages not read and the reasons it knows, and leaves out those it does not", () => {
    expect(
      readMapoAiReadResponse({
        status: "read",
        reader: "pdf",
        parts: [{ kind: "text", text: "x" }],
        pagesUnread: 3,
      }),
    ).toMatchObject({ pagesUnread: 3 });
    expect(
      readMapoAiReadResponse({
        status: "empty",
        reader: "pdf",
        reason: "scanned",
      }),
    ).toEqual({ status: "empty", reader: "pdf", reason: "scanned" });
    expect(
      readMapoAiReadResponse({
        status: "too-long",
        reader: "pdf",
        chars: 0,
        reason: "time",
      }),
    ).toEqual({ status: "too-long", reader: "pdf", chars: 0, reason: "time" });
    expect(
      readMapoAiReadResponse({
        status: "failed",
        reader: "pdf",
        reason: "unknown-to-this-page",
      }),
    ).toEqual({ status: "failed", reader: "pdf" });
  });
});
