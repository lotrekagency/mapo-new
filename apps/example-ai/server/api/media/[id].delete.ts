import { defineEventHandler, getRouterParam, setResponseStatus } from "h3";
import { deleteMedium, requireMediaPermission } from "../../utils/media";

// A medium deleted: DELETE /api/media/:id/.
export default defineEventHandler((event) => {
  requireMediaPermission(event, "delete");
  deleteMedium(Number.parseInt(getRouterParam(event, "id") ?? "", 10));
  setResponseStatus(event, 204);
  return null;
});
