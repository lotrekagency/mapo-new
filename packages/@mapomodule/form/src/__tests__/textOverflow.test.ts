import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, ref } from "vue";
import type { EffectScope } from "vue";
import { useTruncatedTexts } from "../runtime/utils/textOverflow.js";

// Node has no layout: an element here is its two widths and its text, and the
// ResizeObserver is a fake that a test fires as the browser would after a
// resize. A frame runs when a test says so.

interface Box {
  scrollWidth: number;
  clientWidth: number;
  textContent: string;
}
const box = (text: string, textWidth: number, boxWidth: number) =>
  ({
    textContent: text,
    scrollWidth: textWidth,
    clientWidth: boxWidth,
  }) satisfies Box as unknown as HTMLElement;

let observed: Set<Element>;
let resized: (() => void) | undefined;
let disconnected: boolean;
let frames: (() => void)[];
let scope: EffectScope;

const runFrames = () => frames.splice(0).forEach((frame) => frame());

beforeEach(() => {
  observed = new Set();
  resized = undefined;
  disconnected = false;
  frames = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe(el: Element) {
        observed.add(el);
      }
      unobserve(el: Element) {
        observed.delete(el);
      }
      disconnect() {
        disconnected = true;
        observed.clear();
      }
    },
  );
  vi.stubGlobal("requestAnimationFrame", (frame: () => void) => {
    frames.push(frame);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  scope = effectScope();
});

afterEach(() => {
  scope.stop();
  vi.unstubAllGlobals();
});

describe("useTruncatedTexts", () => {
  it("gives the whole texts of the cut elements, in their order, and skips the missing ones", () => {
    const template = box("  Hero banner  ", 80, 80);
    const title = box("A very long title for this block", 400, 120);
    const subtitle = box("And a long subtitle", 200, 100);

    const truncated = scope.run(() =>
      useTruncatedTexts(
        () => [template, null, title, undefined, subtitle],
        () => [],
      ),
    )!;

    expect(truncated.value).toEqual([
      "A very long title for this block",
      "And a long subtitle",
    ]);
    expect([...observed]).toEqual([template, title, subtitle]);
  });

  it("measures again after the text changes in a box that keeps its size", async () => {
    const label = ref("Short");
    const title = box("Short", 50, 120);

    const truncated = scope.run(() =>
      useTruncatedTexts(
        () => [title],
        () => label.value,
      ),
    )!;
    expect(truncated.value).toEqual([]);

    label.value = "A title longer than its box";
    Object.assign(title, { textContent: label.value, scrollWidth: 300 });
    await nextTick();

    expect(truncated.value).toEqual(["A title longer than its box"]);
  });

  it("measures again in the frame after a resize", () => {
    const title = box("A long title", 100, 120);
    const truncated = scope.run(() =>
      useTruncatedTexts(
        () => [title],
        () => [],
      ),
    )!;

    Object.assign(title, { clientWidth: 60 });
    resized?.();
    expect(truncated.value).toEqual([]);

    runFrames();
    expect(truncated.value).toEqual(["A long title"]);
  });

  it("keeps the same array while the same texts are cut, so the row does not render again", () => {
    const title = box("A long title", 100, 60);
    const truncated = scope.run(() =>
      useTruncatedTexts(
        () => [title],
        () => [],
      ),
    )!;
    const first = truncated.value;

    resized?.();
    runFrames();

    expect(truncated.value).toBe(first);
  });

  it("observes the elements that replace others, and stops when its scope ends", async () => {
    const header = ref<HTMLElement | null>(box("Header title", 50, 120));
    const miniCard = ref<HTMLElement | null>(null);
    scope.run(() =>
      useTruncatedTexts(
        () => [header.value, miniCard.value],
        () => [],
      ),
    );
    const headerEl = header.value!;

    header.value = null;
    miniCard.value = box("Mini-card title", 50, 120);
    await nextTick();

    expect(observed.has(headerEl)).toBe(false);
    expect(observed.has(miniCard.value)).toBe(true);

    scope.stop();
    expect(disconnected).toBe(true);
  });

  it("cuts nothing where ResizeObserver is missing, as on the server", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const title = box("A long title", 400, 60);

    const truncated = scope.run(() =>
      useTruncatedTexts(
        () => [title],
        () => [],
      ),
    )!;

    expect(truncated.value).toEqual([]);
  });
});
