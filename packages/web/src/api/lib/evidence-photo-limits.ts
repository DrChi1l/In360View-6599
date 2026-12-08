/** Shared by mobile capture, the encrypted queue and offline photo registration. */
export const ITEM_PHOTO_LIMIT = 25;
export const MOBILE_PHOTO_BATCH_LIMIT = 25;

export function itemPhotoSlots(saved: number, queued: number) {
  return Math.max(0, ITEM_PHOTO_LIMIT - saved - queued);
}
