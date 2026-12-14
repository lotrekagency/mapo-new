/**
 * The record a call of `write` reads, the part "Record" of its material:
 * the values the form holds now, for the fields the AI may see, so the
 * model writes from the record and rewrites a text it already holds. Only
 * the fields of the entity model count (`buildAiEntity()`), so a secret,
 * an exclusion or a field the AI leaves alone never leaves the server, and
 * a value is read through own properties only.
 *
 * Unlike the record a web search is told (`search/record.ts`), texts go
 * whole up to a bound each, rich text as Markdown with its paragraphs,
 * headings and lists, and a related record by its name where the request
 * lists the records of its relation. What is cut says so, in the text the
 * model reads. Pure.
 */

import type { AiChoice, AiEntity, AiField } from "../../shared/entity";
import {
  isEmptyFormValue,
  isSafePath,
  mapoAiValueText,
  readModelValue,
} from "../../shared/fill";
import { htmlToMarkdown } from "../readers/html";

/** Characters of one value the model reads; a longer one is cut, and says so. */
export const MAX_WRITE_RECORD_VALUE = 4000;

/** The least room worth giving a value cut to fit: less, and it is left out. */
const MIN_CUT_ROOM = 200;

/** The record of a call of `write`, as the model reads it. */
export interface WriteRecord {
  /** One entry per value, "Label: value"; `""` when the record holds none. */
  text: string;
  /** A value was cut, or left out, to fit. */
  cut: boolean;
}

/**
 * The record of a call of `write` from the form's values, by the fields of
 * `model`, within `room` characters: what `maxSourceChars` leaves once the
 * other parts are counted.
 * @param values The form's values, by its keys: outside data.
 * @param choices The records of a relation, by the field's key, as the
 *   request lists them for the AI: a related record goes by its name only
 *   when it is among them.
 */
export function writeRecordOf(
  model: AiEntity,
  values: Record<string, unknown>,
  room: number,
  choices: Readonly<Record<string, readonly AiChoice[]>> = {},
): WriteRecord {
  const entries: string[] = [];
  let used = 0;
  let left = 0;
  let cut = false;
  for (const field of model.fields) {
    if (!isSafePath(field.key)) continue;
    const value = readModelValue(values, field.key);
    if (isEmptyFormValue(value)) continue;
    const text = valueOf(field, value, choices[field.key]);
    if (!text) continue;
    const name = nameOf(field);
    const whole = shortened(text, MAX_WRITE_RECORD_VALUE);
    const entry = entryOf(name, whole);
    const free = room - used;
    if (entry.length + 1 <= free) {
      entries.push(entry);
      used += entry.length + 1;
      cut ||= whole !== text;
      continue;
    }
    // Room for part of it: the part, marked; else the value stays out.
    const roomForText = free - name.length - 64;
    if (roomForText >= MIN_CUT_ROOM) {
      const part = entryOf(name, shortened(text, roomForText));
      entries.push(part);
      used += part.length + 1;
      cut = true;
      continue;
    }
    left += 1;
    cut = true;
  }
  if (left)
    entries.push(`[${left} more values left out: the material is full]`);
  return { text: entries.join("\n"), cut };
}

/** A field's name for the model: its label, else its key. */
function nameOf(field: AiField): string {
  return (field.label ?? field.key).replace(/\s+/g, " ").trim() || field.key;
}

/** One value as an entry: on its line, or below its name when it has lines of its own. */
function entryOf(name: string, text: string): string {
  return text.includes("\n") ? `${name}:\n${text}\n` : `${name}: ${text}`;
}

/** A text cut to `max` characters at a word, with what was left out said. */
function shortened(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const space = Math.max(head.lastIndexOf(" "), head.lastIndexOf("\n"));
  const at = space > max * 0.8 ? space : max;
  return `${text.slice(0, at).trimEnd()} … [cut: ${at} of ${text.length} characters]`;
}

/**
 * A value as the model reads it: a text as the form holds it (a text of
 * several values, its values in a row), rich text as Markdown, a choice
 * and a listed related record by their labels, any other simple value as
 * the operator reads it. `""` for what the record does not tell: media,
 * lists, a related record not listed.
 */
function valueOf(
  field: AiField,
  value: unknown,
  listed: readonly AiChoice[] | undefined,
): string {
  switch (field.kind) {
    case "html":
      return typeof value === "string" ? richText(value) : "";
    case "text":
      return typeof value === "string" ? lines(value) : "";
    case "string":
    case "email":
    case "url":
    case "color":
      if (typeof value === "string") return oneLine(value);
      return Array.isArray(value)
        ? mapoAiValueText(value, MAX_WRITE_RECORD_VALUE)
        : "";
    case "choice":
      return labelsOf(value, field.choices);
    case "relation":
      return labelsOf(value, listed ?? field.choices);
    case "media":
    case "list":
    case "coordinates":
      return "";
    default:
      return mapoAiValueText(value, MAX_WRITE_RECORD_VALUE);
  }
}

/** Rich text as Markdown: its paragraphs, headings, lists and links kept. */
function richText(html: string): string {
  const isMarkup = /<[a-z/][^>]*>/i.test(html);
  const markdown = isMarkup ? htmlToMarkdown(html) : html;
  return lines(markdown);
}

/** A text with its lines: no carriage return, at most one blank line in a row. */
function lines(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A text on one line. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The keys a related record held as an object is known by. */
const ID_KEYS = ["id", "pk", "value"] as const;

/**
 * The labels of the values a choice or a relation holds: by the listed
 * choice whose value it is, a related record held as an object by its id.
 * `""` when one is not listed: the name a record carries never goes, since
 * a relation the request does not list may be one whose names must not
 * reach the provider (`ai: { list: false }`).
 */
function labelsOf(
  value: unknown,
  choices: readonly AiChoice[] | undefined,
): string {
  const held: unknown[] = Array.isArray(value) ? value : [value];
  const labels: string[] = [];
  for (const one of held) {
    const label = labelOf(one, choices ?? []);
    if (!label) return "";
    labels.push(label);
  }
  return labels.join(", ");
}

function labelOf(one: unknown, choices: readonly AiChoice[]): string {
  const isObject = typeof one === "object" && one !== null;
  const own = (key: string): unknown =>
    isObject && Object.hasOwn(one, key) ? Reflect.get(one, key) : undefined;
  const ids = isObject ? ID_KEYS.map(own) : [one];
  for (const id of ids) {
    const isScalar = typeof id === "string" || typeof id === "number";
    if (!isScalar) continue;
    const choice = choices.find(
      (option) => String(option.value) === String(id),
    );
    if (choice) return oneLine(choice.label);
  }
  return "";
}
