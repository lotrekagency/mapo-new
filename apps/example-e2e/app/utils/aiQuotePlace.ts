// Where the gateway found a quote of the AI (`quote.at` of run's answer):
// the part of the source that holds it, a file or a web page by its name,
// and a PDF's page. The AI's own `where` is a hint nothing checks, so the
// lab never shows it.
import type { AiQuote } from "mapomodule/types";

/** "open-data.pdf, page 2", the part alone, the page alone, or `""`. */
export function aiQuotePlace(quote: AiQuote | undefined): string {
  const at = quote?.found ? quote.at : undefined;
  const page = at?.page ? `page ${at.page}` : "";
  return [at?.part ?? "", page].filter(Boolean).join(", ");
}
