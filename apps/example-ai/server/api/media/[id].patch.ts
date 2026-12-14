import { defineEventHandler, getRouterParam, setResponseStatus } from "h3";
import {
  mediaWriteErrors,
  readMediaWrite,
  requireMediaPermission,
  updateMedium,
} from "../../utils/media";

// A medium's texts or folder changed (JSON), or its file replaced (multipart).
export default defineEventHandler(async (event) => {
  requireMediaPermission(event, "change");
  const id = Number.parseInt(getRouterParam(event, "id") ?? "", 10);
  const { data, upload } = await readMediaWrite(event);
  const errors = mediaWriteErrors(data);
  if (errors) {
    setResponseStatus(event, 400);
    return errors;
  }
  return updateMedium(id, data, upload);
});
