export const GALLERY_LIMIT = 16;
export const PHOTO_LIMIT = 85_000;
export const GALLERY_KEY = "flora.private-gallery.v1";
export type GalleryPhoto = { jpeg: string };
const isPhoto = (value: unknown): value is GalleryPhoto => {
  if (!value || typeof value !== "object" || !("jpeg" in value)) return false;
  const jpeg = value.jpeg;
  return typeof jpeg === "string" && jpeg.length <= PHOTO_LIMIT && /^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(jpeg);
};

export function readGallery(raw: string | null): GalleryPhoto[] {
  if (raw === null) return [];
  if (raw.length > (PHOTO_LIMIT + 32) * GALLERY_LIMIT) throw new Error("Galerie zu groß");
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length > GALLERY_LIMIT || !parsed.every(isPhoto)) {
    throw new Error("Ungültige Galeriedaten");
  }
  return parsed;
}

export function addGalleryPhotos(existing: GalleryPhoto[], incoming: GalleryPhoto[]) {
  const merged = [...existing];
  for (const photo of incoming) {
    if (!isPhoto(photo)) throw new Error("Ungültiges Galeriefoto");
    if (merged.some(({ jpeg }) => jpeg === photo.jpeg)) continue;
    if (merged.length >= GALLERY_LIMIT) break;
    merged.push(photo);
  }
  return merged;
}
