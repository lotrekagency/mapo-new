/**
 * What a reader of Mapo throws when it reads a file only to say why it
 * gives no text: a PDF that is a scan, has a password, has too many pages
 * or takes too long. `read` answers it as its status says, with its
 * reason, instead of `failed`.
 */

import type { MapoAiReadDetail } from "../../shared/gateway";

/** The answer a refusal stands for, without the reader's id. */
export type MapoAiReadRefusal =
  | { status: "empty"; reason: "scanned" }
  | { status: "failed"; reason: "protected" }
  | { status: "too-long"; reason?: "pages" | "time"; chars: number };

export class MapoAiReadRefused extends Error {
  constructor(readonly answer: MapoAiReadRefusal) {
    super(`The file is ${answer.status}${reasonOf(answer)}`);
    this.name = "MapoAiReadRefused";
  }
}

function reasonOf(answer: MapoAiReadRefusal): string {
  const reason: MapoAiReadDetail | undefined = answer.reason;
  return reason ? ` (${reason})` : "";
}
