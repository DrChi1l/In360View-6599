// Bound storage cleanup work for large galleries. Standard item galleries hold up to 25.
export const MAX_INSPECTION_PHOTO_REMOVALS = 50;

export function omitInspectionPhotos<
  P extends { id: string; roomId?: string | null },
  R extends { id: string; photoCount: number },
  D extends { photos: P[]; rooms: R[]; pdfUrl: string | null },
>(detail: D, ids: ReadonlySet<string>): D {
  if (!ids.size || !detail.photos.some(photo => ids.has(photo.id))) return detail;
  const photos = detail.photos.filter(photo => !ids.has(photo.id));
  const counts = new Map<string, number>();
  for (const photo of photos) {
    if (photo.roomId) counts.set(photo.roomId, (counts.get(photo.roomId) ?? 0) + 1);
  }
  return {
    ...detail,
    pdfUrl: null,
    photos,
    rooms: detail.rooms.map(room => {
      const photoCount = counts.get(room.id) ?? 0;
      return photoCount === room.photoCount ? room : { ...room, photoCount };
    }),
  };
}
