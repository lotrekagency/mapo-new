import { defineEventHandler } from "h3";
import { mediaMetadata } from "../../utils/media";

// The endpoint's metadata: OPTIONS /api/media/. No `lang_info`: the media's
// texts are not translated.
export default defineEventHandler(() => mediaMetadata());
