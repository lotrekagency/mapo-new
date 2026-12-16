import { listArticles } from "./articles";
import { listCityEvents } from "./events";
import { listPages } from "./pages";

// The saved records that hold a medium of the library, as a Camomilla
// backend lists them in a medium's detail (`links`): uikit's media editor
// shows them under Linked models, and Magic Fill's cleaning reads them
// again before it offers to delete an upload, so a medium another record
// has saved in the meantime is never offered. Only the media fields count:
// an image a rich text shows is not a link, as in Camomilla.

/** A saved record that holds a medium. */
export interface MediumLink {
  model: string;
  id: number;
  name: string;
}

/** The articles, events and pages whose media fields hold the medium `id`. */
export function mediumLinks(id: number): MediumLink[] {
  const links: MediumLink[] = [];
  for (const article of listArticles().results) {
    const held = [article.cover, ...article.gallery];
    if (held.some((one) => one?.id === id)) {
      links.push({ model: "article", id: article.id, name: article.title });
    }
  }
  for (const event of listCityEvents().results) {
    const photos = event.speakers.map((speaker) => speaker.photo);
    const held = [event.poster?.media, ...photos];
    if (held.some((one) => one?.id === id)) {
      links.push({ model: "event", id: event.id, name: event.title });
    }
  }
  for (const page of listPages().results) {
    const held = page.blocks.flatMap(blockMedia);
    if (held.includes(id)) {
      links.push({ model: "page", id: page.id, name: page.title });
    }
  }
  return links;
}

/**
 * The ids of the media a block holds: a hero's `image`, a gallery's
 * `images`. The blocks are a JSON field, so each value is read as it comes.
 */
function blockMedia(block: Record<string, unknown>): number[] {
  const images = Array.isArray(block.images) ? block.images : [];
  const ids: number[] = [];
  for (const value of [block.image, ...images]) {
    const id = isRecord(value) ? value.id : undefined;
    if (typeof id === "number") ids.push(id);
  }
  return ids;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
