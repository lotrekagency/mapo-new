import { describe, expect, it } from "vitest";
import {
  MAPO_AI_MAX_MEDIA_TEXT,
  withMediaMarksCut,
  withoutMediaMarks,
} from "../runtime/shared/media";

describe("withMediaMarksCut", () => {
  it("cuts a mark's alternative text longer than a mark may hold, so it is a mark", () => {
    const long = `La cupola ![${"c".repeat(400)}](M3) si apre.`;

    const cut = withMediaMarksCut(long);

    expect(cut).toBe(
      `La cupola ![${"c".repeat(MAPO_AI_MAX_MEDIA_TEXT)}](M3) si apre.`,
    );
    expect(withoutMediaMarks(long)).toBe(long);
    expect(withoutMediaMarks(cut)).toBe("La cupola si apre.");
  });

  it("writes the cut alternative text on one line, without brackets, as a reader's mark", () => {
    // An alternative text holds no `]`: a `[` is all it can have.
    const alt = `Il [Duomo   di ${"notte ".repeat(80)}`;

    const cut = withMediaMarksCut(`![${alt}](M1)`);

    expect(cut).toMatch(/^!\[Il Duomo di notte notte /);
    expect(cut.length).toBe(`![](M1)`.length + MAPO_AI_MAX_MEDIA_TEXT);
  });

  it("leaves as they are a mark within the length, an image of an address, and what is no mark", () => {
    const texts = [
      "Testo senza segni.",
      `![${"a".repeat(MAPO_AI_MAX_MEDIA_TEXT)}](M1)`,
      `![${"a".repeat(400)}](https://a.example/x.jpg)`,
      `![${"a".repeat(400)}](M0) ![${"a".repeat(400)}](M12345)`,
      `![${"a".repeat(200)}\n${"a".repeat(200)}](M1)`,
      `![${"a".repeat(400)}]`,
      `![${"a".repeat(400)}](M1`,
    ];

    for (const text of texts) expect(withMediaMarksCut(text)).toBe(text);
  });

  it("starts a mark at the first ![ of its stretch, as every reader of marks does", () => {
    const text = `![${"a".repeat(200)} ![${"b".repeat(200)}](M2) e ![${"c".repeat(400)}](M4)`;

    const cut = withMediaMarksCut(text);

    // The second `![` is part of the first mark's text: its bracket goes.
    expect(
      cut.startsWith(`![${"a".repeat(200)} !${"b".repeat(98)}](M2) e `),
    ).toBe(true);
    expect(cut.endsWith(`![${"c".repeat(300)}](M4)`)).toBe(true);
    expect(withoutMediaMarks(cut)).toBe("e");
  });

  it("stays linear on a text full of opened marks", () => {
    const text = `${"![".repeat(200_000)}](M1)`;
    const started = performance.now();

    const cut = withMediaMarksCut(text);

    expect(cut).toBe(`![${"!".repeat(MAPO_AI_MAX_MEDIA_TEXT)}](M1)`);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
