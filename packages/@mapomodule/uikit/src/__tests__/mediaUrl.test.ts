import { describe, expect, it } from "vitest";

import { mediaFileUrl, mediaPreviewUrl } from "../runtime/utils/mediaUrl";

const modified = "2026-11-17T10:00:00Z";
const encoded = encodeURIComponent(modified);

describe("mediaFileUrl", () => {
  // The bug it fixes: a file replaced at the same URL kept its URL, so the
  // browser showed the cached old image until a hard refresh.
  it("versions the URL with the modification date", () => {
    expect(mediaFileUrl({ file: "/media/photo.jpg", modified })).toBe(
      `/media/photo.jpg?v=${encoded}`,
    );
  });

  it("falls back to the creation date, which Camomilla updates on save", () => {
    expect(
      mediaFileUrl({ file: "https://cdn.test/photo.jpg", created: modified }),
    ).toBe(`https://cdn.test/photo.jpg?v=${encoded}`);
  });

  it("leaves a URL with a query string alone, so signatures still match", () => {
    const signed = "https://bucket.test/photo.jpg?X-Amz-Signature=abc";
    expect(mediaFileUrl({ file: signed, modified })).toBe(signed);
  });

  it("leaves data and blob URLs alone", () => {
    const data = "data:image/png;base64,AAAA";
    const blob = "blob:http://localhost/1234";
    expect(mediaFileUrl({ file: data, modified })).toBe(data);
    expect(mediaFileUrl({ file: blob, modified })).toBe(blob);
  });

  it("returns the URL unchanged without a date", () => {
    expect(mediaFileUrl({ file: "/media/photo.jpg" })).toBe("/media/photo.jpg");
  });

  it("keeps a fragment after the version", () => {
    expect(mediaFileUrl({ file: "/media/doc.pdf#page=2", modified })).toBe(
      `/media/doc.pdf?v=${encoded}#page=2`,
    );
  });
});

describe("mediaPreviewUrl", () => {
  // The bug it fixes: every preview loaded the whole file, even where the
  // backend had made a small copy of it.
  it("loads the thumbnail instead of the file", () => {
    expect(
      mediaPreviewUrl({
        file: "/media/photo.jpg",
        thumbnail: "/media/thumbnails/photo_thumb.jpg",
      }),
    ).toBe("/media/thumbnails/photo_thumb.jpg");
  });

  it("loads the file when there is no thumbnail", () => {
    expect(mediaPreviewUrl({ file: "/media/photo.jpg", modified })).toBe(
      `/media/photo.jpg?v=${encoded}`,
    );
    expect(
      mediaPreviewUrl({ file: "/media/photo.jpg", thumbnail: null, modified }),
    ).toBe(`/media/photo.jpg?v=${encoded}`);
    expect(
      mediaPreviewUrl({ file: "/media/photo.jpg", thumbnail: "", modified }),
    ).toBe(`/media/photo.jpg?v=${encoded}`);
  });

  // Camomilla makes the thumbnail again at the same URL when the file is
  // replaced with "Keep current URL".
  it("versions the thumbnail like the file", () => {
    expect(
      mediaPreviewUrl({
        file: "/media/photo.jpg",
        thumbnail: "/media/thumbnails/photo_thumb.jpg",
        modified,
      }),
    ).toBe(`/media/thumbnails/photo_thumb.jpg?v=${encoded}`);
  });

  it("leaves a signed thumbnail alone", () => {
    const signed = "https://bucket.test/photo_thumb.jpg?X-Amz-Signature=abc";
    expect(
      mediaPreviewUrl({
        file: "/media/photo.jpg",
        thumbnail: signed,
        modified,
      }),
    ).toBe(signed);
  });
});
