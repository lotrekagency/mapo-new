/**
 * A page of the web as Mapo compares its addresses: pure, for the gateway,
 * which keeps the pages a search returned, and the sanitizer, which checks
 * the pages a written text names.
 */

/**
 * An address as the key of its page: without its `#…`, nor the `utm_…`
 * parameters that say where a visit came from, which a provider may add
 * (OpenAI's citations carry `utm_source=openai`); so a page the search
 * returned, cited or named by the model with them is one page. The other
 * parameters are written again as a form writes them, in their order.
 */
export function mapoAiPageKey(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    const hash = url.indexOf("#");
    return hash >= 0 ? url.slice(0, hash) : url;
  }
  parsed.hash = "";
  const kept = [...parsed.searchParams].filter(
    ([name]) => !name.toLowerCase().startsWith("utm_"),
  );
  parsed.search = new URLSearchParams(kept).toString();
  return parsed.href;
}
