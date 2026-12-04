/**
 * A URL query value as the router holds it. Spelled out here rather than
 * imported from `vue-router`, which this package only has as a dev dependency.
 */
type QueryValue = string | null | (string | null)[];

/**
 * The page sizes the media library offers: the configured ones with the
 * default among them, ascending, so the gallery's select always has a label
 * for the size on screen.
 */
export function pageSizeChoices(
  options: number[],
  defaultSize: number,
): number[] {
  return [...new Set([...options, defaultSize])].sort((a, b) => a - b);
}

/**
 * The page size a URL asks for with `?page_size=`, when the library offers
 * it, else `fallback`: a size typed in the address bar cannot load more media
 * at once than the select does.
 */
export function pageSizeFromQuery(
  value: unknown,
  choices: number[],
  fallback: number,
): number {
  const size = Number(value);
  const isOffered = choices.includes(size);
  return isOffered ? size : fallback;
}

/**
 * `query` with the page size, as `MapoList` keeps it: `page_size` written when
 * the size is not the default, dropped when it is.
 */
export function queryWithPageSize(
  query: Record<string, QueryValue>,
  size: number,
  defaultSize: number,
): Record<string, QueryValue> {
  const next = { ...query };
  delete next.page_size;
  const isDefault = size === defaultSize;
  if (!isDefault) next.page_size = String(size);
  return next;
}
