import { defineEventHandler, getRouterParam, readBody } from "h3";
import { requireMediaPermission, updateFolder } from "../../utils/media";

// A folder renamed or moved: PATCH, or PUT as the media store saves one.
export default defineEventHandler(async (event) => {
  requireMediaPermission(event, "change");
  const id = Number.parseInt(getRouterParam(event, "id") ?? "", 10);
  return updateFolder(id, (await readBody(event)) ?? {});
});
