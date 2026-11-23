/**
 * The media of a source: the families of files the media library takes,
 * why the checks of a media file refuse one, and what the cleaning of an
 * image takes away. Shared by the gateway, which checks a file, and the
 * browser, which says why one was refused. Pure.
 */

/** A family of media files, as a media field takes them (its `mime`). */
export type MapoAiMediaKind = "image" | "video" | "audio" | "document";

/**
 * Why the checks refuse a media file:
 * - `empty`: it has no bytes;
 * - `unknown`: its bytes make no type Mapo knows;
 * - `active`: it can run code: SVG, HTML or XML, a script, a program, Flash;
 * - `archive`: an archive (ZIP, RAR, 7z…), whose content Mapo does not check;
 * - `image-format`: an image of a format Mapo cannot clean (TIFF, BMP, ICO,
 *   JPEG XL…), and less common, so more exposed, in the libraries that make
 *   a backend's thumbnails;
 * - `office-legacy`: an Office document in the old format, whose macros
 *   Mapo cannot see;
 * - `macros`: a document with macros, ActiveX controls or embedded objects;
 * - `external`: a document that reaches outside itself when it opens: a
 *   template, an object, a frame or a picture on another server, a DDE or
 *   OLE link;
 * - `pdf-active`: a PDF with JavaScript, actions that launch programs,
 *   embedded files, rich media or an XFA form;
 * - `pdf-encrypted`: an encrypted PDF, even one that opens without a
 *   password: its objects cannot be checked;
 * - `not-image`, `not-video`, `not-audio`, `not-document`: it says it is one
 *   kind of file (its name, its tag in a page) and its bytes make another;
 * - `pixels`: more pixels than the limit;
 * - `frames`: more frames than the limit;
 * - `unreadable`: it is damaged, or built so that it cannot be checked.
 */
export type MapoAiMediaRefusal =
  | "empty"
  | "unknown"
  | "active"
  | "archive"
  | "image-format"
  | "office-legacy"
  | "macros"
  | "external"
  | "pdf-active"
  | "pdf-encrypted"
  | "not-image"
  | "not-video"
  | "not-audio"
  | "not-document"
  | "pixels"
  | "frames"
  | "unreadable";

/**
 * What the cleaning of an image took away, without touching its pixels:
 * - `exif`: its Exif block (the camera, the date, the thumbnail), all but
 *   the orientation;
 * - `gps`: the position the Exif block held;
 * - `xmp`: its XMP metadata;
 * - `iptc`: its IPTC and Photoshop metadata;
 * - `comment`: its comments;
 * - `text`: its text blocks;
 * - `trailing`: what followed the end of the image, such as another
 *   image or a hidden file;
 * - `other`: other blocks that do not show the image: thumbnails, content
 *   credentials, blocks of other programs.
 */
export type MapoAiMediaCleaned =
  | "exif"
  | "gps"
  | "xmp"
  | "iptc"
  | "comment"
  | "text"
  | "trailing"
  | "other";

/** What the cleaning takes away, in the order it is listed. */
export const MAPO_AI_MEDIA_CLEANED: readonly MapoAiMediaCleaned[] = [
  "exif",
  "gps",
  "xmp",
  "iptc",
  "comment",
  "text",
  "trailing",
  "other",
];
