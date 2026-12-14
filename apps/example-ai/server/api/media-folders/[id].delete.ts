import { defineEventHandler, getRouterParam, setResponseStatus } from "h3";
import { deleteFolder, requireMediaPermission } from "../../utils/media";

// A folder deleted: DELETE /api/media-folders/:id/; its media go to the root.
export default defineEventHandler((event) => {
  requireMediaPermission(event, "delete");
  deleteFolder(Number.parseInt(getRouterParam(event, "id") ?? "", 10));
  setResponseStatus(event, 204);
  return null;
});
