import { uploadedFileOf } from "../../../api/media/_store";

/** The types a browser shows in place: raster images, videos and sounds. */
const SHOWN = /^(image\/(png|jpeg|gif|webp|avif|heic|heif)|video\/|audio\/)/;

// The file of a medium uploaded since the server started, as a backend's
// media server gives it: GET /media-files/<id>/<name>. Outside /api, as
// Camomilla serves its files apart from its API.
export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, "id"));
  const file = Number.isInteger(id) ? uploadedFileOf(id) : undefined;
  if (!file) throw createError({ statusCode: 404 });
  // An upload is anyone's with the permission to add media: a browser shows
  // it in place only when it is an image, a video or a sound, and runs
  // nothing of it. Anything else, an HTML or an SVG first, is a download.
  const isShown = SHOWN.test(file.type);
  setResponseHeader(
    event,
    "content-type",
    isShown ? file.type : "application/octet-stream",
  );
  setResponseHeader(event, "x-content-type-options", "nosniff");
  setResponseHeader(event, "content-security-policy", "sandbox");
  if (!isShown) {
    setResponseHeader(
      event,
      "content-disposition",
      `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    );
  }
  return file.bytes;
});
