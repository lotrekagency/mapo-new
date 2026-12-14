import { defineEventHandler, getQuery } from "h3";
import { explorer, requireMediaPermission } from "../../utils/media";

// The root of the library: GET /api/media-folders/ → { media, folders,
// parent_folder: null }; `all=true` searches every folder.
export default defineEventHandler((event) => {
  requireMediaPermission(event, "view");
  return explorer(null, getQuery(event));
});
