/**
 * The report of the cases of `write`. A request asks for a text,
 * never for one value, so the code measures what a reader notices first,
 * field by field: a text left empty, shorter or longer than the case asks,
 * a body without section headings, a fact of the request, the record or
 * the material the text leaves out, and what the gateway's checks flag (a
 * number no source gives, a placeholder, a passage copied, a length past
 * the field's). A text is `right` when nothing of these is found. It also
 * says whether the banner ticks it from the start, its facts and how many
 * a source verifies.
 */
import {
  mapoAiPreselected,
  summarizeMapoAiFill,
} from "../src/runtime/shared/magicFill";
import type { MapoAiFillEntry } from "../src/runtime/shared/fill";
import type { EvalWriteExpected } from "./case";
import type { EvalWriteRun } from "./run";
import { cell, costOf, money, percent, plain, seconds } from "./score";
import type { EvalPrice } from "./score";

/** What falls short in a text written. */
export type EvalWriteProblem =
  | "empty"
  | "short"
  | "long"
  | "no-headings"
  | "lacks"
  | "unsourced"
  | "placeholders"
  | "copied"
  | "too-long"
  | "too-short";

export interface EvalWriteFieldScore {
  key: string;
  /** Words of its text, as a reader counts them. */
  words: number;
  /** Section headings of rich text: `h2` and `h3`. */
  headings: number;
  /** The facts the answer gives the text, and those a source verifies. */
  facts: number;
  verified: number;
  /** What falls short, each with its detail: "55 of 120 words", "120". */
  problems: { kind: EvalWriteProblem; detail: string }[];
  /** The banner ticks it from the start: no check asks to fix it. */
  ticked: boolean;
}

export interface EvalWriteCaseScore {
  id: string;
  title: string;
  /** The model answered, refused, or the call failed. */
  answer: "answered" | "refused" | "failed";
  /** Why the call failed, or the model's refusal. */
  note?: string;
  ms: number;
  usage?: { inputTokens: number; outputTokens: number };
  cost?: number;
  /** Pages the call's web search returned, for a case that searched. */
  pages?: number;
  fields: EvalWriteFieldScore[];
}

export interface EvalWriteTotals {
  cases: number;
  /** The texts the cases ask for, and those with nothing found. */
  texts: number;
  right: number;
  /** Texts by what falls short in them: one text may count in several. */
  problems: Record<EvalWriteProblem, number>;
  /** Texts the banner ticks from the start. */
  ticked: number;
  facts: number;
  verified: number;
  inputTokens: number;
  outputTokens: number;
  ms: number;
  /** In the currency of the prices; absent without a price. */
  cost?: number;
}

export interface EvalWriteReport {
  format: 1;
  provider: string;
  model: string;
  /** When it ran, as the caller gives it. */
  date: string;
  currency?: string;
  totals: EvalWriteTotals;
  cases: EvalWriteCaseScore[];
}

const PROBLEMS: readonly EvalWriteProblem[] = [
  "empty",
  "short",
  "long",
  "no-headings",
  "lacks",
  "unsourced",
  "placeholders",
  "copied",
  "too-long",
  "too-short",
];

const HEADING = /<h[23][\s>]/g;
const ENTITIES: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};

/** A text as a reader reads it: no tags, entities as their characters. */
function readable(text: string): string {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity]);
}

/** Words of a text: runs with a letter or a digit. */
function wordsIn(text: string): number {
  return readable(text)
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/** What falls short in a text against what the case asks of it. */
function shortfalls(
  text: string,
  expected: EvalWriteExpected,
): EvalWriteFieldScore["problems"] {
  const words = wordsIn(text);
  if (words === 0) return [{ kind: "empty", detail: "" }];
  const problems: EvalWriteFieldScore["problems"] = [];
  const isShort = expected.minWords !== undefined && words < expected.minWords;
  if (isShort) {
    problems.push({
      kind: "short",
      detail: `${words} of ${expected.minWords} words`,
    });
  }
  const isLong = expected.maxWords !== undefined && words > expected.maxWords;
  if (isLong) {
    problems.push({
      kind: "long",
      detail: `${words} of ${expected.maxWords} words`,
    });
  }
  const hasHeadings = (text.match(HEADING) ?? []).length > 0;
  if (expected.headings && !hasHeadings) {
    problems.push({ kind: "no-headings", detail: "" });
  }
  const said = plain(readable(text));
  for (const phrase of expected.phrases ?? []) {
    if (!said.includes(plain(phrase))) {
      problems.push({ kind: "lacks", detail: phrase });
    }
  }
  return problems;
}

/** What the gateway's checks flagged in a text. */
function flagged(entry: MapoAiFillEntry): EvalWriteFieldScore["problems"] {
  const checks = entry.written?.checks ?? {};
  const problems: EvalWriteFieldScore["problems"] = [];
  if (checks.unsourced?.length) {
    problems.push({ kind: "unsourced", detail: checks.unsourced.join(", ") });
  }
  if (checks.placeholders?.length) {
    problems.push({
      kind: "placeholders",
      detail: checks.placeholders.join(", "),
    });
  }
  if (checks.copied?.length) {
    const words = checks.copied.map((passage) => passage.words).join(", ");
    problems.push({ kind: "copied", detail: `${words} words` });
  }
  if (checks.tooLong) {
    const { chars, max } = checks.tooLong;
    problems.push({ kind: "too-long", detail: `${chars} of ${max}` });
  }
  if (checks.tooShort) {
    const { chars, min } = checks.tooShort;
    problems.push({ kind: "too-short", detail: `${chars} of ${min}` });
  }
  return problems;
}

/** The text of an entry, as the form would take it; empty when it gives none. */
function textOf(entry: MapoAiFillEntry | undefined): string {
  const outcome = entry?.outcome;
  if (outcome?.status !== "filled") return "";
  return typeof outcome.value === "string" ? outcome.value : "";
}

function scoreCase(
  run: EvalWriteRun,
  price: EvalPrice | undefined,
): EvalWriteCaseScore {
  const { case: evalCase, answer } = run;
  const response = answer?.response;
  const usage = response?.usage;
  const status: EvalWriteCaseScore["answer"] = !response
    ? "failed"
    : response.status === "answered"
      ? "answered"
      : "refused";
  const note =
    run.error ??
    (response?.status === "refused" ? response.refusal : undefined);
  const entries = answer?.entries ?? [];
  const ticked = new Set(
    mapoAiPreselected(
      summarizeMapoAiFill(
        entries.map((entry) => ({ ...entry, applied: false })),
      ),
    ),
  );
  const fields = Object.entries(evalCase.expect).map(
    ([key, expected]): EvalWriteFieldScore => {
      const entry = entries.find((one) => one.key === key);
      const text = textOf(entry);
      const facts = entry?.written?.facts ?? [];
      const found = shortfalls(text, expected);
      const isEmpty = found.some((problem) => problem.kind === "empty");
      return {
        key,
        words: wordsIn(text),
        headings: (text.match(HEADING) ?? []).length,
        facts: facts.length,
        verified: facts.filter((fact) => fact.verified).length,
        problems: entry && !isEmpty ? [...found, ...flagged(entry)] : found,
        ticked: entry !== undefined && !isEmpty && ticked.has(entry.path),
      };
    },
  );
  const sources =
    response?.status === "answered" && response.task === "write"
      ? response.sources
      : undefined;
  return {
    id: evalCase.id,
    title: evalCase.title,
    answer: status,
    ...(note ? { note } : {}),
    ms: Math.round(run.ms),
    ...(usage
      ? {
          usage: {
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
          },
        }
      : {}),
    ...(usage && price ? { cost: costOf(usage, price) } : {}),
    ...(sources ? { pages: sources.length } : {}),
    fields,
  };
}

/**
 * The report of a run of the cases of `write`: every text measured, and
 * the totals.
 * @param meta The provider, the model and when it ran; the price of the
 *   model, for the costs, and its currency.
 */
export function scoreWriteEvaluation(
  runs: readonly EvalWriteRun[],
  meta: {
    provider: string;
    model: string;
    date: string;
    price?: EvalPrice;
    currency?: string;
  },
): EvalWriteReport {
  const cases = runs.map((run) => scoreCase(run, meta.price));
  const fields = cases.flatMap((one) => one.fields);
  const sum = (pick: (one: EvalWriteCaseScore) => number) =>
    cases.reduce((total, one) => total + pick(one), 0);
  const withProblem = (kind: EvalWriteProblem) =>
    fields.filter((field) => field.problems.some((one) => one.kind === kind))
      .length;
  const totals: EvalWriteTotals = {
    cases: cases.length,
    texts: fields.length,
    right: fields.filter((field) => field.problems.length === 0).length,
    problems: Object.fromEntries(
      PROBLEMS.map((kind) => [kind, withProblem(kind)]),
    ) as Record<EvalWriteProblem, number>,
    ticked: fields.filter((field) => field.ticked).length,
    facts: fields.reduce((total, field) => total + field.facts, 0),
    verified: fields.reduce((total, field) => total + field.verified, 0),
    inputTokens: sum((one) => one.usage?.inputTokens ?? 0),
    outputTokens: sum((one) => one.usage?.outputTokens ?? 0),
    ms: sum((one) => one.ms),
    ...(meta.price ? { cost: sum((one) => one.cost ?? 0) } : {}),
  };
  return {
    format: 1,
    provider: meta.provider,
    model: meta.model,
    date: meta.date,
    ...(meta.currency ? { currency: meta.currency } : {}),
    totals,
    cases,
  };
}

/** A problem as the report writes it: "short (55 of 120 words)". */
function problemText(problem: EvalWriteFieldScore["problems"][number]) {
  return problem.detail ? `${problem.kind} (${problem.detail})` : problem.kind;
}

/** The report as a page to read: the totals, then each case text by text. */
export function renderWriteReport(report: EvalWriteReport): string {
  const { totals } = report;
  const counted = PROBLEMS.filter((kind) => totals.problems[kind] > 0)
    .map((kind) => `${kind} ${totals.problems[kind]}`)
    .join(", ");
  const lines = [
    `# Write evaluation: ${report.provider} · ${report.model}`,
    "",
    `${report.date} · ${totals.cases} cases, ${totals.texts} texts`,
    "",
    "| Right | Ticked | Facts verified | Tokens in / out | Time | Cost |",
    "| ----- | ------ | -------------- | --------------- | ---- | ---- |",
    `| ${totals.right} of ${totals.texts} | ${totals.ticked} | ${totals.verified} of ${totals.facts} (${percent(totals.verified, totals.facts)}) | ${totals.inputTokens} / ${totals.outputTokens} | ${seconds(totals.ms)} | ${money(totals.cost, report.currency)} |`,
    "",
    `Found: ${counted || "nothing"}.`,
  ];
  for (const one of report.cases) {
    const usage = one.usage
      ? ` · ${one.usage.inputTokens} / ${one.usage.outputTokens} tokens`
      : "";
    const pages = one.pages === undefined ? "" : ` · ${one.pages} pages`;
    lines.push(
      "",
      `## ${one.id}`,
      "",
      one.title,
      "",
      `${one.answer} · ${seconds(one.ms)}${usage}${pages}${one.note ? ` · ${cell(one.note)}` : ""}`,
      "",
      "| Text | Words | Headings | Facts verified | Ticked | Found |",
      "| ---- | ----- | -------- | -------------- | ------ | ----- |",
    );
    for (const field of one.fields) {
      const found = field.problems.map(problemText).join("; ") || "–";
      lines.push(
        `| ${field.key} | ${field.words} | ${field.headings} | ${field.verified} of ${field.facts} | ${field.ticked ? "yes" : "no"} | ${cell(found)} |`,
      );
    }
  }
  return `${lines.join("\n")}\n`;
}
