import { defineEventHandler, getRouterParam } from "h3";
import { getMedium, requireMediaPermission } from "../../utils/media";

// A medium: GET /api/media/:id/.
export default defineEventHandler((event) => {
  requireMediaPermission(event, "view");
  return getMedium(Number.parseInt(getRouterParam(event, "id") ?? "", 10));
});
