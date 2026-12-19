import { describe, expect, it } from "vitest";
import { addGalleryPhotos, GALLERY_LIMIT, PHOTO_LIMIT, readGallery } from "../lib/private-gallery";

describe("private gallery", () => {
  it("round-trips an eight-photo gallery and ignores duplicates", () => {
    const photos = Array.from({ length: 8 }, (_, i) => ({ jpeg: `/9j/${i}AAA` }));
    const saved = addGalleryPhotos([], photos);
    expect(readGallery(JSON.stringify(saved))).toEqual(photos);
    expect(addGalleryPhotos(saved, photos)).toEqual(photos);
  });
  it("limits the gallery without replacing existing photos", () => {
    const photos = Array.from({ length: GALLERY_LIMIT }, (_, i) => ({ jpeg: `/9j/a${i}A` }));
    expect(addGalleryPhotos(photos, [{ jpeg: "/9j/bbAA" }])).toEqual(photos);
  });
  it("rejects foreign URIs and oversized JPEG payloads", () => {
    expect(() => readGallery('[{"jpeg":"https://example.org/a.jpg"}]')).toThrow();
    expect(() => addGalleryPhotos([], [{ jpeg: "/9j/" + "A".repeat(PHOTO_LIMIT) }])).toThrow();
    expect(readGallery(null)).toEqual([]);
  });
});
