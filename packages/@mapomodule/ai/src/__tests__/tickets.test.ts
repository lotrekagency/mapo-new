import { describe, expect, it } from "vitest";
import {
  MEDIA_TICKET_DAYS,
  type MediaTicketFacts,
  issueMediaTicket,
  mediaTicketKey,
  readMediaTicket,
} from "../runtime/server/media/ticket";

const SECRET = "s".repeat(32);
const NOW = 1_800_000_000;
const FACTS: MediaTicketFacts = {
  user: "7",
  url: "https://museo.example/img/cupola.jpg",
  kind: "image",
  origin: "operator",
  expires: NOW + MEDIA_TICKET_DAYS * 86_400,
};

/** The payload and the signature of a ticket. */
function partsOf(ticket: string): [string, string] {
  const [payload = "", signature = ""] = ticket.split(".");
  return [payload, signature];
}

/** A payload's facts, as JSON. */
function decoded(payload: string): Record<string, unknown> {
  const binary = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(
    new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))),
  );
}

function encoded(facts: Record<string, unknown>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(facts));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("the tickets of a source's media", () => {
  it("gives the facts back to the user it was given to, until it expires", async () => {
    const key = await mediaTicketKey(SECRET);
    const ticket = await issueMediaTicket(FACTS, key);

    expect(await readMediaTicket(ticket, key, "7", NOW)).toEqual({
      status: "valid",
      facts: FACTS,
    });
    expect(await readMediaTicket(ticket, key, "7", FACTS.expires)).toEqual({
      status: "expired",
    });
  });

  it("carries its facts in clear, signed: the user sees only their own", async () => {
    const key = await mediaTicketKey(SECRET);
    const [payload] = partsOf(await issueMediaTicket(FACTS, key));

    expect(decoded(payload)).toEqual({
      v: 1,
      u: "7",
      a: FACTS.url,
      k: "image",
      o: "operator",
      e: FACTS.expires,
    });
  });

  it("is invalid for another user, with other facts, another signature or another secret", async () => {
    const key = await mediaTicketKey(SECRET);
    const ticket = await issueMediaTicket(FACTS, key);
    const [payload, signature] = partsOf(ticket);
    const elsewhere = encoded({
      ...decoded(payload),
      a: "http://localhost:3000/admin",
    });
    const flipped = `${signature.slice(0, -2)}${signature.endsWith("A") ? "B" : "A"}${signature.slice(-1)}`;
    const otherKey = await mediaTicketKey("o".repeat(32));

    const invalid = { status: "invalid" };
    expect(await readMediaTicket(ticket, key, "8", NOW)).toEqual(invalid);
    expect(
      await readMediaTicket(`${elsewhere}.${signature}`, key, "7", NOW),
    ).toEqual(invalid);
    expect(
      await readMediaTicket(`${payload}.${flipped}`, key, "7", NOW),
    ).toEqual(invalid);
    expect(await readMediaTicket(ticket, otherKey, "7", NOW)).toEqual(invalid);
  });

  it("reads anything else as no ticket", async () => {
    const key = await mediaTicketKey(SECRET);
    const ticket = await issueMediaTicket(FACTS, key);
    const invalid = { status: "invalid" };

    for (const value of [
      undefined,
      42,
      "",
      "one-part",
      `${ticket}.more`,
      "a+b.c/d",
      "x".repeat(9000),
    ]) {
      expect(await readMediaTicket(value, key, "7", NOW)).toEqual(invalid);
    }
  });

  it("refuses facts of another shape, even signed", async () => {
    const key = await mediaTicketKey(SECRET);
    const sign = async (facts: Record<string, unknown>) => {
      const payload = encoded(facts);
      const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(payload),
      );
      const bytes = new Uint8Array(signature);
      return `${payload}.${btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "")}`;
    };
    const base = {
      v: 1,
      u: "7",
      a: FACTS.url,
      k: "image",
      o: "operator",
      e: FACTS.expires,
    };

    expect(
      await readMediaTicket(await sign(base), key, "7", NOW),
    ).toMatchObject({ status: "valid" });
    for (const facts of [
      { ...base, v: 2 },
      { ...base, k: "program" },
      { ...base, e: "tomorrow" },
      { ...base, u: 7 },
    ]) {
      expect(await readMediaTicket(await sign(facts), key, "7", NOW)).toEqual({
        status: "invalid",
      });
    }
  });
});
