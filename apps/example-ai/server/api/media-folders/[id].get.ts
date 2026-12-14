import { defineEventHandler, getQuery, getRouterParam } from "h3";
import { explorer, requireMediaPermission } from "../../utils/media";

// A folder of the library: GET /api/media-folders/:id/.
export default defineEventHandler((event) => {
  requireMediaPermission(event, "view");
  const id = Number.parseInt(getRouterParam(event, "id") ?? "", 10);
  return explorer(id, getQuery(event));
});
