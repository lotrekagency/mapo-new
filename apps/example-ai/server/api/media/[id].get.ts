import { defineEventHandler, getRouterParam } from "h3";
import { getMedium, requireMediaPermission } from "../../utils/media";
import { mediumLinks } from "../../utils/mediaLinks";

// A medium: GET /api/media/:id/, with the saved records that hold it
// (`links`), as a Camomilla backend answers its detail.
export default defineEventHandler((event) => {
  requireMediaPermission(event, "view");
  const id = Number.parseInt(getRouterParam(event, "id") ?? "", 10);
  return { ...getMedium(id), links: mediumLinks(id) };
});
