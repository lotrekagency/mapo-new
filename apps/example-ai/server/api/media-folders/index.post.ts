import { defineEventHandler, readBody, setResponseStatus } from "h3";
import { addFolder, requireMediaPermission } from "../../utils/media";

// A new folder: POST /api/media-folders/.
export default defineEventHandler(async (event) => {
  requireMediaPermission(event, "add");
  const folder = addFolder((await readBody(event)) ?? {});
  setResponseStatus(event, 201);
  return folder;
});
