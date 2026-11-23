import {
  defineEventHandler,
  getRequestHeader,
  isError,
  setResponseHeader,
} from "h3";
import { isRecord } from "../../shared/guards";
import type { MapoAiMediaOutcome } from "../../shared/media";
import { requireMapoAiSession } from "../auth/nitro";
import { clientGone } from "../gone";
import { mediaAnswer } from "../media/answer";
import { admitOperatorMedium, checkOperatorMedium } from "../media/fetch";
import { mapoAiMediaCheckDependencies } from "../media/nitro";
import { readUploadedFile } from "../readers/upload";

/**
 * `POST /_mapo/ai/media/check`: checks a file of the operator's, as the
 * field `file` of a form, as `media` checks a source's medium, and gives
 * it back cleaned, or why it is refused, as JSON. It goes on the network
 * for nothing, so it stays on when links are off; the user's limit and the
 * server's memory for media count it, room for the file reserved before
 * the file is read. The gateway keeps nothing of it.
 */
export default defineEventHandler(
  async (event): Promise<Uint8Array | MapoAiMediaOutcome> => {
    setResponseHeader(event, "cache-control", "no-store");
    const gone = clientGone(event);
    try {
      const session = await requireMapoAiSession(event);
      const deps = mapoAiMediaCheckDependencies(event, session);
      if (!deps.isOn) return { status: "off" };
      const declared = Number(getRequestHeader(event, "content-length"));
      const isDeclared = Number.isFinite(declared) && declared > 0;
      const room = Math.min(
        isDeclared ? declared : deps.maxUpload,
        deps.maxUpload,
      );
      const release = await admitOperatorMedium(room, deps, gone.signal);
      try {
        const file = await readUploadedFile(event, deps.maxUpload);
        return mediaAnswer(event, await checkOperatorMedium(file, deps));
      } finally {
        release();
      }
    } catch (error) {
      const data = isError(error) && isRecord(error.data) ? error.data : {};
      const retryAfter = data.retryAfter;
      if (typeof retryAfter === "number") {
        setResponseHeader(event, "retry-after", Math.ceil(retryAfter));
      }
      throw error;
    } finally {
      gone.stop();
    }
  },
);
