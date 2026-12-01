import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "vue/compiler-sfc";
import { describe, expect, it } from "vitest";

// Every word an editor reads comes from the `mapo.*` catalogs of
// @mapomodule/i18n, so the shell shows in the app's language. This walks each
// component's template and lists the text written in it: static text nodes,
// the static value of label-like attributes, and the string literals a bound
// label-like attribute holds outside a `t(...)` call.

const runtimeDir = fileURLToPath(new URL("../runtime", import.meta.url));
const folders = ["components", "layouts", "pages"];

// Text that reads the same in every language.
const languageNeutral = new Set([
  "Mapo", // the product's name, in the default logo
  "Mapo UI Kit —", // the product's name, before its version
  "(id:", // a record's id, before its value
]);
const labelAttributes = new Set([
  "title",
  "placeholder",
  "aria-label",
  "label",
  "alt",
  "text",
  "description",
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
const interpolation = /\$\{[^}]*\}/g;
const literal = /(["'`])((?:(?!\1).)*)\1/g;

function literalsOutsideT(expression: string): string[] {
  const rest = expression.replace(translated, "").replace(interpolation, "");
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

const vueFiles = folders
  .flatMap((folder) =>
    (readdirSync(join(runtimeDir, folder), { recursive: true }) as string[])
      .filter((file) => file.endsWith(".vue"))
      .map((file) => `${folder}/${file}`),
  )
  .sort();

describe("uikit components take their labels from the catalogs", () => {
  it("finds the components", () => {
    expect(vueFiles.length).toBeGreaterThan(30);
  });

  it.each(vueFiles)("%s writes no label in its template", (file) => {
    const { descriptor } = parse(readFileSync(join(runtimeDir, file), "utf8"));
    const ast = descriptor.template?.ast as TemplateNode | undefined;
    const labels = ast ? writtenText(ast) : [];
    expect(labels.filter((text) => !languageNeutral.has(text))).toEqual([]);
  });
});
