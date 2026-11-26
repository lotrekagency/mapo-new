import { uploadedFileOf } from "../../../api/media/_store";

// The file of a medium uploaded since the server started, as a backend's
// media server gives it: GET /media-files/<id>/<name>. Outside /api, as
// Camomilla serves its files apart from its API.
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, "id"));
  const file = Number.isInteger(id) ? uploadedFileOf(id) : undefined;
  if (!file) throw createError({ statusCode: 404 });
  setResponseHeader(event, "content-type", file.type);
  setResponseHeader(event, "x-content-type-options", "nosniff");
  return file.bytes;
});
