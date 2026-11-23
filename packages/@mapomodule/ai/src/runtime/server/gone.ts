/**
 * When the client of a request goes away: the page closed, or the operator
 * cancelled. A route watches it from its start, and passes its signal to
 * what costs: a provider's call, a medium's fetch or its wait for memory.
 */

import type { H3Event } from "h3";

/**
 * A signal aborted when the client goes away before its answer is
 * written: the response closes unfinished. Where the server has no Node
 * response, as on an edge runtime, it never aborts, and a call runs until
 * it answers or its time is up.
 */
export function clientGone(event: H3Event): {
  signal: AbortSignal;
  stop: () => void;
} {
  const controller = new AbortController();
  const response = event.node?.res;
  const canListen = typeof response?.once === "function";
  if (!response || !canListen) {
    return { signal: controller.signal, stop: () => undefined };
  }
  const onClose = () => {
    if (!response.writableEnded) controller.abort();
  };
  // Closed already: the page went away before the handler ran.
  if (response.destroyed) onClose();
  else response.once("close", onClose);
  return {
    signal: controller.signal,
    stop: () => response.off("close", onClose),
  };
}
