<script setup lang="ts">
/**
 * Magic Fill above the detail's form: where a call is, with Cancel; why it
 * failed, or that the model refused; and the summary of the session, in
 * view until it ends, beside a later failure or refusal: what went into
 * the form, what the operator kept or changed, what the record already
 * held, what to set by hand, what the gateway discarded and what the AI
 * did not find, with Undo all. Below it, the preview of the values that
 * wait: to fill, written by Write (each fact with its source, and what
 * the checks found), to replace (before and after), without proof, each
 * with a tick, and Apply for the ticked ones; the pages Write's search
 * returned, with "Add to links"; for a media field Write gave words for,
 * the library's media they find, for the operator to pick one. A value
 * that names media of the
 * source shows each with its thumbnail and what became of it (looked for
 * in the library, fetched and checked, refused); a list of media ticks
 * each one; the folder of the uploads is above, with the uploads under
 * way, and the cleaning of what the session uploaded opens here. On a
 * phone, where the sidebar card comes after the form, and on a page that
 * leaves out the sidebar's button, it also opens the panel. The module
 * adds it to every `MapoDetail`, with the button.
 */
import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from "vue";
import {
  joinMagicFill,
  useMapoAiMagicFill,
} from "../composables/useMapoAiMagicFill";
import type { MapoAiMagicFillDetail } from "../composables/useMapoAiMagicFill";
import type {
  MapoAiMagicFillLibraryPick,
  MapoAiMagicFillMedium,
  MapoAiMediaLibrary,
} from "../composables/magicFillMedia";
import type { MapoAiLibraryMedium } from "../shared/mediaFill";
import type { MapoAiMediaKind } from "../shared/media";
import { mapoAiQuotePlace, mapoAiValueText } from "../shared/fill";
import { mapoAiPageName } from "../shared/search";
import { mapoAiWriteCheckLines } from "../shared/write";
import type { AiWrittenFact } from "../shared/sanitize";
import { effectiveMatch, isExactMatch } from "../shared/relations";
import type {
  MapoAiProposedItem,
  MapoAiToConfirm,
  MapoAiWaitReason,
} from "../shared/magicFill";

const props = defineProps<{
  /** The detail it fills: the context of `MapoDetail`, from `useMapoDetail()`. */
  detail: MapoAiMagicFillDetail;
  /** The app's media library, where the media of a source go up: the plugin of Magic Fill gives uikit's. */
  library?: MapoAiMediaLibrary;
}>();

/** Seconds of waiting after which the banner says that a call can take minutes. */
const SLOW_AFTER_SECONDS = 20;

const magic = useMapoAiMagicFill(props.detail, { library: props.library });
const { t, available, choices, phase, startedAt, summary, open, selected } =
  magic;
const { error, response, fields, rounds, answers } = magic.fill;
const presence = joinMagicFill(magic, "banner");
onBeforeUnmount(presence.leave);
// The first of the button and the banner renders the panel.
const { isFirst: rendersPanel, hasAction } = presence;

// The time the call takes, counted every second while it runs.
const now = shallowRef(Date.now());
let ticking: ReturnType<typeof globalThis.setInterval> | undefined;
function stopTicking(): void {
  if (ticking !== undefined) globalThis.clearInterval(ticking);
  ticking = undefined;
}
onMounted(() => {
  watch(
    phase,
    (value) => {
      stopTicking();
      if (value === "idle") return;
      now.value = Date.now();
      ticking = globalThis.setInterval(() => {
        now.value = Date.now();
      }, 1000);
    },
    { immediate: true },
  );
});
onBeforeUnmount(stopTicking);

const isRunning = computed(() => phase.value !== "idle");
const seconds = computed(() =>
  startedAt.value === undefined
    ? 0
    : Math.max(0, Math.floor((now.value - startedAt.value) / 1000)),
);
const isSlow = computed(() => seconds.value >= SLOW_AFTER_SECONDS);
const phaseText = computed(() => {
  if (phase.value === "describing") {
    return t("mapo.ai.magicFill.phases.describing");
  }
  const picked = magic.choice.value;
  const minutes = Math.floor(seconds.value / 60);
  const rest = String(seconds.value % 60).padStart(2, "0");
  return t("mapo.ai.magicFill.phases.waiting", {
    provider: picked?.providerLabel ?? "",
    model: picked?.model ?? "",
    elapsed: `${minutes}:${rest}`,
  });
});

const refusal = computed(() =>
  response.value?.status === "refused" ? response.value.refusal : undefined,
);
const isUnreadable = computed(
  () =>
    response.value?.status === "answered" && !response.value.result.readable,
);
// The model of the session's last answer: a refusal has its own line, and a
// session restored from a draft has no answer of this page.
const answeredBy = computed(() => answers.value.at(-1)?.provider);
// Something of the AI's in the form that Undo all would put back.
const hasApplied = computed(() => fields.value.some((field) => field.undoable));
// The marks that wait for the operator: "Next to check" takes them there.
const toCheckCount = computed(() => magic.toCheck.value.length);
// The last answer joined the session and gave no field a new value, the
// first answer included: it says so, while the session's summary stays. A
// value the record already held is nothing new.
const isNothingNew = computed(() => {
  const last = rounds.value;
  const reply = response.value;
  const isJoined = reply?.status === "answered" && reply.result.readable;
  if (last === 0 || !isJoined) return false;
  const isNew = (field: (typeof fields.value)[number]) =>
    field.round === last &&
    field.outcome.status === "filled" &&
    field.action !== "unchanged";
  return !fields.value.some(isNew);
});
/** A group of the preview, and the reasons its title already says. */
interface PreviewGroup {
  key: "toFill" | "written" | "toReplace" | "unproven";
  items: MapoAiToConfirm[];
  said: MapoAiWaitReason[];
}

/** The values that wait, by the group of the preview that lists them. */
const groups = computed<PreviewGroup[]>(() => {
  const found = summary.value;
  if (!found) return [];
  const all: PreviewGroup[] = [
    { key: "toFill", items: found.toFill, said: [] },
    { key: "written", items: found.written, said: [] },
    { key: "toReplace", items: found.toReplace, said: ["replaces"] },
    { key: "unproven", items: found.unproven, said: ["not-proven"] },
  ];
  return all.filter((group) => group.items.length > 0);
});
const counts = computed(() => {
  const found = summary.value;
  if (!found) return [];
  const waiting =
    found.toFill.length +
    found.written.length +
    found.toReplace.length +
    found.unproven.length;
  return [
    { key: "applied", n: found.applied },
    { key: "kept", n: found.kept },
    { key: "edited", n: found.edited },
    { key: "toConfirm", n: waiting },
    { key: "unchanged", n: found.unchanged },
    { key: "manual", n: found.manual },
    { key: "discarded", n: found.discarded },
    { key: "notFound", n: found.notFound },
  ].filter((count) => count.n > 0);
});
// Nothing of a call or a session to show: the banner offers the panel, on a
// phone, or wherever the sidebar's button is left out.
const isQuiet = computed(
  () =>
    !isRunning.value && !error.value && !response.value && rounds.value === 0,
);
const hasNoModel = computed(() => choices.value.length === 0);

function openPanel(): void {
  open.value = true;
}

/**
 * A value that waits, as the preview shows it: its text, with the label of
 * a choice or the name of a related record, or its items.
 */
function valueText(item: MapoAiToConfirm): string {
  if (item.items) {
    return t("mapo.ai.magicFill.summary.items", {
      verified: item.items.verified,
      total: item.items.total,
    });
  }
  // A list of records names those it adds, not those the field holds.
  const shown = item.adds ?? item.value;
  return mapoAiValueText(magic.fill.textOf(item.path, shown), 80);
}

/** How many records of the AI's list the field holds already. */
function heldRecords(item: MapoAiToConfirm): number {
  return item.held ?? 0;
}

/**
 * What a replacement takes away, as the preview shows it: the field's
 * value now, and each other language's value a `synci18n` write would
 * replace (`en: …`). Empty when that shows nothing.
 */
function currentText(item: MapoAiToConfirm): string {
  const others = Object.entries(item.languages ?? {}).map(
    ([language, held]) => `${language}: ${heldText(item, held)}`,
  );
  return [heldText(item, item.current), ...others].filter(Boolean).join(" · ");
}

/**
 * A value a field holds, as the preview shows it: its text, with the label
 * of a choice or the name of a related record, or how many items its list
 * has.
 */
function heldText(item: MapoAiToConfirm, value: unknown): string {
  const isNone = Array.isArray(value) && value.length === 0;
  return isNone ? "" : mapoAiValueText(magic.fill.textOf(item.path, value), 80);
}

/** Why a value waits, but what its group's title already says. */
function reasonsText(item: MapoAiToConfirm, said: MapoAiWaitReason[]): string {
  return item.reasons
    .filter((reason) => !said.includes(reason))
    .map((reason) => t(`mapo.ai.magicFill.summary.reasons.${reason}`))
    .join(" · ");
}

/** The words that prove a value, with where they stand when the gateway found it. */
function proofText(quote: string, item: MapoAiToConfirm): string {
  const words = mapoAiValueText(quote, 80);
  const where = mapoAiQuotePlace(item.quoteAt, t);
  return where
    ? t("mapo.ai.fill.provenIn", { quote: words, where })
    : t("mapo.ai.fill.proven", { quote: words });
}

/**
 * What the preview says under a value: the words that prove it, and why it
 * waits. A list says how many items its field holds, which its own join;
 * its items say whether each is proved, and its value how many are, so the
 * list itself names no quote and does not say that none proves it.
 */
function notesText(item: MapoAiToConfirm, said: MapoAiWaitReason[]): string {
  const proof = item.quote && !item.list ? proofText(item.quote, item) : "";
  // A list, of items or of records, goes after what its field holds.
  const own = Array.isArray(item.current) ? item.current.length : 0;
  const isJoining = !item.reasons.includes("replaces") && own > 0;
  const joins = isJoining
    ? t("mapo.ai.magicFill.summary.addsTo", { n: own })
    : "";
  const held = heldRecords(item);
  const alreadyIn = held
    ? t("mapo.ai.magicFill.summary.recordsHeld", { n: held })
    : "";
  const records = recordNotes(item);
  // No quote proves a medium: the AI picked it among the source's, which
  // the preview says instead.
  const shape = shapeOf(item);
  // A medium of the library is the operator's pick, not the AI's.
  const isPick =
    !item.written?.library &&
    (shape === "one" || shape === "many" || shape === "enhanced");
  const picked = isPick ? t("mapo.ai.fill.mediumPicked") : "";
  const told: MapoAiWaitReason[] =
    item.list || isPick ? [...said, "not-proven"] : said;
  // The records' own notes say what these reasons would.
  const quiet: MapoAiWaitReason[] = records.length
    ? [...told, "renamed", "to-pick"]
    : told;
  return [proof, picked, joins, alreadyIn, ...records, reasonsText(item, quiet)]
    .filter(Boolean)
    .join(" · ");
}

/**
 * What the preview says of the related records a value names that need
 * the operator: one found under another name, one to pick on the field's
 * mark, one to choose in the field.
 */
function recordNotes(item: MapoAiToConfirm): string[] {
  return (item.relations ?? []).flatMap((match) => {
    if (match.ignored) return [];
    const current = effectiveMatch(match);
    const name = mapoAiValueText(match.name, 60);
    if (current.status === "found") {
      if (!current.renamed) return [];
      const label = mapoAiValueText(current.label ?? "", 60);
      return [t("mapo.ai.fill.relationRenamed", { name, label })];
    }
    const isToPick = current.status === "ambiguous" && !!match.candidates;
    return [
      isToPick
        ? t("mapo.ai.magicFill.summary.recordToPick", { name })
        : t("mapo.ai.magicFill.summary.recordToChoose", { name }),
    ];
  });
}

/**
 * An item of a list as its tick says it: verified, to check, or already in
 * the list; and whether a record it names is to pick once it is in.
 */
function itemNote(one: MapoAiProposedItem): string {
  if (one.held) return t("mapo.ai.magicFill.summary.itemHeld");
  const proof = one.verified
    ? t("mapo.ai.magicFill.summary.itemVerified")
    : t("mapo.ai.magicFill.summary.itemToCheck");
  const isToPick = (one.relations ?? []).some((match) => !isExactMatch(match));
  return isToPick
    ? `${proof} · ${t("mapo.ai.magicFill.summary.itemToPick")}`
    : proof;
}

/**
 * The tick of a value: for a list, ticked when every item it may add is,
 * half when some are.
 */
function tickOf(item: MapoAiToConfirm): boolean | "indeterminate" {
  if (!item.list) return magic.isSelected(item.path);
  const addable = item.list.filter((one) => !one.held);
  const ticked = addable.filter((one) =>
    magic.isItemSelected(item.path, one.index),
  );
  if (!ticked.length) return false;
  return ticked.length === addable.length ? true : "indeterminate";
}

/** A hidden field is never ticked nor written: the operator would not see it go in. */
function canApply(item: MapoAiToConfirm): boolean {
  return !item.reasons.includes("hidden");
}

/**
 * The box of a value: off for a hidden field, for a list with nothing to
 * add, and for a medium that cannot go in.
 */
function canTick(item: MapoAiToConfirm): boolean {
  // A medium of the library goes in once the operator picked it.
  if (item.written?.library) {
    return canApply(item) && pickOf(item)?.chosen !== undefined;
  }
  const hasNothingToAdd = item.list?.every((one) => one.held) === true;
  const shape = shapeOf(item);
  const isOneMedium = shape === "one" || shape === "enhanced";
  const hasNoMedium = isOneMedium && !mediaOfItem(item).some(canUseMedium);
  return canApply(item) && !hasNothingToAdd && !hasNoMedium;
}

// ─── Texts written (Write) ─────────────────────────────────────────────────

const writeSources = magic.write.sources;

/** A fact of a text written, with its source, as the preview says it. */
function factText(fact: AiWrittenFact): string {
  const words = mapoAiValueText(fact.fact, 160);
  if (fact.source === "material") {
    if (!fact.verified) {
      return t("mapo.ai.magicFill.write.facts.materialNotFound", {
        fact: words,
      });
    }
    const where = mapoAiQuotePlace(fact.at, t);
    return where
      ? t("mapo.ai.magicFill.write.facts.materialIn", { fact: words, where })
      : t("mapo.ai.magicFill.write.facts.material", { fact: words });
  }
  if (fact.source === "search") {
    return fact.verified
      ? t("mapo.ai.magicFill.write.facts.search", { fact: words })
      : t("mapo.ai.magicFill.write.facts.searchNotFound", { fact: words });
  }
  return t("mapo.ai.magicFill.write.facts.knowledge", { fact: words });
}

/** Characters up to which a text written shows whole at first: a longer one opens on a click. */
const SHORT_TEXT = 280;
const textToggles = shallowRef<ReadonlyMap<string, boolean>>(new Map());
const factToggles = shallowRef<ReadonlyMap<string, boolean>>(new Map());

/** The named entities Mapo's rich text writes. */
const ENTITIES: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};

/**
 * A text written as a person reads it, whole: rich text with a line for
 * each paragraph, heading and item, its tags out. Plain text, never HTML:
 * the preview shows words, and the field shows the formatting once applied.
 */
function readableText(value: string): string {
  const isMarkup = /<[a-z/][^>]*>/i.test(value);
  if (!isMarkup) return value.trim();
  return value
    .replace(/<\/(?:p|h2|h3|li)>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(
      /&(?:amp|lt|gt|quot|#39|nbsp);/g,
      (entity) => ENTITIES[entity] ?? entity,
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The whole text of a text written; `""` for anything else. */
function wholeText(item: MapoAiToConfirm): string {
  const isWritten = !!item.written && !item.written.library;
  return isWritten && typeof item.value === "string"
    ? readableText(item.value)
    : "";
}

function isTextOpen(item: MapoAiToConfirm): boolean {
  return (
    textToggles.value.get(item.path) ?? wholeText(item).length <= SHORT_TEXT
  );
}

function setTextOpen(item: MapoAiToConfirm, open: boolean): void {
  textToggles.value = new Map([...textToggles.value, [item.path, open]]);
}

function isFactsOpen(item: MapoAiToConfirm): boolean {
  return factToggles.value.get(item.path) ?? false;
}

function setFactsOpen(item: MapoAiToConfirm, open: boolean): void {
  factToggles.value = new Map([...factToggles.value, [item.path, open]]);
}

/** The facts of a text written in one line: how many are verified, how many to check. */
function factsSummary(item: MapoAiToConfirm): string {
  const facts = item.written?.facts ?? [];
  const verified = facts.filter((fact) => fact.verified).length;
  return t("mapo.ai.magicFill.write.factsSummary", {
    verified,
    toCheck: facts.length - verified,
  });
}

/** A piece of a text written, marked when a check flags it. */
interface Segment {
  text: string;
  flagged: boolean;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The whole text in pieces, each number, link or placeholder a check flags marked. */
function segmentsOf(item: MapoAiToConfirm): Segment[] {
  const text = wholeText(item);
  const checks = item.written?.checks;
  const flags = [...(checks?.unsourced ?? []), ...(checks?.placeholders ?? [])]
    .filter((flag) => flag !== "")
    .sort((one, other) => other.length - one.length);
  if (!flags.length) return [{ text, flagged: false }];
  const pattern = new RegExp(`(${flags.map(escapeRegExp).join("|")})`, "g");
  return text
    .split(pattern)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, flagged: flags.includes(part) }));
}

/** What the checks found in a text written, one line each. */
function checkLines(item: MapoAiToConfirm): string[] {
  return item.written ? mapoAiWriteCheckLines(item.written.checks, t) : [];
}

/** A page's host and path, as a fact's link and the search's sources name it. */
function pageName(url: string): string {
  return mapoAiPageName(url);
}

/** A tick of a value's checkbox: for a list, every item it may add. */
function onTick(path: string, value: unknown): void {
  magic.select(path, value === true);
}

/** A tick of an item of a list. */
function onItemTick(path: string, index: number, value: unknown): void {
  magic.selectItem(path, index, value === true);
}

// ─── Media ──────────────────────────────────────────────────────────────────

const media = magic.media;
const { hasUploads, folder, uploading, canUpload } = media;
const folderPicker = media.library?.folderPicker;
const isPickingFolder = shallowRef(false);

const folderText = computed(() => {
  const chosen = folder.value;
  const name =
    chosen.name ??
    (chosen.id === null
      ? t("mapo.ai.magicFill.media.root")
      : t("mapo.ai.magicFill.media.appFolder"));
  return t("mapo.ai.magicFill.media.folder", { name });
});

function onFolder(picked: { id: number; name?: string } | null): void {
  media.pickFolder(
    picked
      ? { id: picked.id, ...(picked.name ? { name: picked.name } : {}) }
      : null,
  );
  isPickingFolder.value = false;
}

/** How a value holds media: `one`, `many`, `enhanced`, `rich`, `items`; none without media. */
function shapeOf(item: MapoAiToConfirm): string | undefined {
  return item.media ? magic.fill.mediaOf(item.path)?.shape : undefined;
}

/** The media of a value that is no list of items, with what became of each. */
function mediaOfItem(item: MapoAiToConfirm): MapoAiMagicFillMedium[] {
  // A medium of the library shows among the search's media instead.
  const isOfSource = item.media && !item.list && !item.written?.library;
  return isOfSource ? media.of(item.path) : [];
}

// ─── A medium of the library (Write) ───────────────────────────────────────

/** The library's search for a media field Write gave words for. */
function pickOf(item: MapoAiToConfirm): MapoAiMagicFillLibraryPick | undefined {
  return item.written?.library ? media.libraryOf(item.path) : undefined;
}

function itemTitle(one: MapoAiLibraryMedium): string {
  return one.title || one.file.split("/").filter(Boolean).at(-1) || "";
}

function itemKind(one: MapoAiLibraryMedium): MapoAiMediaKind {
  const family = one.mime_type?.split("/")[0];
  if (family === "video" || family === "audio") return family;
  return family === "application" || family === "text" ? "document" : "image";
}

function isPicked(item: MapoAiToConfirm, one: MapoAiLibraryMedium): boolean {
  return pickOf(item)?.chosen === one.id;
}

/** A press on a medium of the search: picks it, or lets it go when picked. */
function togglePick(item: MapoAiToConfirm, one: MapoAiLibraryMedium): void {
  media.pick(item.path, isPicked(item, one) ? undefined : one.id);
}

/** What the search of the library says: under way, what it found, the pick, or why there is none. */
function pickText(item: MapoAiToConfirm): string {
  const pick = pickOf(item);
  if (!pick) return "";
  const words = mapoAiValueText(pick.words, 80);
  const chosen = pick.items.find((one) => one.id === pick.chosen);
  if (chosen) {
    return t("mapo.ai.magicFill.write.library.chosen", {
      words,
      title: mapoAiValueText(itemTitle(chosen), 60),
    });
  }
  return t(`mapo.ai.magicFill.write.library.${pick.state}`, {
    words,
    n: pick.items.length,
  });
}

const USABLE = new Set(["ready", "in-library", "uploaded"]);

/** A medium that can go into its value: the library has it, or the user may upload it. */
function canUseMedium(medium: MapoAiMagicFillMedium): boolean {
  return USABLE.has(medium.status) && (!!medium.item || canUpload.value);
}

function isTrouble(medium: MapoAiMagicFillMedium): boolean {
  const isBad = !USABLE.has(medium.status) && !isPreparing(medium);
  return isBad || !canUseMedium(medium);
}

function isPreparing(medium: MapoAiMagicFillMedium): boolean {
  return medium.status === "searching" || medium.status === "fetching";
}

function canDownload(medium: MapoAiMagicFillMedium): boolean {
  return medium.status === "ready" || !!medium.item;
}

const KIND_ICONS: Record<MapoAiMediaKind, string> = {
  image: "i-lucide-image",
  video: "i-lucide-film",
  audio: "i-lucide-music",
  document: "i-lucide-file-text",
};

function sizeOf(bytes: number | undefined): string {
  if (bytes === undefined) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** What became of a medium, in words. */
function mediumStatus(medium: MapoAiMagicFillMedium): string {
  const title =
    medium.item?.title || medium.item?.file.split("/").pop() || medium.ref;
  switch (medium.status) {
    case "ready":
      return canUpload.value
        ? t("mapo.ai.magicFill.media.ready", { size: sizeOf(medium.size) })
        : t("mapo.ai.magicFill.media.noUpload");
    case "in-library":
      return medium.again
        ? t("mapo.ai.magicFill.media.again")
        : t("mapo.ai.magicFill.media.inLibrary", { title });
    case "uploaded":
      return t("mapo.ai.magicFill.media.uploaded", { title });
    case "refused":
      return t("mapo.ai.magicFill.media.refused", {
        reason: t(
          `mapo.ai.magicFill.media.refusals.${medium.reason ?? "unknown"}`,
        ),
      });
    case "failed":
      return t("mapo.ai.magicFill.media.failed");
    default:
      return t(`mapo.ai.magicFill.media.${medium.status}`);
  }
}

/** A tick of a medium of a list of media. */
function onMediumTick(path: string, ref: string, value: unknown): void {
  media.tick(path, ref, value === true);
}

/** The media an item of a list names. */
function itemMedia(path: string, index: number): MapoAiMagicFillMedium[] {
  return media.ofItem(path, index);
}
</script>

<template>
  <div v-if="available" class="mb-4 space-y-3 text-sm">
    <div
      v-if="isRunning"
      role="status"
      aria-live="polite"
      class="flex flex-wrap items-center gap-3 rounded-md border border-default bg-elevated px-3 py-2"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="size-4 animate-spin text-primary motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span class="flex-1">{{ phaseText }}</span>
      <UButton
        size="sm"
        color="neutral"
        variant="outline"
        :label="t('mapo.ai.magicFill.cancel')"
        @click="magic.cancel()"
      />
      <p v-if="isSlow" class="basis-full text-xs text-muted">
        {{ t("mapo.ai.magicFill.phases.slow") }}
      </p>
    </div>
    <UAlert
      v-else-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="error.message"
      :actions="[
        {
          label: t('mapo.ai.magicFill.summary.again'),
          color: 'neutral',
          variant: 'outline',
          onClick: openPanel,
        },
      ]"
    />

    <UAlert
      v-if="refusal"
      color="warning"
      variant="subtle"
      icon="i-lucide-shield-alert"
      :title="t('mapo.ai.magicFill.summary.refused', { refusal })"
    />
    <UAlert
      v-else-if="isUnreadable"
      color="warning"
      variant="subtle"
      icon="i-lucide-file-question"
      :title="t('mapo.ai.magicFill.summary.unreadable')"
    />
    <!-- The session's summary stays beside a later refusal or failure. -->
    <section
      v-if="summary"
      class="space-y-2 rounded-md border border-default p-3"
      aria-live="polite"
    >
      <header class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-2">
          <UIcon
            name="i-lucide-sparkles"
            class="size-4 text-primary"
            aria-hidden="true"
          />
          <h2 class="font-semibold text-highlighted">
            {{ t("mapo.ai.magicFill.summary.title") }}
          </h2>
          <span v-if="answeredBy" class="text-xs text-muted">
            {{
              t("mapo.ai.magicFill.summary.by", {
                provider: answeredBy.id,
                model: answeredBy.model,
              })
            }}
          </span>
        </div>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="magic.canReveal && toCheckCount > 0"
            size="xs"
            color="warning"
            variant="soft"
            icon="i-lucide-locate-fixed"
            :label="
              t('mapo.ai.magicFill.summary.nextToCheck', { n: toCheckCount })
            "
            @click="magic.nextToCheck()"
          />
          <UButton
            v-if="hasApplied"
            size="xs"
            color="neutral"
            variant="outline"
            icon="i-lucide-undo-2"
            :label="t('mapo.ai.magicFill.summary.undoAll')"
            @click="magic.undoAll()"
          />
          <UButton
            size="xs"
            variant="soft"
            icon="i-lucide-sparkles"
            :label="t('mapo.ai.magicFill.summary.again')"
            :disabled="hasNoModel || isRunning"
            @click="openPanel"
          />
        </div>
      </header>
      <p v-if="isNothingNew" class="text-muted">
        {{ t("mapo.ai.magicFill.summary.nothing") }}
      </p>
      <ul v-if="counts.length" class="flex flex-wrap gap-x-4 gap-y-1">
        <li v-for="count in counts" :key="count.key">
          {{ t(`mapo.ai.magicFill.summary.${count.key}`, { n: count.n }) }}
        </li>
      </ul>
      <!-- The pages Write's search returned: the operator may read them
           as links for the next call. -->
      <div
        v-if="writeSources.length"
        class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
      >
        <span class="text-muted">{{
          t("mapo.ai.magicFill.write.sources")
        }}</span>
        <UButton
          v-for="page in writeSources"
          :key="page.url"
          :to="page.url"
          target="_blank"
          size="xs"
          color="neutral"
          variant="link"
          class="max-w-60 truncate p-0"
          :label="page.title ?? pageName(page.url)"
        />
        <UButton
          size="xs"
          variant="link"
          icon="i-lucide-link"
          :label="t('mapo.ai.magicFill.write.addSources')"
          @click="magic.write.addSources()"
        />
      </div>
      <!-- The preview: the values that wait, by group, each with a tick.
           Apply writes the ticked ones; the others keep waiting. -->
      <div v-if="groups.length" class="space-y-3 border-t border-default pt-3">
        <!-- Where the media of the source go up, and the uploads under way. -->
        <div
          v-if="hasUploads"
          class="flex flex-wrap items-center gap-2 text-xs text-muted"
        >
          <UIcon name="i-lucide-folder" class="size-4" aria-hidden="true" />
          <span>{{ folderText }}</span>
          <UButton
            v-if="folderPicker"
            size="xs"
            variant="link"
            :label="t('mapo.ai.magicFill.media.change')"
            :disabled="!!uploading"
            @click="isPickingFolder = true"
          />
        </div>
        <p v-if="uploading" role="status" aria-live="polite" class="text-xs">
          {{
            t("mapo.ai.magicFill.media.uploading", {
              done: Math.min(uploading.done + 1, uploading.total),
              total: uploading.total,
            })
          }}
        </p>
        <fieldset v-for="group in groups" :key="group.key" class="space-y-1">
          <legend class="font-medium">
            {{ t(`mapo.ai.magicFill.summary.${group.key}Title`) }}
          </legend>
          <p class="text-xs text-muted">
            {{ t(`mapo.ai.magicFill.summary.${group.key}Hint`) }}
          </p>
          <ul class="divide-y divide-default">
            <li v-for="item in group.items" :key="item.path" class="py-1.5">
              <UCheckbox
                :model-value="tickOf(item)"
                :disabled="!canTick(item)"
                :label="magic.labelOf(item.key)"
                :ui="{ label: 'font-medium', description: 'text-default' }"
                @update:model-value="onTick(item.path, $event)"
              >
                <template #description>
                  <span class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <template
                      v-if="group.key === 'toReplace' && currentText(item)"
                    >
                      <span class="min-w-0 truncate text-muted line-through">{{
                        currentText(item)
                      }}</span>
                      <UIcon
                        name="i-lucide-arrow-right"
                        class="size-3.5 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                      <span class="sr-only">{{
                        t("mapo.ai.magicFill.summary.replacedBy")
                      }}</span>
                    </template>
                    <span class="min-w-0 truncate">{{ valueText(item) }}</span>
                  </span>
                  <span
                    v-if="notesText(item, group.said)"
                    class="block text-xs text-muted"
                  >
                    {{ notesText(item, group.said) }}
                  </span>
                </template>
              </UCheckbox>
              <!-- A text written, whole, to read before it goes in: the
                   numbers, links and placeholders the checks flag marked. -->
              <UCollapsible
                v-if="wholeText(item)"
                class="ps-6"
                :open="isTextOpen(item)"
                @update:open="setTextOpen(item, $event)"
              >
                <UButton
                  color="neutral"
                  variant="link"
                  size="xs"
                  class="p-0"
                  :label="
                    t('mapo.ai.magicFill.write.readText', {
                      chars: wholeText(item).length,
                    })
                  "
                  :trailing-icon="
                    isTextOpen(item)
                      ? 'i-lucide-chevron-up'
                      : 'i-lucide-chevron-down'
                  "
                />
                <template #content>
                  <p
                    class="mt-1 whitespace-pre-line rounded-md bg-elevated p-2 text-sm"
                  >
                    <template
                      v-for="(segment, at) in segmentsOf(item)"
                      :key="at"
                    >
                      <mark
                        v-if="segment.flagged"
                        class="rounded bg-warning/20 px-0.5 text-default"
                      >
                        {{ segment.text }}
                      </mark>
                      <template v-else>
                        {{ segment.text }}
                      </template>
                    </template>
                  </p>
                </template>
              </UCollapsible>
              <!-- Its facts with their sources, one line to open them; then
                   what the checks found. -->
              <UCollapsible
                v-if="item.written?.facts.length"
                class="ps-6"
                :open="isFactsOpen(item)"
                @update:open="setFactsOpen(item, $event)"
              >
                <UButton
                  color="neutral"
                  variant="link"
                  size="xs"
                  class="p-0"
                  :label="factsSummary(item)"
                  :trailing-icon="
                    isFactsOpen(item)
                      ? 'i-lucide-chevron-up'
                      : 'i-lucide-chevron-down'
                  "
                />
                <template #content>
                  <ul
                    class="mt-1 space-y-0.5 text-xs"
                    :aria-label="t('mapo.ai.magicFill.write.factsLabel')"
                  >
                    <li
                      v-for="(fact, at) in item.written.facts"
                      :key="at"
                      class="flex items-start gap-1.5"
                    >
                      <UIcon
                        :name="
                          fact.verified ? 'i-lucide-check' : 'i-lucide-info'
                        "
                        class="mt-0.5 size-3.5 shrink-0"
                        :class="fact.verified ? 'text-success' : 'text-muted'"
                        aria-hidden="true"
                      />
                      <span class="min-w-0 break-words">
                        {{ factText(fact) }}
                        <!-- A link only to a page the search returned: an
                         address the model gave of its own is shown whole,
                         to read, never one click away. -->
                        <UButton
                          v-if="fact.url && fact.verified"
                          :to="fact.url"
                          target="_blank"
                          size="xs"
                          color="neutral"
                          variant="link"
                          class="p-0 align-baseline"
                          :label="pageName(fact.url)"
                        />
                        <template v-else-if="fact.url">
                          <span class="break-all text-muted">{{
                            fact.url
                          }}</span>
                        </template>
                      </span>
                    </li>
                  </ul>
                </template>
              </UCollapsible>
              <ul
                v-if="checkLines(item).length"
                class="mt-1 space-y-0.5 ps-6 text-xs text-warning"
              >
                <li
                  v-for="line in checkLines(item)"
                  :key="line"
                  class="flex items-start gap-1.5"
                >
                  <UIcon
                    name="i-lucide-triangle-alert"
                    class="mt-0.5 size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span class="min-w-0 break-words">{{ line }}</span>
                </li>
              </ul>
              <!-- A media field Write gave words for: the library's media
                   they find, none picked, for the operator to pick one. -->
              <template v-if="pickOf(item)">
                <div class="mt-1 space-y-1 ps-6">
                  <span class="block text-xs text-muted">{{
                    pickText(item)
                  }}</span>
                  <template v-if="pickOf(item)?.items.length">
                    <div class="flex flex-wrap gap-2">
                      <button
                        v-for="one in pickOf(item)?.items"
                        :key="one.id"
                        type="button"
                        class="flex size-14 items-center justify-center overflow-hidden rounded-md bg-elevated focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                        :class="
                          isPicked(item, one)
                            ? 'ring-2 ring-primary'
                            : 'ring-1 ring-default'
                        "
                        :aria-pressed="isPicked(item, one)"
                        :aria-label="
                          t('mapo.ai.magicFill.write.library.pick', {
                            title: itemTitle(one),
                          })
                        "
                        :title="itemTitle(one)"
                        :disabled="!canApply(item)"
                        @click="togglePick(item, one)"
                      >
                        <UAvatar
                          :src="
                            itemKind(one) === 'image' ? one.file : undefined
                          "
                          :icon="KIND_ICONS[itemKind(one)]"
                          :ui="{
                            root: 'size-full rounded-md',
                            image: 'rounded-md object-cover',
                          }"
                        />
                      </button>
                    </div>
                  </template>
                </div>
              </template>
              <!-- The media a value names, each with its thumbnail and what
                   became of it; those of a list of media each with a tick. -->
              <ul v-if="mediaOfItem(item).length" class="mt-1 space-y-1 ps-6">
                <li
                  v-for="medium in mediaOfItem(item)"
                  :key="medium.ref"
                  class="flex items-center gap-2"
                >
                  <UCheckbox
                    v-if="shapeOf(item) === 'many'"
                    :model-value="media.isTicked(item.path, medium.ref)"
                    :disabled="!canUseMedium(medium) || !canApply(item)"
                    :aria-label="medium.source.name ?? medium.ref"
                    @update:model-value="
                      onMediumTick(item.path, medium.ref, $event)
                    "
                  />
                  <img
                    v-if="medium.thumbnail"
                    :src="medium.thumbnail"
                    alt=""
                    class="size-10 shrink-0 rounded object-cover"
                  />
                  <span
                    v-else
                    class="flex size-10 shrink-0 items-center justify-center rounded bg-elevated"
                  >
                    <UIcon
                      :name="
                        isPreparing(medium)
                          ? 'i-lucide-loader-circle'
                          : KIND_ICONS[medium.source.kind]
                      "
                      class="size-5 text-muted"
                      :class="
                        isPreparing(medium)
                          ? 'animate-spin motion-reduce:animate-none'
                          : ''
                      "
                      aria-hidden="true"
                    />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-xs">{{
                      medium.source.name ?? medium.ref
                    }}</span>
                    <span
                      class="block truncate text-xs"
                      :class="isTrouble(medium) ? 'text-error' : 'text-muted'"
                      >{{ mediumStatus(medium) }}</span
                    >
                  </span>
                  <UButton
                    v-if="
                      medium.status === 'in-library' &&
                      !medium.again &&
                      canUpload
                    "
                    size="xs"
                    variant="ghost"
                    color="neutral"
                    :label="t('mapo.ai.magicFill.media.uploadAgain')"
                    @click="media.uploadAgain(item.path, medium.ref)"
                  />
                  <UButton
                    v-if="canDownload(medium)"
                    size="xs"
                    variant="ghost"
                    color="neutral"
                    icon="i-lucide-download"
                    :aria-label="t('mapo.ai.magicFill.media.download')"
                    @click="media.download(item.path, medium.ref)"
                  />
                </li>
              </ul>
              <UButton
                v-if="shapeOf(item) === 'rich' && canApply(item)"
                class="ms-6"
                size="xs"
                variant="link"
                icon="i-lucide-image-off"
                :label="t('mapo.ai.magicFill.media.applyWithout')"
                :disabled="!!uploading"
                @click="media.applyWithout(item.path)"
              />
              <!-- A list's items, each with its own tick: they go after the
                   items the field holds, and one it holds is not added. -->
              <ul v-if="item.list" class="mt-1 space-y-1 ps-6">
                <li v-for="one in item.list" :key="one.index">
                  <UCheckbox
                    :model-value="magic.isItemSelected(item.path, one.index)"
                    :disabled="one.held || !canApply(item)"
                    :label="magic.itemLabelOf(item.key, one)"
                    :description="itemNote(one)"
                    :ui="{ description: 'text-xs text-muted' }"
                    @update:model-value="
                      onItemTick(item.path, one.index, $event)
                    "
                  />
                  <!-- The media the item names: they go up with it. -->
                  <span
                    v-if="itemMedia(item.path, one.index).length"
                    class="mt-1 flex flex-wrap items-center gap-1 ps-6"
                  >
                    <template
                      v-for="medium in itemMedia(item.path, one.index)"
                      :key="medium.ref"
                    >
                      <img
                        v-if="medium.thumbnail"
                        :src="medium.thumbnail"
                        :alt="medium.source.name ?? ''"
                        :title="mediumStatus(medium)"
                        class="size-8 rounded object-cover"
                      />
                      <span
                        v-else
                        class="flex size-8 items-center justify-center rounded bg-elevated"
                        :title="mediumStatus(medium)"
                      >
                        <UIcon
                          :name="KIND_ICONS[medium.source.kind]"
                          class="size-4"
                          :class="
                            isTrouble(medium) ? 'text-error' : 'text-muted'
                          "
                          aria-hidden="true"
                        />
                      </span>
                      <span class="sr-only">{{
                        `${medium.source.name ?? medium.ref}: ${mediumStatus(medium)}`
                      }}</span>
                    </template>
                  </span>
                </li>
              </ul>
            </li>
          </ul>
        </fieldset>
        <div class="flex flex-wrap justify-end gap-2">
          <UButton
            size="xs"
            color="neutral"
            variant="outline"
            :label="t('mapo.ai.magicFill.summary.ignoreAll')"
            @click="magic.ignoreWaiting()"
          />
          <UButton
            size="xs"
            icon="i-lucide-check"
            :label="
              t('mapo.ai.magicFill.summary.applySelected', {
                n: selected.length,
              })
            "
            :disabled="selected.length === 0 || !!uploading"
            @click="magic.applySelected()"
          />
        </div>
      </div>
    </section>

    <div
      v-if="isQuiet"
      class="flex flex-wrap items-center justify-between gap-2 rounded-md border border-default px-3 py-2"
      :class="hasAction ? 'md:hidden' : ''"
    >
      <span class="text-muted">{{
        hasNoModel
          ? t("mapo.ai.magicFill.noProvider")
          : t("mapo.ai.magicFill.actionHint")
      }}</span>
      <UButton
        size="sm"
        variant="soft"
        icon="i-lucide-sparkles"
        :label="t('mapo.ai.magicFill.action')"
        :disabled="hasNoModel"
        @click="openPanel"
      />
    </div>
    <MapoAiMagicFillPanel v-if="rendersPanel" :detail="detail" />
    <MapoAiMagicFillCleanup v-if="rendersPanel" :detail="detail" />
    <component
      :is="folderPicker"
      v-if="folderPicker && isPickingFolder"
      v-model:open="isPickingFolder"
      :title="t('mapo.ai.magicFill.media.pickFolder')"
      :confirm-label="t('mapo.ai.magicFill.media.pickFolderConfirm')"
      @confirm="onFolder"
    />
  </div>
</template>
