// Reading the value of the color field.

const LONG_HEX = /^#?([0-9a-f]{6})$/i;
const SHORT_HEX = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i;

/**
 * A color the way the color field stores it: `#rrggbb` in lower case. Reads
 * `#rrggbb` and `#rgb`, with or without the `#`, in either case; `null` for
 * anything else, the empty string included.
 */
export function readHexColor(raw: unknown): string | null {
  const isText = typeof raw === "string";
  if (!isText) return null;
  const text = raw.trim();
  const long = LONG_HEX.exec(text);
  if (long) return `#${long[1]!.toLowerCase()}`;
  const short = SHORT_HEX.exec(text);
  if (!short) return null;
  const [, red, green, blue] = short;
  return `#${red}${red}${green}${green}${blue}${blue}`.toLowerCase();
}

/**
 * Whether typed text is a whole color: six hex digits, with or without the
 * `#`. Three digits count only once the input loses focus, so typing `#ff0`
 * on the way to `#ff0080` does not store yellow first.
 */
export function isWholeHexColor(raw: string): boolean {
  return LONG_HEX.test(raw.trim());
}
