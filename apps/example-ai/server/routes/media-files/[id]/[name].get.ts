import {
  createError,
  defineEventHandler,
  getRouterParam,
  setResponseHeader,
} from "h3";
import { fileOf } from "../../../utils/media";

// The file of a medium uploaded since the server started, as a backend's
// media server gives it: GET /media-files/<id>/<name>. Outside /api, as
// Camomilla serves its files apart from its API.
export default defineEventHandler((event) => {
  const id = Number.parseInt(getRouterParam(event, "id") ?? "", 10);
  const file = Number.isInteger(id) ? fileOf(id) : undefined;
  if (!file) throw createError({ statusCode: 404 });
  setResponseHeader(event, "content-type", file.type);
  setResponseHeader(event, "x-content-type-options", "nosniff");
  return file.bytes;
});
