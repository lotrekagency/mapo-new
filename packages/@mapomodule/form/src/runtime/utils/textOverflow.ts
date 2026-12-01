import { onScopeDispose, ref, watch } from "vue";
import type { Ref } from "vue";

/**
 * The full texts of `elements` that their `truncate` cuts, read from the
 * elements, in their order: an element is cut when its text is wider than its
 * box. `MapoTruncatedHint` shows them whole.
 *
 * An element is measured when it mounts and when its box resizes, and all of
 * them after `texts` change: a longer text in a box already at its widest
 * leaves the box as it was. Only a box measures: a flex item, or a `block`
 * element, not a plain inline `span`. On the server, and wherever
 * `ResizeObserver` is missing, nothing is cut.
 */
export function useTruncatedTexts(
  elements: () => readonly (HTMLElement | null | undefined)[],
  texts: () => unknown,
): Readonly<Ref<string[]>> {
  const truncated = ref<string[]>([]);
  if (typeof ResizeObserver === "undefined") return truncated;

  let observed: HTMLElement[] = [];

  function measure() {
    const next = observed
      .filter((el) => el.scrollWidth > el.clientWidth)
      .map((el) => el.textContent?.trim() ?? "");
    // The same texts keep the same array, so the row does not render again.
    const current = truncated.value;
    const sameCount = next.length === current.length;
    const sameTexts = next.every((text, i) => text === current[i]);
    if (sameCount && sameTexts) return;
    truncated.value = next;
  }

  // The icon the cut texts bring takes room from them, which resizes them
  // again: measuring in the next frame keeps that resize out of the current
  // observation, which the browser would report as a ResizeObserver loop.
  let frame = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  });

  watch(
    () => [elements(), texts()],
    () => {
      const now = elements().filter((el): el is HTMLElement => !!el);
      for (const el of observed) if (!now.includes(el)) observer.unobserve(el);
      for (const el of now) if (!observed.includes(el)) observer.observe(el);
      observed = now;
      measure();
    },
    { immediate: true, flush: "post" },
  );

  onScopeDispose(() => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  });

  return truncated;
}
