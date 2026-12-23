import type { MediaItem } from "../types/media.js";

type MediaVersion = Partial<Pick<MediaItem, "modified" | "created">>;
type VersionedMedia = Pick<MediaItem, "file"> & MediaVersion;
type PreviewedMedia = VersionedMedia & Partial<Pick<MediaItem, "thumbnail">>;

/**
 * `url` with `v=<modified, else created>` appended, so a file written again at
 * the same URL is fetched again instead of served from the browser cache.
 *
 * The URL is left as it is when it already has a query string (a signed URL
 * would stop matching its signature), when it is a `data:` or `blob:` URL, and
 * when the media carries no date.
 */
function versionedUrl(url: string, media: MediaVersion): string {
  const version = media.modified || media.created;
  if (!url || !version) return url;

  const isInline = /^(data|blob):/i.test(url);
  const hasQuery = url.includes("?");
  if (isInline || hasQuery) return url;

  const hashAt = url.indexOf("#");
  const path = hashAt === -1 ? url : url.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : url.slice(hashAt);
  return `${path}?v=${encodeURIComponent(version)}${hash}`;
}

/**
 * The URL to load a media file from in the backoffice: `file`, versioned by
 * the media's date, so a file replaced at the same URL ("Keep current URL")
 * is fetched again instead of served from the browser cache. Camomilla's
 * `created` changes on every save, a replacement included.
 *
 * Signed (query string), `data:` and `blob:` URLs and media without a date
 * keep their URL. Display only: the stored `file` never changes.
 */
export function mediaFileUrl(media: VersionedMedia): string {
  return versionedUrl(media.file ?? "", media);
}

/**
 * The URL an image preview loads: the media's `thumbnail`, a small copy the
 * backend made, and `file` when there is none. Versioned like
 * {@link mediaFileUrl}: Camomilla makes the thumbnail again at the same URL
 * when the file is replaced with "Keep current URL".
 */
export function mediaPreviewUrl(media: PreviewedMedia): string {
  if (!media.thumbnail) return mediaFileUrl(media);
  return versionedUrl(media.thumbnail, media);
}
