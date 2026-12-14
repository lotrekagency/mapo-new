/**
 * What the cleaners of images give back. Pure.
 */

import type { MapoAiMediaCleaned } from "../../../shared/media";

/** An image after its cleaning, with what its headers say of it. */
export interface CleanedImage {
  /** The image, cleaned: a new array, the file it was read from untouched. */
  bytes: Uint8Array;
  /** Its width in pixels, as its header says: the canvas of an animation. */
  width: number;
  /** Its height in pixels, as its header says. */
  height: number;
  /** Its frames: 1 for a still image. */
  frames: number;
  /** What the cleaning took away. */
  cleaned: Set<MapoAiMediaCleaned>;
}
