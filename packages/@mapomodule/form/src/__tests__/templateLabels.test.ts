import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "vue/compiler-sfc";
import { describe, expect, it } from "vitest";

// Every word an editor reads comes from the `mapo.*` catalogs of
// @mapomodule/i18n, so a form shows in the app's language. This walks each
// component's template and lists the text written in it: static text nodes,
// the static value of label-like attributes, and the string literals a bound
// label-like attribute holds outside a `t(...)` call.

const componentsDir = fileURLToPath(
  new URL("../runtime/components", import.meta.url),
);

// Text that reads the same in every language.
const languageNeutral = new Set([
  "@mapomodule/uikit", // a package name
  "https://example.com/slug", // an example address
]);
const labelAttributes = new Set([
  "title",
  "placeholder",
  "aria-label",
  "label",
  "alt",
]);

interface TemplateProp {
  type: number;
  name: string;
  value?: { content: string };
  arg?: { content?: string };
  exp?: { content?: string };
}
interface TemplateNode {
  type: number;
  content?: string;
  props?: TemplateProp[];
  children?: TemplateNode[];
}

const words = /[A-Za-z]{2,}/;
const translated = /\bt\(\s*(["'`]).*?\1/g;
const literal = /(["'`])((?:(?!\1).)*)\1/g;

function literalsOutsideT(expression: string): string[] {
  const rest = expression.replace(translated, "");
  return [...rest.matchAll(literal)].map((match) => match[2]!);
}

function writtenText(node: TemplateNode, found: string[] = []): string[] {
  const text = node.type === 2 ? node.content!.trim() : "";
  if (words.test(text)) found.push(text);
  for (const prop of node.props ?? []) {
    const isStaticLabel = prop.type === 6 && labelAttributes.has(prop.name);
    const isBoundLabel =
      prop.type === 7 &&
      prop.name === "bind" &&
      labelAttributes.has(prop.arg?.content ?? "");
    const value = prop.value?.content ?? "";
    if (isStaticLabel && words.test(value)) found.push(value);
    if (isBoundLabel) {
      const literals = literalsOutsideT(prop.exp?.content ?? "");
      found.push(...literals.filter((each) => words.test(each)));
    }
  }
  for (const child of node.children ?? []) writtenText(child, found);
  return found;
}

const vueFiles = (readdirSync(componentsDir, { recursive: true }) as string[])
  .filter((file) => file.endsWith(".vue"))
  .sort();

describe("form components take their labels from the catalogs", () => {
  it("finds the components", () => {
    expect(vueFiles.length).toBeGreaterThan(10);
  });

  it.each(vueFiles)("%s writes no label in its template", (file) => {
    const { descriptor } = parse(
      readFileSync(join(componentsDir, file), "utf8"),
    );
    const ast = descriptor.template?.ast as TemplateNode | undefined;
    const labels = ast ? writtenText(ast) : [];
    expect(labels.filter((text) => !languageNeutral.has(text))).toEqual([]);
  });
});
