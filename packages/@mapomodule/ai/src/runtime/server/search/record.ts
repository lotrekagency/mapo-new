/**
 * The record a web search starts from: the values of the fields the AI may
 * see, as the form holds them, and the fields that are still empty. Only
 * the fields of the entity model count (`buildAiEntity()`), so a secret, an
 * exclusion or a field the AI leaves alone never leaves the server; a
 * value is read through own properties only, and only a simple one goes:
 * a text, a number, a date, a choice (by its label), a rich text without
 * its tags. Relations, media and lists stay out. Pure.
 */

import type { AiEntity, AiField, AiValueKind } from "../../shared/entity";
import {
  isEmptyFormValue,
  isSafePath,
  mapoAiValueText,
  readModelValue,
} from "../../shared/fill";

/** Characters of one value the search is told. */
export const MAX_RECORD_VALUE = 300;
/** Characters of the whole record the search is told. */
export const MAX_RECORD_CHARS = 4000;
/** Fields still to find the search is told at most. */
export const MAX_FIELDS_TO_FIND = 50;

/** The kinds of value the record tells: simple ones, as text. */
const TOLD: ReadonlySet<AiValueKind> = new Set<AiValueKind>([
  "string",
  "text",
  "html",
  "email",
  "url",
  "color",
  "integer",
  "number",
  "boolean",
  "date",
  "datetime",
  "time",
  "choice",
]);

/** The record as the search reads it. */
export interface SearchRecord {
  /** One line for each value told, "Label: value"; `""` when none is. */
  text: string;
  /** The fields still empty, by name, with what each holds. */
  toFind: { name: string; description?: string }[];
}

/**
 * The record of a search from the form's values, by the fields of `model`.
 * @param values the form's values, by its keys: outside data
 */
export function searchRecordOf(
  model: AiEntity,
  values: Record<string, unknown>,
): SearchRecord {
  const lines: string[] = [];
  const toFind: SearchRecord["toFind"] = [];
  let chars = 0;
  for (const field of model.fields) {
    const name = nameOf(field);
    const value = isSafePath(field.key)
      ? readModelValue(values, field.key)
      : undefined;
    if (isEmptyFormValue(value)) {
      if (toFind.length < MAX_FIELDS_TO_FIND) {
        const about = field.description ?? field.hint;
        toFind.push({ name, ...(about ? { description: about } : {}) });
      }
      continue;
    }
    if (!TOLD.has(field.kind)) continue;
    const text = valueOf(field, value);
    if (!text) continue;
    const line = `${name}: ${text}`;
    if (chars + line.length > MAX_RECORD_CHARS) continue;
    lines.push(line);
    chars += line.length + 1;
  }
  return { text: lines.join("\n"), toFind };
}

/** A field's name for the model: its label, else its key. */
function nameOf(field: AiField): string {
  return (field.label ?? field.key).replace(/\s+/g, " ").trim() || field.key;
}

/**
 * A value as one line of text: a choice by its label, anything else as
 * the operator would read it (`mapoAiValueText()`), cut. `""` for a value
 * that is no simple one, such as an object of languages.
 */
function valueOf(field: AiField, value: unknown): string {
  const isPlain =
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean";
  if (!isPlain) return "";
  const choice = field.choices?.find(
    (one) => String(one.value) === String(value),
  );
  return mapoAiValueText(choice ? choice.label : value, MAX_RECORD_VALUE);
}
