/**
 * The Nitro hooks the gateway calls, typed for the app's server code: one
 * for every authenticated request, one for every prompt, one for every
 * source `run` reads, one for every file read, one for every medium the
 * gateway gives. The module adds this file to the app's server types, so a
 * Nitro plugin gets the hooks' names and contexts checked.
 */

import type { MapoAiMediaContext } from "../media/types";
import type { MapoAiReadContext } from "../readers/types";
import type { MapoAiPromptContext, MapoAiSourceContext } from "../run/run";
import type { MapoAiUserContext } from "./user";

/** The hooks of `@mapomodule/ai`, by name. */
interface MapoAiRuntimeHooks {
  /**
   * Called once the backend has returned the user and `mapo.ai.users` has
   * let them in, before the request goes on. Set `context.allowed` to
   * `false` to refuse the user: `status` answers `allowed: false`, every
   * other route 403. A later hook cannot undo the refusal.
   */
  "mapo-ai:user": (context: MapoAiUserContext) => void | Promise<void>;
  /**
   * Called for every request of `run` the gateway lets in, before the AI
   * is called. Add the app's rules for this request with
   * `context.addRule()`: they follow `mapo.ai.instructions`, and Mapo's
   * base rules still win over them. A hook cannot remove a rule, nor
   * change the shape of the answer.
   */
  "mapo-ai:prompt": (context: MapoAiPromptContext) => void | Promise<void>;
  /**
   * Called for every request of `run` the gateway lets in, and for its
   * preview, before the prompt is composed: the parts of the source, the
   * pasted text and every file and page alike. Touch them up through
   * `context.parts`, as a barrier between the operators and the providers:
   * change a part's text (take a person's data out), remove parts, add
   * some. The model reads what the hooks leave, and the quotes are searched
   * in it. A hook that throws stops the call, before any provider is called.
   */
  "mapo-ai:source": (context: MapoAiSourceContext) => void | Promise<void>;
  /**
   * Called for every file `read` reads, and every page `read/link` reads,
   * once its reader, Mapo's or the app's, has read it, and before the page
   * gets the text. Touch up what was read through `context.parts`: change
   * a part's text, remove parts, add some; and through `context.media`,
   * the media found: take one away, add one. A hook that throws makes the
   * file `failed`. It sees only files and pages: a text the page sends to
   * `run` itself never goes through it, and `mapo-ai:source` sees all.
   */
  "mapo-ai:read": (context: MapoAiReadContext) => void | Promise<void>;
  /**
   * Called for every medium the gateway is about to give the operator's
   * browser, a source's (`media`) or the operator's own file
   * (`media/check`), once Mapo's checks let it through and cleaned it.
   * Call `context.reject()` to refuse it, as an antivirus would: the
   * operator hears that the app's checks refused it. A hook that throws
   * refuses it too, and a later hook cannot undo a refusal.
   */
  "mapo-ai:media": (context: MapoAiMediaContext) => void | Promise<void>;
}

declare module "nitropack/types" {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface NitroRuntimeHooks extends MapoAiRuntimeHooks {}
}

declare module "nitropack" {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface NitroRuntimeHooks extends MapoAiRuntimeHooks {}
}

export type { MapoAiRuntimeHooks };
