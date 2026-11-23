/**
 * The tickets of a source's media (R172, R176): what lets the gateway fetch
 * a medium a reading found, and nothing else, so the gateway is no proxy
 * for any address. A ticket carries its facts in clear (the user it was
 * given to, the address, the medium's kind, where it was found, when it
 * expires) and an HMAC over them, with a key derived from the module's
 * secret through HKDF, with a purpose of its own. The gateway keeps
 * nothing: a ticket proves itself. It opens nothing alone either: a fetch
 * still checks the session, the permission and the rules of links of its
 * moment. A new secret makes every ticket invalid. Pure: WebCrypto.
 */

import { isMediaKind, type MapoAiMediaKind } from "../../shared/media";
import { isRecord } from "../../shared/guards";

/** Days a ticket is valid. */
export const MEDIA_TICKET_DAYS = 7;
/**
 * Where the media of a file the operator gave were found. `#` is in no
 * host, so no page's host can be taken for the operator.
 */
export const OPERATOR_ORIGIN = "#operator";
/** The format of a ticket's facts. */
const VERSION = 1;
/** The most characters of a ticket that are read. */
const MAX_TICKET = 8192;
const encoder = new TextEncoder();

/** What a ticket says. */
export interface MediaTicketFacts {
  /** The user it was given to, by the backend's id. */
  user: string;
  /** The medium's address. */
  url: string;
  /** The medium's kind, as the source said it. */
  kind: MapoAiMediaKind;
  /**
   * Where it was found: {@link OPERATOR_ORIGIN} for a file the operator
   * gave; the host of a page read from a link. A host `allow` opens is
   * reached only from the operator's files, or from a page of that same
   * host.
   */
  origin: string;
  /** When it expires, in seconds since 1970. */
  expires: number;
}

/** What reading a ticket says. */
export type MediaTicketReading =
  | { status: "valid"; facts: MediaTicketFacts }
  | { status: "invalid" }
  | { status: "expired" };

const keys = new Map<string, Promise<CryptoKey>>();

/** The key the tickets are signed with, derived once for each secret. */
export function mediaTicketKey(secret: string): Promise<CryptoKey> {
  let key = keys.get(secret);
  if (!key) {
    key = deriveKey(secret);
    // One secret at a time: a new one leaves the old key behind.
    keys.clear();
    keys.set(secret, key);
  }
  return key;
}

async function deriveKey(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    "HKDF",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: encoder.encode("mapo-ai"),
      info: encoder.encode("mapo-ai/media-ticket"),
    },
    material,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign", "verify"],
  );
}

/** A ticket for a medium, signed with `key`. */
export async function issueMediaTicket(
  facts: MediaTicketFacts,
  key: CryptoKey,
): Promise<string> {
  const payload = base64url(
    encoder.encode(
      JSON.stringify({
        v: VERSION,
        u: facts.user,
        a: facts.url,
        k: facts.kind,
        o: facts.origin,
        e: facts.expires,
      }),
    ),
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload),
  );
  return `${payload}.${base64url(new Uint8Array(signature))}`;
}

/**
 * What a ticket says, as outside data: `invalid` for a ticket that is not
 * one, whose signature does not hold, or given to another user; `expired`
 * past its time.
 * @param now seconds since 1970
 */
export async function readMediaTicket(
  ticket: unknown,
  key: CryptoKey,
  user: string,
  now: number,
): Promise<MediaTicketReading> {
  const invalid = { status: "invalid" } as const;
  const isText = typeof ticket === "string" && ticket.length <= MAX_TICKET;
  if (!isText) return invalid;
  const [payload = "", signature = "", rest] = ticket.split(".");
  if (rest !== undefined) return invalid;
  const signatureBytes = fromBase64url(signature);
  const payloadBytes = fromBase64url(payload);
  if (!signatureBytes || !payloadBytes) return invalid;
  const holds = await crypto.subtle.verify(
    "HMAC",
    key,
    signatureBytes,
    encoder.encode(payload),
  );
  if (!holds) return invalid;
  const facts = factsOf(payloadBytes);
  if (!facts) return invalid;
  if (facts.user !== user) return invalid;
  return facts.expires > now
    ? { status: "valid", facts }
    : { status: "expired" };
}

/** The facts a signed payload holds; `undefined` when it holds none. */
function factsOf(bytes: Uint8Array): MediaTicketFacts | undefined {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
  if (!isRecord(value) || value.v !== VERSION) return undefined;
  const { u: user, a: url, k: kind, o: origin, e: expires } = value;
  const isFacts =
    typeof user === "string" &&
    typeof url === "string" &&
    typeof kind === "string" &&
    isMediaKind(kind) &&
    typeof origin === "string" &&
    typeof expires === "number" &&
    Number.isSafeInteger(expires);
  return isFacts ? { user, url, kind, origin, expires } : undefined;
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** The bytes of a base64url text; `undefined` for one that is not. */
function fromBase64url(text: string): Uint8Array<ArrayBuffer> | undefined {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text === "") return undefined;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return undefined;
  }
}

/**
 * A host as the origins of media compare it: lowercase, without the dots
 * a fully qualified name may end with, as the rules of links read it.
 */
export function mediaHostOf(url: URL): string {
  return url.hostname.replace(/\.+$/, "").toLowerCase();
}
