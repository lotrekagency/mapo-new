/**
 * What the app's `mapo-ai:media` hook receives: a medium Mapo's checks let
 * through, cleaned, before the operator's browser gets it.
 */

import type { H3Event } from "h3";
import type { MapoAiMediaKind } from "../../shared/media";
import type { MapoAiUser } from "../auth/user";

/** What the `mapo-ai:media` hook receives. */
export interface MapoAiMediaContext {
  /** The request. */
  readonly event: H3Event;
  /** Who asked for the medium, as the gateway reads them. */
  readonly user: MapoAiUser;
  /** Whether they administer the AI. */
  readonly admin: boolean;
  /** The medium, as the operator would get it. */
  readonly media: {
    /** Its name, with the extension its bytes make. */
    readonly name: string;
    /** The media type its bytes make. */
    readonly type: string;
    readonly kind: MapoAiMediaKind;
    /** Its size in bytes. */
    readonly size: number;
    /**
     * A copy of its bytes, cleaned, made when a hook first reads them: what
     * a hook does to it never reaches the browser.
     */
    readonly bytes: Uint8Array;
    /** Where it was fetched from, for a source's medium; none for the operator's file. */
    readonly url?: string;
  };
  /**
   * Refuses the medium: the operator hears that the app's checks refused
   * it, and the reason goes to the server's log only. A refusal stays: a
   * later hook cannot undo it.
   */
  reject(reason?: string): void;
}
