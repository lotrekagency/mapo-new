import { defineEventHandler, setResponseStatus } from "h3";
import {
  addMedium,
  mediaWriteErrors,
  readMediaWrite,
  requireMediaPermission,
} from "../../utils/media";

// An upload: POST /api/media/ with Mapo's multipart envelope; 400 with the
// errors by field, as DRF answers them.
export default defineEventHandler(async (event) => {
  requireMediaPermission(event, "add");
  const { data, upload } = await readMediaWrite(event);
  const errors = mediaWriteErrors(data);
  if (errors || !upload) {
    setResponseStatus(event, 400);
    return errors ?? { file: ["No file was submitted."] };
  }
  setResponseStatus(event, 201);
  return addMedium(data, upload);
});
